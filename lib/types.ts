import type { AgentCatalog } from "@spunto/build/agent-contract"
import type { BuildStep } from "@spunto/build/steps"
import type { PortsAttributes } from "./ports"
export type { PortsAttributes }
export type { BuildStep }

// Client-facing types (kept separate from db/schema.ts so client bundles never
// pull in better-sqlite3/drizzle runtime).

/**
 * `ProjectFeature` is the package's, unchanged: it is the input the script generators take, so a
 * second definition here would be one shape maintained twice.
 *
 * `SetupStatus` is the package's, *widened* by two phases. A worker writes this file inside its
 * container and the control plane reads it back minutes later, so the type has to cover what is
 * already on disk — not only what today's generator emits. `pending` and `features` are Lite-era
 * phases older workers still report; everything else is identical, and `timings` comes along.
 *
 * `Repository` stays local, and narrower than the package's: Lite clones URLs with one SSH key,
 * so `provider` is pinned rather than open (see the type's note).
 */
import type { ProjectFeature, SetupStatus as SharedSetupStatus } from "@spunto/build/types"

export type { ProjectFeature }
// Answered as-is by Lite's API, so named here for its OpenAPI spec (scripts/openapi.ts).
export type { TerminalSession } from "@spunto/build/terminal"
export type { TaskAppTile } from "@spunto/design-system/tasks"

export type SetupStatus = Omit<SharedSetupStatus, "phase"> & {
  phase: SharedSetupStatus["phase"] | "pending" | "features"
}

/**
 * A repository to clone into a worker's workspace: a URL, and a path to put it at.
 *
 * **No hosting provider, and that is the design.** Cloning needs no forge integration — no app
 * to install, no token to mint, no API to ask what repositories you own. Every repository is
 * cloned over SSH with the one key you mounted (Settings → SSH key), which behaves the same
 * against any host. A provider field would only be somewhere to keep an assumption about a host,
 * and it is exactly the assumption that made `owner/repo` mean one company's domain. The
 * integrations (lib/integrations, docs/integrations.md) find their forge from a URL's host, never
 * from here.
 *
 * `provider` survives as a constant because the shared package still carries it — Spunto Cloud
 * reaches forges through integrations, and the generated clone command branches on it. `git` is
 * the package's name for "clone this URL with the key you were handed", which is Lite's only mode.
 */
export type Repository = {
  id: string
  /** Always `git`. See the note above. */
  provider: "git"
  /** Display label, derived from the clone URL — the last path segment. */
  project: string
  workspacePath: string
  /** SSH or HTTPS clone URL, exactly as git takes it. */
  cloneUrl: string
  /** Default branch to check out. Empty/absent = the remote's default (HEAD). */
  branch?: string
}


/** A project-level volume mounted in every worker of the project. */
export type SharedVolume = { name: string; mountPath: string }


export type Project = {
  id: string
  name: string
  description: string | null
  image: string
  features: ProjectFeature[]
  vscodeExtensions: string[]
  /** Spunto IDE (code-server) in the workers — off, they only have their terminal. */
  ide: boolean
  prewarmImages: string[]
  postCreateCommand: string | null
  postStartCommand: string | null
  repositories: Repository[]
  forwardPorts: number[]
  /** A label and a path per port (lib/ports.ts). */
  portsAttributes: PortsAttributes
  sharedVolumes: SharedVolume[]
  /** The agent apps this project's tasks may run under, the first being the default (RFC 0048). */
  agentAppIds: string[]
  currentVersion: number
  favorite: boolean
  /** Labels the Projects table is filtered by — outside the versioned config (`PUT /api/projects/:id/tags`). */
  tags: string[]
  // How delegated work runs here — see `TaskSettingsSchema` and docs/taches.md.
  taskValidateCommand: string | null
  taskCancelCommand: string | null
  taskReviewMode: string
  /** With `stop`: minutes in review before the machine is parked, 0 = at once. */
  taskReviewParkAfterMinutes: number
  /** The default model per agent app. */
  taskAgentModels: Record<string, string>
  taskAgentInstructions: string | null
  createdAt: string
}

/** An agent app, as `GET /api/agent-apps` serves it: who it is, and what a task may pick under it. */
export type AgentAppInfo = {
  id: string
  name: string
  description: string
  /** Secret names the runner's SDK reads — any one of them is enough. */
  credentials: string[]
  catalog: AgentCatalog
}

export type WorkerState = "provisioning" | "building" | "starting" | "ready" | "stopped" | "error"

export type Worker = {
  id: string
  projectId: string
  name: string
  containerId: string | null
  state: WorkerState
  setupStatus: SetupStatus | null
  /** Branch requested at creation, checked out instead of the remote default. */
  branch: string | null
  projectVersion: number
  tags: string[]
  /**
   * Why the container went down on its own, when nobody asked — exit code or the daemon's
   * message. Null otherwise; a failed *setup* reports itself in `setupStatus.error` instead.
   */
  error: string | null
  createdAt: string
}

// ─── Shared services (cross-project, "Ship" local) ───────────────────────────

/** Either a literal `value` or `secretName`, the name of a global secret. */
export type ServiceEnvVar = { name: string; value?: string; secretName?: string }
/** `host` absent/null = reachable over the shared network only, not published on the machine. */
export type ServicePort = { container: number; host?: number | null }
export type ServiceVolume = { name: string; mountPath: string }
export type ServiceRestartPolicy = "no" | "unless-stopped" | "always" | "on-failure"
/** Same vocabulary as `WorkerState`, so the status pills are shared. */
export type ServiceState = "provisioning" | "starting" | "ready" | "stopped" | "error"

export type Service = {
  id: string
  slug: string
  description: string | null
  image: string
  /** Overrides the image's CMD (tokenised as a shell would quote it, not run by one). */
  command: string | null
  env: ServiceEnvVar[]
  ports: ServicePort[]
  volumes: ServiceVolume[]
  httpPort: number | null
  restartPolicy: ServiceRestartPolicy
  containerId: string | null
  state: ServiceState
  error: string | null
  createdAt: string
}

export type ProjectVersion = {
  id: string
  projectId: string
  version: number
  config: Omit<Project, "id" | "currentVersion" | "favorite" | "tags" | "createdAt">
  createdAt: string
}

export type ProjectImageBuild = {
  id: string
  projectId: string
  version: number
  imageRef: string
  state: "building" | "ready" | "error"
  logs: string
  /**
   * The build as timestamped blocks. Null on every build recorded before the column existed —
   * those are redrawn from their log alone, without durations. Treat absence as "this build
   * predates steps", never as "this build had none".
   */
  steps: BuildStep[] | null
  createdAt: string
}

// ─── Resources overview (cross-project) ──────────────────────────────────────

export type ContainerStats = { cpuPercent: number; memUsageMb: number; memLimitMb: number; memPercent: number }

export type WorkerResource = {
  id: string
  name: string
  projectId: string
  projectName: string
  /** The project has Spunto IDE: the worker serves code-server. */
  ide: boolean
  state: string
  running: boolean
  projectVersion: number
  /** The task the worker runs (the latest, if several used it). */
  taskId: string | null
  taskTitle: string | null
  createdAt: string
  stats: ContainerStats | null
}

export type ServiceResource = {
  id: string
  slug: string
  image: string
  state: string
  running: boolean
  /** In-cluster address workers use, e.g. `http://elasticsearch:9200`. */
  address: string
  createdAt: string
  stats: ContainerStats | null
}

export type VolumeResource = {
  name: string
  sizeBytes: number
  /**
   * `shared` is a project-level volume mounted in every worker of that project;
   * `service` belongs to a shared service, not to any project.
   */
  kind: "workspace" | "docker" | "containerd" | "shared" | "service" | "other"
  workerId: string | null
  workerName: string | null
  projectId: string | null
  projectName: string | null
  /** The task of the worker owning the volume, if it runs one. */
  taskId: string | null
  taskTitle: string | null
  /** Set on a `service` volume: which shared service owns it. */
  serviceSlug: string | null
  /** `shared` volumes only: where it lands in each worker, and how many mount it. */
  mountPath: string | null
  mountedBy: number | null
  inUse: boolean
}

export type ImageResource = {
  ref: string
  sizeBytes: number
  containers: number
  projectId: string | null
  projectName: string | null
  version: number | null
}

/** A Docker network, whose it is and who is on it (services/resources.ts). */
export type NetworkResource = {
  id: string
  name: string
  driver: string
  subnets: string[]
  kind: "worker" | "shared" | "system" | "other"
  running: string[]
  stopped: string[]
  lite: boolean
  workerId: string | null
  workerName: string | null
  workerState: string | null
  projectId: string | null
  projectName: string | null
  taskId: string | null
  taskTitle: string | null
  composeProject: string | null
  unused: boolean
  createdAt: string | null
}

export type NetworkPruneResult = {
  removed: string[]
  failed: { name: string; error: string }[]
  overview: ResourcesOverview
}

/** How old each background measurement is (services/resources.ts). */
export type ResourcesFreshness = {
  statsAt: string | null
  sizesAt: string | null
  sizesDurationMs: number | null
  sizesMeasuringSince: string | null
  sizesError: string | null
}

export type ResourcesOverview = {
  freshness: ResourcesFreshness
  totals: {
    workersTotal: number
    workersRunning: number
    servicesTotal: number
    servicesRunning: number
    cpuPercent: number
    memUsageMb: number
    volumesCount: number
    volumesSizeBytes: number
    imagesCount: number
    imagesSizeBytes: number
    networksCount: number | null
    networksUnused: number
  }
  workers: WorkerResource[]
  services: ServiceResource[]
  volumes: VolumeResource[]
  images: ImageResource[]
  networks: NetworkResource[]
}

// ─── ⌘K search index (see services/search.ts) ────────────────────────────────

export type SearchKind = "project" | "worker" | "service" | "build" | "secret" | "template"

/** A proxied target, resolved client-side by `workerBaseUrl()` / `serviceBaseUrl()`. */
export type SearchTarget = { workerId: string; port?: number } | { serviceSlug: string; port?: number }

export type SearchHit = {
  id: string
  kind: SearchKind
  label: string
  description?: string
  meta?: string
  keywords: string[]
  /** In-app route. Absent on hits that live on a proxied subdomain, not this origin. */
  href?: string
  target?: SearchTarget
}

export type SearchIndex = { hits: SearchHit[]; generatedAt: string }

export type SecretMeta = { id: string; name: string }
export type Settings = { id: string; gitUserName: string | null; gitUserEmail: string | null; sshKeyPath: string | null; dotfilesRepo: string | null; dashboardColor: string | null; defaultProjectId: string | null; gcpRegistryConfigured: boolean }
export type HostKey = { name: string; hasPublic: boolean; encrypted: boolean }

/** GET /api/settings/ssh-agent — how workers authenticate with the selected key (lib/ssh-agent.ts). */
export type SshAgentStatus = {
  /** The key selected in Settings, or null when none (or the file is gone). */
  key: { name: string; encrypted: boolean } | null
  /** Workers get an agent socket (the proxy runs and its dir is mounted into them). */
  workerSocket: boolean
  /** Host agent mounted at HOST_SSH_AUTH_SOCK: reachable, and whether it holds the selected key. */
  hostAgent: { path: string; reachable: boolean; identities: number; hasKey: boolean }
  /** Our own agent holds the selected key (its passphrase was typed since the last restart). */
  unlocked: boolean
  /** Workers can use the selected key without being asked for anything. */
  usable: boolean
}

export type DevImage = { id: string; label: string; image: string; description: string }
export type DevFeature = {
  id: string
  label: string
  ociRef?: string
  localScript?: string
  description: string
  options?: { name: string; default: string; description: string }[]
}
/** Which registry /api/extensions is resolving ids against, so the UI can name it. */
export type ExtensionRegistryInfo = {
  /** Display name — "Open VSX", or the configured gallery's host. */
  name: string
  /** Registry homepage, for "view on <name>" links. */
  homeUrl?: string
  /** True when EXTENSIONS_GALLERY overrides the Open VSX default. */
  custom: boolean
}

/** An extension as served by /api/extensions (curated defaults or registry search hits). */
export type ExtensionSuggestion = {
  id: string
  label: string
  publisher: string
  description?: string
  downloads?: number
  verified?: boolean
  /** Latest published version, and the extension's own icon on Open VSX. */
  version?: string
  iconUrl?: string
  url?: string
}

/** Verdict of /api/extensions?id=… for a hand-typed identifier. */
export type ExtensionLookup = {
  id: string
  /** Shape check: `publisher.extension-id`. */
  valid: boolean
  /** Whether the active registry actually knows it. */
  found: boolean
  extension: ExtensionSuggestion | null
}
export type Template = {
  id: string
  name: string
  description: string
  stack: string
  image: string
  features?: { id: string; options?: Record<string, string> }[]
  postCreateCommand: string
  postStartCommand: string
  forwardPorts: number[]
}

// ─── Usage (/usage) ──────────────────────────────────────────────────────────

export type UsageTokens = { input: number; output: number; cacheRead: number; cacheCreation: number }

/** One row of a breakdown: a project, an agent app, a model. `cost` null = nothing reported it. */
export type UsageGroup = { id: string; name: string; cost: number | null; tasks: number; turns: number } & UsageTokens

export type UsageTask = {
  id: string
  projectId: string
  projectName: string | null
  title: string
  state: string
  agentAppId: string
  agentAppName: string
  model: string | null
  lastActivityAt: string
  /** Null when the harness reports no cost (Codex). */
  cost: number | null
  turns: number
  apiCalls: number
  toolCalls: number
  toolErrors: number
  peakContext: number
  contextWindow: number | null
} & UsageTokens

export type UsageReport = {
  /** 0 = all time. */
  days: number
  /** First day of the period (YYYY-MM-DD, in `timeZone`), null for all time. */
  from: string | null
  timeZone: string
  totals: UsageTokens & {
    cost: number
    /** Tasks that used tokens without reporting a cost — their spend is not in `cost`. */
    unpricedTasks: number
    tasks: number
    turns: number
    apiCalls: number
    toolCalls: number
    toolErrors: number
  }
  daily: (UsageTokens & { day: string; cost: number; turns: number; tasks: number })[]
  tasks: UsageTask[]
  projects: UsageGroup[]
  apps: UsageGroup[]
  models: UsageGroup[]
  /** `ms`: summed time from call to result, for the calls that got one. */
  tools: { name: string; n: number; errors: number; ms: number }[]
}

/** `GET /api/usage`: the last report of the period, computed in the background (services/usage-runner.ts). */
export type UsageSnapshot = {
  /** Null until the first one is made. */
  report: UsageReport | null
  computedAt: string | null
  durationMs: number | null
  /** A newer report is on its way: poll again. */
  computing: boolean
  /** The last computation failed. */
  error: string | null
}
