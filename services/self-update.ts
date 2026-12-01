import { existsSync, readFileSync } from "node:fs"
import { hostname } from "node:os"
import { resolve } from "node:path"
import type { ContainerInspectInfo, ImageInspectInfo } from "dockerode"
import { docker, getAuthForImage } from "../lib/docker"
import { DATA_DIR, PORT } from "../lib/env"
import { revisionOf, type SelfUpdatePlan, type SelfUpdateReport, type SelfUpdateStatus } from "../lib/self-update"
import { liteVersion } from "./telemetry"

/**
 * Lite updating itself in a click (Settings → Updates). Lite is a container on the Docker it drives,
 * so it can do what a user would type by hand — `docker pull`, then recreate the container with the
 * same volumes, ports, networks and environment — except the last step: a container can't remove
 * itself and live to start its successor. So it pulls the new image, writes down how to recreate
 * itself (a SelfUpdatePlan), and hands that to a short-lived swap container started from the image
 * it runs (services/self-update-helper.ts), which stops it, starts the new one, waits for it to
 * answer, and puts the old one back if it doesn't.
 *
 * Whether there is something newer is asked of the registry through the daemon
 * (`GET /distribution/<ref>/json`, the digest `latest` points at), compared with the digests the
 * image we run was pulled as: no image is downloaded to find out. Every CHECK_INTERVAL_MS, and on
 * demand from the card.
 */

const CHECK_INTERVAL_MS = 6 * 60 * 60_000
/** The swap container writes its outcome here, in the data volume, for the Lite it leaves running. */
const REPORT_FILE = "self-update.json"
const DOCKER_SOCKET = process.env.DOCKER_SOCKET || "/var/run/docker.sock"
/**
 * The image we run, tagged before the pull moves the tag we follow onto the new one. Docker's
 * containerd image store (Docker Desktop's default) deletes an image the moment it has no tag left,
 * running container or not — and the swap container starts from it, and a rollback restarts it.
 */
const ROLLBACK_TAG = "lite-rollback"

type State = {
  phase: SelfUpdateStatus["phase"]
  available: boolean
  checkedAt: string | null
  checkError: string | null
  progress: SelfUpdateStatus["progress"]
  error: string | null
  started: boolean
}

// On `globalThis`, like services/resources.ts: the checker starts from server.ts's module graph, the
// routes that read it are bundled by Next — same process, two copies of this module.
const KEY = Symbol.for("spunto-lite.self-update")
function state(): State {
  const g = globalThis as typeof globalThis & { [KEY]?: State }
  return (g[KEY] ??= {
    phase: "idle",
    available: false,
    checkedAt: null,
    checkError: null,
    progress: null,
    error: null,
    started: false,
  })
}

type Self = { container: ContainerInspectInfo; image: ImageInspectInfo; ref: string }

/** Our own container and the image it was created from, or why updating it in a click can't work. */
async function inspectSelf(): Promise<Self | { unsupported: NonNullable<SelfUpdateStatus["unsupported"]> }> {
  if (process.env.SPUNTO_LITE_UPDATES === "off") return { unsupported: "disabled" }
  if (!existsSync("/.dockerenv")) return { unsupported: "not-in-docker" }
  let container: ContainerInspectInfo
  let image: ImageInspectInfo
  try {
    // Our hostname is our short id unless someone set another (same assumption as lib/ssh-agent.ts).
    container = await docker.getContainer(hostname()).inspect()
    image = await docker.getImage(container.Image).inspect()
  } catch (err) {
    console.warn(`[self-update] could not inspect our own container: ${(err as Error).message}`)
    return { unsupported: "inspect-failed" }
  }
  const ref = container.Config.Image
  // Built here (compose `build:`), never pulled: no registry knows what comes after it.
  if (!image.RepoDigests?.length || ref.startsWith("sha256:")) return { unsupported: "local-build" }
  if (isPinned(ref)) return { unsupported: "pinned" }
  return { container, image, ref }
}

/** A reference nothing new will ever be published behind: a digest, a commit tag, a full version. */
export function isPinned(ref: string): boolean {
  if (ref.includes("@")) return true
  const tag = /:([^/:]+)$/.exec(ref)?.[1] ?? "latest"
  return /^sha-[0-9a-f]{7,}$/.test(tag) || /^v?\d+\.\d+\.\d+([-+].*)?$/.test(tag)
}

/** The repository part of a reference: `ghcr.io/a/b:latest` → `ghcr.io/a/b`. */
function repositoryOf(ref: string): string {
  return ref.replace(/@.*$/, "").replace(/:[^/:]+$/, "")
}

function readReport(): SelfUpdateReport | null {
  try {
    return JSON.parse(readFileSync(resolve(DATA_DIR, REPORT_FILE), "utf8")) as SelfUpdateReport
  } catch {
    return null
  }
}

export async function selfUpdateStatus(): Promise<SelfUpdateStatus> {
  const s = state()
  const self = await inspectSelf()
  const version = liteVersion()
  return {
    version,
    revision: revisionOf(version),
    image: "ref" in self ? self.ref : null,
    unsupported: "unsupported" in self ? self.unsupported : null,
    available: "ref" in self && s.available,
    checkedAt: s.checkedAt,
    checkError: s.checkError,
    phase: s.phase,
    progress: s.progress,
    error: s.error,
    lastUpdate: readReport(),
  }
}

/** Asks the registry which image the followed tag points at now. */
export async function checkForUpdate(): Promise<SelfUpdateStatus> {
  const s = state()
  const self = await inspectSelf()
  if ("ref" in self && s.phase === "idle") {
    s.phase = "checking"
    try {
      const authconfig = await getAuthForImage(self.ref)
      const dist = (await docker.getImage(self.ref).distribution(authconfig ? { authconfig } : {})) as {
        Descriptor?: { digest?: string }
      }
      const digest = dist.Descriptor?.digest
      if (!digest) throw new Error("the registry answered without a digest")
      const repo = repositoryOf(self.ref)
      s.available = !self.image.RepoDigests!.some((d) => d === `${repo}@${digest}`)
      s.checkError = null
    } catch (err) {
      s.checkError = (err as Error).message
    } finally {
      s.checkedAt = new Date().toISOString()
      s.phase = "idle"
    }
  }
  return selfUpdateStatus()
}

/** Checks now, then every CHECK_INTERVAL_MS. Started once by server.ts. */
export function startSelfUpdateChecker(): void {
  const s = state()
  if (s.started) return
  s.started = true
  const tick = () => {
    void checkForUpdate().catch((err) => console.warn(`[self-update] check failed: ${err}`))
    void dropRollbackImage()
  }
  // A moment after boot: the swap container that started us is done by then (dropRollbackImage).
  setTimeout(tick, 5_000).unref()
  setInterval(tick, CHECK_INTERVAL_MS).unref()
}

/** After an update that went through, the previous image is only disk space: let it go. */
async function dropRollbackImage(): Promise<void> {
  const self = await inspectSelf()
  if (!("ref" in self)) return
  const tag = `${repositoryOf(self.ref)}:${ROLLBACK_TAG}`
  const kept = await docker.getImage(tag).inspect().catch(() => null)
  // Our own image (a rollback put us back): that tag is what still holds it.
  if (!kept || kept.Id === self.container.Image) return
  await docker
    .getImage(tag)
    .remove()
    .then(() => console.log(`[self-update] removed the previous image (${tag})`))
    .catch(() => {})
}

/**
 * Pulls the new image and starts the swap. Returns once the swap container is running: from then on
 * this process is about to be stopped, and the dashboard follows the restart by polling.
 */
export async function applySelfUpdate(): Promise<SelfUpdateStatus> {
  const s = state()
  if (s.phase !== "idle") throw new Error(`An update is already ${s.phase === "checking" ? "being checked" : "under way"}`)
  const self = await inspectSelf()
  if (!("ref" in self)) throw new Error(`This install can't update itself (${self.unsupported})`)
  s.phase = "pulling"
  s.error = null
  s.progress = null
  try {
    await docker.getImage(self.container.Image).tag({ repo: repositoryOf(self.ref), tag: ROLLBACK_TAG })
    await pull(self.ref, (p) => (s.progress = p))
    const next = await docker.getImage(self.ref).inspect()
    if (next.Id === self.container.Image) {
      s.available = false
      s.phase = "idle"
      s.progress = null
      return selfUpdateStatus()
    }
    const plan = planRecreate(self, next)
    s.phase = "restarting"
    await startSwap(self, plan)
    return selfUpdateStatus()
  } catch (err) {
    s.phase = "idle"
    s.progress = null
    s.error = (err as Error).message
    throw err
  }
}

function pull(ref: string, onProgress: (p: { current: number; total: number }) => void): Promise<void> {
  return getAuthForImage(ref).then(
    (authconfig) =>
      new Promise<void>((done, fail) => {
        docker.pull(ref, authconfig ? { authconfig } : {}, (err, stream) => {
          if (err) return fail(err)
          if (!stream) return fail(new Error(`docker pull returned no stream for ${ref}`))
          // Per layer, what Docker reports downloading: the sum is close enough for a progress bar.
          const layers = new Map<string, { current: number; total: number }>()
          docker.modem.followProgress(
            stream,
            (e) => (e ? fail(e) : done()),
            (ev: { id?: string; status?: string; progressDetail?: { current?: number; total?: number } }) => {
              if (!ev.id) return
              const d = ev.progressDetail
              if (ev.status === "Downloading" && d?.total) layers.set(ev.id, { current: d.current ?? 0, total: d.total })
              else if (ev.status === "Download complete" || ev.status === "Already exists") {
                const l = layers.get(ev.id)
                if (l) l.current = l.total
              } else return
              let current = 0
              let total = 0
              for (const l of layers.values()) {
                current += l.current
                total += l.total
              }
              onProgress({ current, total })
            },
          )
        })
      }),
  )
}

const BUILTIN_NETWORKS = new Set(["default", "bridge", "host", "none"])

/**
 * How to create our successor: our container's config minus what came from our image (its env,
 * labels, command… — the new image brings its own), plus everything that was ours: the env and
 * labels we were given, the HostConfig (volumes, ports, restart policy) and the networks with their
 * aliases and pinned addresses. What Watchtower does, for one container.
 */
export function planRecreate(self: Self, next: ImageInspectInfo): SelfUpdatePlan {
  const c = self.container
  const base = self.image.Config ?? ({} as ImageInspectInfo["Config"])
  const shortId = c.Id.slice(0, 12)
  const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null)

  const config: Record<string, unknown> = { ...c.Config }
  config.Image = self.ref
  config.Env = (c.Config.Env ?? []).filter((e) => !(base.Env ?? []).includes(e))
  const labels: Record<string, string> = {}
  for (const [k, v] of Object.entries(c.Config.Labels ?? {})) if (base.Labels?.[k] !== v) labels[k] = v
  config.Labels = labels
  for (const key of ["Cmd", "Entrypoint", "WorkingDir", "User", "StopSignal", "Healthcheck", "OnBuild", "Shell"] as const) {
    if (same(c.Config[key as keyof typeof c.Config], base[key as keyof typeof base])) delete config[key]
  }
  for (const key of ["ExposedPorts", "Volumes"] as const) {
    const mine = { ...((c.Config[key] as Record<string, object> | undefined) ?? {}) }
    for (const k of Object.keys((base[key] as Record<string, object> | undefined) ?? {})) delete mine[k]
    config[key] = Object.keys(mine).length ? mine : undefined
  }
  // Docker's default hostname is the short id: the successor gets its own.
  if (c.Config.Hostname === shortId) delete config.Hostname
  delete config.MacAddress

  const mode = c.HostConfig.NetworkMode ?? "default"
  const networks = c.NetworkSettings.Networks ?? {}
  const endpoint = (name: string) => {
    const n = networks[name] as (typeof networks)[string] & { DriverOpts?: Record<string, string> | null }
    if (!n || BUILTIN_NETWORKS.has(name)) return {}
    const aliases = [...new Set(((n.Aliases ?? []) as string[]).filter((a) => a !== shortId && a !== c.Id))]
    return {
      ...(n.IPAMConfig ? { IPAMConfig: n.IPAMConfig } : {}),
      ...(n.Links ? { Links: n.Links } : {}),
      ...(aliases.length ? { Aliases: aliases } : {}),
      ...(n.DriverOpts ? { DriverOpts: n.DriverOpts } : {}),
    }
  }
  const primary = BUILTIN_NETWORKS.has(mode) || mode.startsWith("container:") ? null : mode
  const create = {
    ...config,
    HostConfig: c.HostConfig,
    ...(primary ? { NetworkingConfig: { EndpointsConfig: { [primary]: endpoint(primary) } } } : {}),
  }
  const extraNetworks =
    mode === "host" || mode === "none" || mode.startsWith("container:")
      ? []
      : Object.keys(networks)
          .filter((n) => n !== primary && !(primary === null && n === "bridge"))
          .map((name) => ({ name, endpoint: endpoint(name) }))

  const version = (img: ImageInspectInfo) =>
    img.Config?.Env?.find((e) => e.startsWith("SPUNTO_LITE_VERSION="))?.slice("SPUNTO_LITE_VERSION=".length) ||
    img.Id.slice(7, 19)
  const dataMount = c.Mounts.find((m) => m.Destination === resolve(DATA_DIR))
  return {
    oldId: c.Id,
    name: c.Name.replace(/^\//, ""),
    from: version(self.image),
    to: version(next),
    create,
    extraNetworks,
    health: { network: mode === "host" ? null : (primary ?? "bridge"), port: PORT },
    reportPath: dataMount ? `/report/${REPORT_FILE}` : null,
  }
}

/** Starts the swap container from the image we run (its rollback tag): the code that wrote the plan. */
async function startSwap(self: Self, plan: SelfUpdatePlan): Promise<void> {
  const c = self.container
  const socket = c.Mounts.find((m) => m.Destination === DOCKER_SOCKET)
  if (!socket?.Source) throw new Error(`${DOCKER_SOCKET} is not mounted from the host: nothing to hand the swap to`)
  const dataMount = c.Mounts.find((m) => m.Destination === resolve(DATA_DIR))
  const binds = [`${socket.Source}:/var/run/docker.sock`]
  if (dataMount) binds.push(`${dataMount.Type === "volume" ? dataMount.Name : dataMount.Source}:/report`)

  const name = `${plan.name}-updater`
  await docker
    .getContainer(name)
    .remove({ force: true })
    .catch(() => {})
  const helper = await docker.createContainer({
    name,
    Image: `${repositoryOf(self.ref)}:${ROLLBACK_TAG}`,
    WorkingDir: "/app",
    Cmd: ["node_modules/.bin/tsx", "services/self-update-helper.ts"],
    Env: [`SELF_UPDATE_PLAN=${JSON.stringify(plan)}`],
    Labels: { "net.spunto.lite.role": "updater" },
    HostConfig: {
      AutoRemove: true,
      Binds: binds,
      NetworkMode: plan.health.network ?? "host",
    },
  })
  await helper.start()
  console.log(`[self-update] ${plan.from} → ${plan.to}: handed over to ${name}`)
}
