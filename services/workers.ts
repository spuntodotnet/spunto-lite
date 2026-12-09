import { and, eq, desc } from "drizzle-orm"
import { gitCredentialSetup } from "../lib/git-credential"
import { db } from "../db/index"
import { workers, projectImageBuilds, type Worker, type Project, type SetupStatus } from "../db/schema"
import { newId, newShortId } from "../lib/id"
import { BASE_DOMAIN, EXTENSIONS_GALLERY_RAW, WORKER_DATA_PLANE } from "../lib/env"
import { CODE_SERVER_EXTENSIONS_GALLERY } from "../lib/extension-registry"
import {
  buildImageScript,
  buildSetupScript,
  buildStartScript,
  buildWorkerScript,
  IMAGE_RECIPE_VERSION,
} from "@spunto/build/script"
import { projectImageRef } from "@spunto/build/naming"
import { BuildStepTracker } from "@spunto/build/steps"
import { buildRecipeScript, recipeBakeKey } from "@spunto/build/sandbox-agent"
import type { ProjectPlan, ProjectState } from "@spunto/build/agent-protocol"
import {
  docker,
  spawnContainer,
  stopContainer,
  startContainer,
  removeWorker as removeWorkerContainer,
  removeContainerOnly,
  connectToSharedNetwork,
  inspectContainer,
  wentDownWithTheHost,
  getSetupStatus,
  buildProjectImage,
  ensureAgentVolume,
  joinSharedNetworkAsLite,
  repairWorkerNetworks,
  connectSelfToNetwork,
  workerNetworkName,
} from "../lib/docker"
import {
  agentCmd,
  agentEnv,
  agentVolumeLayout,
  bootstrapScript,
  dropAgent,
  internalUrl,
  newAgentToken,
  runnerScript,
  setAgentHooks,
} from "../lib/agent"
import { getProjectRow } from "./projects"
import { resolveSecretsForSpawn } from "./secrets"
import { serviceEnvForWorkers } from "./services"
import { getSettings } from "./settings"
import { isEncryptedPrivateKey, readHostPrivateKey } from "../lib/ssh-keys"
import { WORKER_AGENT_SOCK, workerAgentBind, workerPublicKeyLine } from "../lib/ssh-agent"
import { shellQuote } from "../lib/shell"
import { effectiveFeatures } from "../lib/agent-apps"
import { featuresNeedPrivileged } from "../lib/feature-metadata"
import { beginWorkerStart, dropWorkerStart, markWorkerStart, reportImageBuild, settleWorkerStart } from "./start-timings"

/**
 * The tag carries two versions: the project's, and the *recipe's* — what `buildImageScript` bakes
 * in. An image is looked up by asking Docker whether the tag exists, so a project whose config
 * never changed would otherwise keep spawning workers on an image built by an older release,
 * indefinitely and invisibly. Bumping the recipe makes the lookup miss, which rebuilds. Images
 * from an older recipe are left behind as ordinary dangling tags — `docker image prune` territory.
 *
 * Deviates from `projectImageRef` on purpose, which is why it composes it rather than re-deriving
 * the slug: `@spunto/build/naming` does not put the recipe in the tag yet, and dropping the suffix
 * would leave every existing project on its pre-spunto-pack image forever. Worth folding back into
 * the package — `isProjectImageRef` does not match these refs, so nothing in the package may be
 * used to recognise them (see `imageRefBelongsToProject` below).
 */
function imageRefFor(projectId: string, version: number): string {
  return `${projectImageRef(projectId, version)}-r${IMAGE_RECIPE_VERSION}-a${AGENT_BAKE_FORMAT}`
}

/**
 * Images are baked through the agent's runner (`buildRecipeScript`), so the recipe leaves its
 * `.baked-<key>` marker and the features' captured environment in the image: an agent worker
 * started from it goes straight to the worker script. An `exec` worker runs on it just the same.
 * Bumped when what a bake leaves behind changes; part of the tag, like the recipe version.
 */
const AGENT_BAKE_FORMAT = 1

/** The label an image carries its bake key under — what the agent of a worker on it is told. */
const BAKE_KEY_LABEL = "spunto.bakeKey"

/**
 * Whether the image's features asked for a privileged container (lib/feature-metadata.ts), read
 * once at build time and kept on the image: a worker gets what its image was baked with, and its
 * spawn doesn't wait on a registry. Absent on images built before the label existed.
 */
const PRIVILEGED_LABEL = "spunto.privileged"

/** The features the recipe installs — the agent apps' included — as the package resolves them. */
function imageScript(project: Project) {
  return buildImageScript({
    features: effectiveFeatures(project),
    vscodeExtensions: project.vscodeExtensions,
    // Read from the environment here and passed in: the generator takes no configuration from
    // `process.env` (that is the package's admission rule), so the one place that knows which
    // registry this install resolves ids against is the caller.
    extensionsGallery: EXTENSIONS_GALLERY_RAW,
    // No IDE: spunto-pack is plumbing only (tmux, dtach, sshd), and no extension is installed.
    ...(project.ide === false ? { codeServerInPack: false } : {}),
  })
}

/**
 * Privileged, plus the per-worker /var/lib/docker and /var/lib/containerd volumes (lib/docker.ts):
 * what a feature declaring `"privileged": true` — docker-in-docker — gets. From the image's label,
 * or, for an image older than it, from the project's features as they are now.
 */
async function needsPrivileged(project: Project, image: string): Promise<boolean> {
  const label = await docker.getImage(image).inspect().then((i) => i.Config?.Labels?.[PRIVILEGED_LABEL], () => undefined)
  if (label !== undefined) return label === "true"
  return featuresNeedPrivileged(imageScript(project).resolvedFeatures)
}

// ─── Image build ──────────────────────────────────────────────────────────────

async function imageExists(ref: string): Promise<boolean> {
  return docker.getImage(ref).inspect().then(() => true).catch(() => false)
}

/**
 * Builds the per-(project,version) image if it isn't already present. Returns the image ref.
 *
 * `force` is what separates "make sure this exists" from "build it again": spawning a worker wants
 * the first and stops at the existence check. Someone who just read a build log and asked for
 * another one wants the second — for them the existence check is the whole problem, since the
 * image existing is precisely the state they are trying to leave.
 */
export async function ensureProjectImage(
  project: Project,
  version: number,
  force = false,
  trigger: "spawn" | "manual" = "spawn",
  onBuild?: (buildId: string) => void,
): Promise<string> {
  const ref = imageRefFor(project.id, version)
  if (!force && (await imageExists(ref))) return ref

  const buildId = newId()
  const buildStarted = Date.now()
  onBuild?.(buildId)
  const report = (outcome: "ready" | "error") =>
    reportImageBuild({ buildId, projectId: project.id, version, forced: force, trigger, outcome, durationMs: Date.now() - buildStarted, steps: tracker.steps })
  db.insert(projectImageBuilds).values({ id: buildId, projectId: project.id, version, imageRef: ref, state: "building", logs: "" }).run()

  // The plan comes out of the *same call* that emits the script, so the blocks a UI greys out
  // upfront cannot list something the script doesn't run. That is the whole reason it is returned
  // here rather than derived from `project.features` on the side.
  const { script, steps, resolvedFeatures } = imageScript(project)

  // Through the agent's runner, in bake-only mode: the same script a Spunto Cloud app builds with.
  const bakeKey = await recipeBakeKey({ image: project.image, script })
  const buildScript = buildRecipeScript({ bakeKey, bake: script, runner: runnerScript() })

  // The script brackets each block with a marker line; the tracker reads them back out of the log
  // stream we already forward, turns them into banners, and keeps the step list current. No second
  // channel, and no heuristics on log wording — the emitter and the parser are the same package.
  const tracker = new BuildStepTracker(steps)
  db.update(projectImageBuilds).set({ steps: tracker.steps }).where(eq(projectImageBuilds.id, buildId)).run()

  let logs = ""
  const persist = (state?: "ready" | "error") => {
    db
      .update(projectImageBuilds)
      .set({ logs, steps: tracker.steps, ...(state ? { state, durationMs: Date.now() - buildStarted } : {}) })
      .where(eq(projectImageBuilds.id, buildId))
      .run()
  }

  const flush = (chunk: string) => {
    // What gets stored is the tracker's output, not the raw chunk: markers are swapped for the
    // banners a human reads, so the stored log and the live one are the same text.
    logs += tracker.ingest(chunk).text
    persist()
  }

  try {
    // Inside the try: a feature whose metadata can't be read fails the build like a failed install.
    const privileged = await featuresNeedPrivileged(resolvedFeatures)
    await buildProjectImage({
      baseImage: project.image,
      buildScript,
      imageRef: ref,
      noCache: force,
      onLog: flush,
      labels: { [BAKE_KEY_LABEL]: bakeKey, [PRIVILEGED_LABEL]: String(privileged) },
    })
    logs += tracker.finish("ready").text
    persist("ready")
    report("ready")
    return ref
  } catch (err) {
    logs += tracker.finish("error").text
    logs += `\n[build] ERROR: ${(err as Error).message}\n`
    persist("error")
    report("error")
    throw err
  }
}

/**
 * Fire-and-forget build of the current version's image. No-op if it is already built, unless
 * `force` — which rebuilds it from scratch, cache included.
 */
export function triggerBuild(projectId: string, force = false): boolean {
  const project = getProjectRow(projectId)
  if (!project) return false
  void ensureProjectImage(project, project.currentVersion, force, "manual").catch((e) => console.error(`[build ${projectId}]`, e))
  return true
}

export function listBuilds(projectId: string) {
  return db
    .select()
    .from(projectImageBuilds)
    .where(eq(projectImageBuilds.projectId, projectId))
    .orderBy(desc(projectImageBuilds.createdAt))
    .all()
}

// ─── Worker script assembly ───────────────────────────────────────────────────

/**
 * `branch` is the worker's own checkout target: `buildFullScript` reads the *current*
 * project row (not the version snapshot), so a per-worker branch can only travel
 * through this argument, never through `project.repositories`.
 */
function buildFullScript(project: Project, workerId: string, branch?: string | null): string {
  const settings = getSettings()
  const secrets = resolveSecretsForSpawn(project.id)
  const userSshPrivateKey = readHostPrivateKey(settings.sshKeyPath) ?? undefined
  // One key clones everything. The package takes two — a member's own key for a repository it
  // reaches through a forge integration, a per-project deploy key for a raw URL — and a raw URL is
  // Lite's only kind, so the mounted key is handed over as both. It is the same key `git push`
  // uses inside the workspace, which is the whole promise: authorize it once on whatever host,
  // and every project clones.
  const projectDeployKey = userSshPrivateKey

  const { script: setup } = buildSetupScript({
    project: {
      repositories: project.repositories,
      features: effectiveFeatures(project),
      postCreateCommand: project.postCreateCommand,
    },
    workerId,
    userInfo: settings.gitUserName ? { name: settings.gitUserName, email: settings.gitUserEmail } : undefined,
    userSshPrivateKey,
    userEnvSecrets: secrets,
    projectDeployKey,
    dotfilesRepo: settings.dotfilesRepo ?? undefined,
    branch: branch ?? undefined,
  })

  const { script: start } = buildStartScript({
    project: {
      name: project.name,
      features: effectiveFeatures(project),
      postCreateCommand: project.postCreateCommand,
      postStartCommand: project.postStartCommand,
      repositories: project.repositories,
    },
    extensionsGallery: EXTENSIONS_GALLERY_RAW,
    // No IDE: no code-server loop, no editor settings — the terminal stays.
    ide: project.ide !== false,
  })

  return buildWorkerScript({
    // The HTTPS credential helper first (lib/git-credential.ts): the clones below may need it.
    setupScript: gitCredentialSetup(workerId, internalUrl()) + encryptedKeyPublicHalf(settings.sshKeyPath, userSshPrivateKey) + setup,
    startScript: start,
    project: {
      postCreateCommand: project.postCreateCommand,
      postStartCommand: project.postStartCommand,
      repositories: project.repositories,
    },
  })
}

/**
 * A passphrase-protected key is copied into the worker as-is — still encrypted — and signs through
 * the agent (lib/ssh-agent.ts). The package's ssh config says `IdentitiesOnly yes` +
 * `IdentityFile mp_user_key`, so ssh only uses the agent key matching that file, and it reads which
 * one that is from `<file>.pub` first: without it, an encrypted legacy PEM key has no readable
 * public half, and ssh would ask for the passphrase it can't get. Written *before* the package's
 * credentials block, whose closing `chown -R` hands it to the worker's user with the rest.
 * Empty for a key without passphrase: that path stays byte-for-byte what it was.
 */
function encryptedKeyPublicHalf(keyName: string | null, privateKey: string | undefined): string {
  if (!privateKey || !isEncryptedPrivateKey(privateKey)) return ""
  const pub = workerPublicKeyLine(keyName)
  if (!pub) return ""
  return [
    "mkdir -p /home/vscode/.ssh",
    ...["mp_user_key", "mp_deploy_key"].map((f) => `printf '%s\\n' ${shellQuote(pub)} > /home/vscode/.ssh/${f}.pub`),
    "",
  ].join("\n")
}

function spawnEnv(project: Project, workerId: string): string[] {
  const secrets = resolveSecretsForSpawn(project.id)
  return [
    `WORKER_SLUG=worker-${workerId}`,
    `BASE_DOMAIN=${BASE_DOMAIN}`,
    `PUBLIC_PROTOCOL=http`,
    // The code-server loop exports this itself (lib/setup-script.ts), but having
    // it on the container too means a `code-server --install-extension` typed by
    // hand in the worker's terminal resolves against the same registry.
    ...(CODE_SERVER_EXTENSIONS_GALLERY ? [`EXTENSIONS_GALLERY=${CODE_SERVER_EXTENSIONS_GALLERY}`] : []),
    // SPUNTO_SVC_* — the shared services reachable by DNS from this worker, so a
    // project reads its Elasticsearch URL from the environment instead of hard-coding
    // it. Listed before the secrets so a secret of the same name still wins.
    ...serviceEnvForWorkers(),
    ...Object.entries(secrets).map(([k, v]) => `${k}=${v}`),
  ]
}

// ─── Spawn pipeline ───────────────────────────────────────────────────────────

/** Fire-and-forget: build the image (if needed) then create/start the container. */
async function runSpawnPipeline(workerId: string, project: Project, version: number, branch?: string | null) {
  try {
    setWorkerState(workerId, "building")
    markWorkerStart(workerId, "image", { image_built: false })
    const image = await ensureProjectImage(project, version, false, "spawn", (id) =>
      markWorkerStart(workerId, "image", { image_built: true, build_id: id }),
    )
    markWorkerStart(workerId, "container")

    setWorkerState(workerId, "starting")
    const script = buildFullScript(project, workerId, branch)
    // The SSH agent (lib/ssh-agent.ts): what a passphrase-protected key signs through. Mounted in
    // every worker, key or not — unlocking one later in Settings then reaches running workers too.
    const agentBind = await workerAgentBind()
    const env = [...(agentBind ? [`SSH_AUTH_SOCK=${WORKER_AGENT_SOCK}`] : []), ...spawnEnv(project, workerId)]

    // The agent data plane: the container runs the bootstrap, and its agent dials back.
    const viaAgent = WORKER_DATA_PLANE === "agent"
    let cmd = ["bash", "-c", script]
    if (viaAgent) {
      const layout = agentVolumeLayout()
      await ensureAgentVolume(image, layout, { bootstrap: bootstrapScript(), nodeBinary: layout.node ? process.execPath : null })
      await joinSharedNetworkAsLite()
      const { token, hash } = newAgentToken()
      db.update(workers).set({ dataPlane: "agent", agentTokenHash: hash }).where(eq(workers.id, workerId)).run()
      env.push(...agentEnv(workerId, token, layout.node))
      cmd = agentCmd(layout.bootstrap)
    } else {
      db.update(workers).set({ dataPlane: "exec", agentTokenHash: null }).where(eq(workers.id, workerId)).run()
    }

    const { containerId } = await spawnContainer({
      workerId,
      projectId: project.id,
      image,
      cmd,
      env,
      privileged: await needsPrivileged(project, image),
      // From the *current* project row, like the setup script above: declaring a
      // shared volume and rebuilding a worker is enough to get it mounted, no
      // version bump needed on the image.
      sharedVolumes: project.sharedVolumes,
      extraBinds: agentBind ? [agentBind] : [],
      labels: { "spunto.worker": "true", "spunto.workerId": workerId, "spunto.projectId": project.id },
      agentVolume: viaAgent,
    })
    db.update(workers).set({ containerId, state: "starting" }).where(eq(workers.id, workerId)).run()
    markWorkerStart(workerId, "boot", { data_plane: viaAgent ? "agent" : "exec" })
  } catch (err) {
    console.error(`[worker ${workerId}] spawn failed:`, err)
    const setup: SetupStatus = { phase: "error", repos: [], postCreate: null, postStart: null, error: spawnErrorMessage(err) }
    db.update(workers).set({ state: "error", setupStatus: setup }).where(eq(workers.id, workerId)).run()
    settleWorkerStart(workerId, "error", setup)
  }
}

/**
 * Docker's message, with what to do about the one users meet most: every worker has a network of
 * its own, and Docker's default address pools hold about thirty.
 */
function spawnErrorMessage(err: unknown): string {
  const message = err instanceof Error ? err.message : String(err)
  return /address pools have been fully subnetted/i.test(message)
    ? `${message} — Docker has no subnet left for a new network: free the unused ones in Resources → Networks`
    : message
}

function setWorkerState(workerId: string, state: string) {
  db.update(workers).set({ state }).where(eq(workers.id, workerId)).run()
}

export function spawnWorker(projectId: string, name?: string, branch?: string): Worker {
  const project = getProjectRow(projectId)
  if (!project) throw new Error("Project not found")
  const id = newShortId()
  const workerName = name?.trim() || `${project.name}-${id.slice(0, 4)}`
  const row: Worker = {
    id,
    projectId,
    name: workerName,
    containerId: null,
    state: "provisioning",
    setupStatus: { phase: "pending", repos: [], postCreate: null, postStart: null },
    error: null,
    branch: branch?.trim() || null,
    projectVersion: project.currentVersion,
    tags: [],
    dataPlane: WORKER_DATA_PLANE,
    agentTokenHash: null,
    createdAt: new Date(),
  }
  db.insert(workers).values(row).run()
  beginWorkerStart(id, "spawn", projectId)
  void runSpawnPipeline(id, project, project.currentVersion, row.branch)
  return row
}

// ─── Live state refresh (on-demand polling) ───────────────────────────────────

function derivePhase(setup: SetupStatus | null): string | null {
  return setup?.phase ?? null
}

/**
 * Reconciles a worker's DB state with the live container: reads container state
 * and the in-container setup status file, and derives the worker state.
 */
export async function refreshWorker(w: Worker): Promise<Worker> {
  if (!w.containerId) return w
  // `inspectContainer` and not `getContainerState`: the exit code is the whole difference
  // between "you stopped it" and "it died", and it comes from the same `inspect()` call.
  const live = await inspectContainer(w.containerId).catch(() => ({ state: "error" } as const))

  if (live.state === "not_found") {
    if (w.state === "error") return w
    db.update(workers).set({ state: "stopped", containerId: null, error: null }).where(eq(workers.id, w.id)).run()
    return { ...w, state: "stopped", containerId: null, error: null }
  }
  if (live.state === "stopped") {
    // A failed setup is terminal: don't let the next poll relabel it "stopped".
    if (w.state === "error" && w.setupStatus?.phase === "error") return w
    if (w.state === "stopped") return w
    // The machine restarted (or Docker did) under a worker that was up, or still setting up: it
    // was stopped, not broken — its disk is all there, and Start (or the task that needs it)
    // brings it back. Also heals a worker an older Lite already marked `error` for that reason.
    if (wentDownWithTheHost(live)) {
      db.update(workers).set({ state: "stopped", error: null }).where(eq(workers.id, w.id)).run()
      return { ...w, state: "stopped", error: null }
    }
    // A crash, already said.
    if (w.state === "error") return w
    // A container that dies *during* setup didn't stop, it failed — a branch that
    // doesn't exist on the remote, a clone that can't authenticate. Its status file
    // is unreadable once the container is gone (`docker exec` needs it running), so
    // derive the failure from the state we were in: `stopWorker` writes "stopped"
    // before the container actually goes down, so a user-requested stop never lands here.
    const diedSettingUp = w.state === "provisioning" || w.state === "building" || w.state === "starting"
    if (diedSettingUp) {
      const setup: SetupStatus = {
        ...(w.setupStatus ?? { phase: "error", repos: [], postCreate: null, postStart: null }),
        phase: "error",
        error:
          w.setupStatus?.error ??
          `Setup exited with code ${live.exitCode} before the workspace was ready — see the logs`,
      }
      db.update(workers).set({ state: "error", setupStatus: setup }).where(eq(workers.id, w.id)).run()
      settleWorkerStart(w.id, "error", setup)
      return { ...w, state: "error", setupStatus: setup }
    }
    // The workspace was up and its container went away on its own — the case that used to be
    // flattened into "stopped", leaving no way to tell an OOM kill from a click on Stop. Same
    // rule as a service (`refreshService`): a clean exit is a stop, a non-zero one is a failure
    // worth a message. (A stop of ours, or the host's, was settled above.)
    const crashed = live.exitCode !== 0
    const error = crashed
      ? (live.error ?? (live.oomKilled ? "Killed: out of memory" : `Container exited with code ${live.exitCode} — see the logs`))
      : null
    const state = crashed ? "error" : "stopped"
    db.update(workers).set({ state, error }).where(eq(workers.id, w.id)).run()
    return { ...w, state, error }
  }
  if (live.state === "error") return w
  // "stopped" with a live container is a stop in flight (see `stopWorker`): leave it alone, or the
  // SIGKILL that ends docker's grace period reads as a crash on the next poll.
  if (w.state === "stopped") return w

  // Running, with an agent: what happens inside is pushed by it (`applyProjectState`), not read.
  if (w.dataPlane === "agent") return w

  // running — read setup status
  let setup: SetupStatus | null = w.setupStatus
  try {
    setup = (await getSetupStatus(w.containerId)) as SetupStatus | null
  } catch {
    // keep previous
  }
  const phase = derivePhase(setup)
  const state = phase === "ready" ? "ready" : phase === "error" ? "error" : "starting"
  // Only over the state we read: reading the status file is a `docker exec`, and a stop that
  // lands meanwhile must not be overwritten by a poll that started before it.
  const { changes } = db
    .update(workers)
    .set({ state, setupStatus: setup ?? w.setupStatus, error: null })
    .where(and(eq(workers.id, w.id), eq(workers.state, w.state)))
    .run()
  if (changes === 0) return getWorkerRow(w.id) ?? w
  if (state === "ready" || state === "error") settleWorkerStart(w.id, state, setup ?? w.setupStatus)
  return { ...w, state, setupStatus: setup ?? w.setupStatus, error: null }
}

export function getWorkerRow(id: string): Worker | undefined {
  return db.select().from(workers).where(eq(workers.id, id)).get()
}

export function listWorkerRows(projectId: string): Worker[] {
  return db.select().from(workers).where(eq(workers.projectId, projectId)).orderBy(desc(workers.createdAt)).all()
}

export async function listWorkersLive(projectId: string): Promise<Worker[]> {
  const rows = listWorkerRows(projectId)
  return Promise.all(rows.map((w) => refreshWorker(w).catch(() => w)))
}

export async function getWorkerLive(id: string): Promise<Worker | undefined> {
  const w = getWorkerRow(id)
  if (!w) return undefined
  return refreshWorker(w).catch(() => w)
}

export function setWorkerTags(id: string, tags: string[]): Worker | undefined {
  const w = getWorkerRow(id)
  if (!w) return undefined
  db.update(workers).set({ tags }).where(eq(workers.id, id)).run()
  return { ...w, tags }
}

// ─── Lifecycle actions ────────────────────────────────────────────────────────

export async function stopWorker(id: string): Promise<Worker | undefined> {
  const w = getWorkerRow(id)
  if (!w?.containerId) return w
  // Written *before* the container goes down, as `refreshWorker` assumes: `docker stop` can take
  // its full 10s grace and end in a SIGKILL (exit 137), and a poll in that window has to read
  // the exit as ours, not as a crash. The container is still up if the stop failed, so put the
  // row back.
  db.update(workers).set({ state: "stopped", error: null }).where(eq(workers.id, id)).run()
  dropWorkerStart(id)
  try {
    await stopContainer(w.containerId)
  } catch (err) {
    db.update(workers).set({ state: w.state, error: w.error }).where(eq(workers.id, id)).run()
    throw err
  }
  return { ...w, state: "stopped", error: null }
}

export async function startWorker(id: string): Promise<Worker | undefined> {
  const w = getWorkerRow(id)
  if (!w?.containerId) return w
  // Its agent dials `spunto-lite` on the shared network the moment the container is up. Lite joins
  // that network when it spawns a worker, and only then: once Lite itself is recreated (an update),
  // a stopped worker restarted before any spawn would dial a name that no longer resolves.
  if (w.dataPlane === "agent") await joinSharedNetworkAsLite()
  beginWorkerStart(id, "start", w.projectId)
  markWorkerStart(id, "container")
  // Its networks may have been pruned while it was stopped (Resources → Networks): back on new ones.
  await repairWorkerNetworks(id, w.containerId)
  await startContainer(w.containerId)
  // The proxy reaches it on its own network: rejoined, in case that network is a new one.
  await connectSelfToNetwork(workerNetworkName(id))
  // Containers created before the shared network existed aren't attached to it;
  // joining on every start makes them reach the shared services too (no-op otherwise).
  await connectToSharedNetwork(w.containerId, [`worker-${id}`])
  db.update(workers).set({ state: "starting", error: null }).where(eq(workers.id, id)).run()
  markWorkerStart(id, "boot", { data_plane: w.dataPlane })
  return { ...w, state: "starting", error: null }
}

export async function deleteWorker(id: string): Promise<void> {
  dropAgent(id)
  dropWorkerStart(id)
  const w = getWorkerRow(id)
  if (w) await removeWorkerContainer(w.id, w.containerId).catch(() => {})
  db.delete(workers).where(eq(workers.id, id)).run()
}

/**
 * Removes the container but KEEPS the workspace volume, then respawns against
 * the project's current version. The `/workspace` volume (git clone, uncommitted
 * work) survives; the setup script's idempotent clone guard skips re-cloning. A
 * worker created on a branch keeps it: the guard's else-branch checks it out again
 * (best-effort — local work is never clobbered). Use `deleteWorker` to also wipe
 * the volumes.
 */
export async function rebuildWorker(id: string): Promise<Worker | undefined> {
  const w = getWorkerRow(id)
  if (!w) return undefined
  const project = getProjectRow(w.projectId)
  if (!project) return undefined
  dropAgent(w.id)
  await removeContainerOnly(w.id, w.containerId).catch(() => {})
  db.update(workers)
    .set({ containerId: null, state: "provisioning", projectVersion: project.currentVersion, error: null, setupStatus: { phase: "pending", repos: [], postCreate: null, postStart: null } })
    .where(eq(workers.id, id))
    .run()
  beginWorkerStart(id, "rebuild", project.id)
  void runSpawnPipeline(id, project, project.currentVersion, w.branch)
  return getWorkerRow(id)
}

// ─── The agent's side (lib/agent.ts) ──────────────────────────────────────────

/**
 * The project plan a worker's agent gets at every hello: the recipe (run only if its image was
 * not baked with this key — the label says which it was), the worker script built *now* (current
 * secrets, SSH key and settings, like a Spunto Cloud sandbox), and the runner.
 */
async function planFor(workerId: string): Promise<ProjectPlan | null> {
  const w = getWorkerRow(workerId)
  if (!w?.containerId) return null
  const project = getProjectRow(w.projectId)
  if (!project) return null
  const { script: bake } = imageScript(project)
  const labels = await docker.getContainer(w.containerId).inspect().then((i) => i.Config.Labels ?? {}, () => ({} as Record<string, string>))
  return {
    type: "project",
    projectId: project.id,
    version: w.projectVersion,
    bakeKey: labels[BAKE_KEY_LABEL] || (await recipeBakeKey({ image: project.image, script: bake })),
    bake,
    worker: buildFullScript(project, workerId, w.branch),
    // What `docker exec` gave a command before (lib/worker-commands.ts): a UTF-8 locale. The rest —
    // secrets, shared services — is on the container's own environment, which the agent passes on.
    env: { LANG: "en_US.UTF-8", LC_ALL: "en_US.UTF-8" },
    user: "vscode",
    runner: runnerScript(),
  }
}

/**
 * What the agent says of the project, onto the worker row. `running` is the worker script's
 * `ready` for *this* start (postStart included); `failed` is the runner exiting non-zero. A stop
 * in flight is left alone: the agent may still talk for the few seconds `docker stop` takes.
 */
export function applyProjectState(workerId: string, st: ProjectState): void {
  const w = getWorkerRow(workerId)
  if (!w || w.state === "stopped") return
  const reported = (st.worker && typeof st.worker === "object" ? st.worker : null) as SetupStatus | null
  let setup: SetupStatus | null = reported ?? w.setupStatus
  let state: string
  if (st.phase === "failed") {
    state = "error"
    setup = {
      ...(setup ?? { repos: [], postCreate: null, postStart: null }),
      phase: "error",
      error: setup?.error ?? `Setup exited with code ${st.exitCode} — ${st.logTail.trim().split("\n").slice(-3).join(" / ") || "see the logs"}`,
    }
  } else if (st.phase === "running" || (st.phase === "exited" && setup?.phase === "ready")) state = "ready"
  else if (setup?.phase === "error") state = "error"
  else state = "starting"
  if (state === w.state && JSON.stringify(setup) === JSON.stringify(w.setupStatus)) return
  const { changes } = db
    .update(workers)
    .set({ state, setupStatus: setup, ...(state !== "error" ? { error: null } : {}) })
    .where(and(eq(workers.id, workerId), eq(workers.state, w.state)))
    .run()
  if (changes > 0 && (state === "ready" || state === "error")) settleWorkerStart(workerId, state, setup)
}

setAgentHooks({
  workerForToken: (hash) => {
    const w = db.select({ id: workers.id }).from(workers).where(eq(workers.agentTokenHash, hash)).get() ?? null
    // The agent's first hello of a start: it gets its plan, bakes what the image lacks, then
    // starts the setup script.
    if (w) markWorkerStart(w.id, "recipe")
    return w
  },
  planFor,
  onProjectState: applyProjectState,
})
