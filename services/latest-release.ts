import { liteVersion } from "./telemetry"

/**
 * « New version available » (the sidebar's footer): lite.spunto.net publishes the latest image as
 * `/latest.json` (site/src/pages/latest.json.ts), and Lite compares it with the revision it was
 * built from. Read once at boot, then every CHECK_INTERVAL_MS. Only says so: updating is still the
 * user's `docker pull` (docs: Installation → Upgrade). `SPUNTO_LITE_UPDATE_CHECK=off` turns it off.
 */

const CHECK_INTERVAL_MS = 6 * 60 * 60_000
const LATEST_URL = process.env.SPUNTO_LITE_LATEST_URL?.trim() || "https://lite.spunto.net/latest.json"
const ENABLED = process.env.SPUNTO_LITE_UPDATE_CHECK !== "off"

export type LatestRelease = { revision: string; date: string | null }

export type ReleaseStatus = {
  /** This process's version (Dockerfile's SPUNTO_LITE_VERSION, else package.json). */
  version: string
  /** The commit it was built from, when CI built it (`latest-<sha>`); null for a local build. */
  revision: string | null
  latest: LatestRelease | null
  /** CI-built, and the published image is another commit. */
  available: boolean
}

type State = { latest: LatestRelease | null; started: boolean }

// On `globalThis`, like services/resources.ts: the check starts from server.ts's module graph, the
// route that reads it is bundled by Next — same process, two copies of this module.
const KEY = Symbol.for("spunto-lite.latest-release")
function state(): State {
  const g = globalThis as typeof globalThis & { [KEY]?: State }
  return (g[KEY] ??= { latest: null, started: false })
}

/** The commit a CI-built version names (`latest-<sha>`, `1.2.3-<sha>`), or null. */
export function revisionOf(version: string): string | null {
  return /([0-9a-f]{40})$/.exec(version)?.[1] ?? null
}

async function check(): Promise<void> {
  try {
    const res = await fetch(LATEST_URL, { signal: AbortSignal.timeout(10_000) })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    const body = (await res.json()) as { revision?: unknown; date?: unknown }
    if (typeof body.revision !== "string" || !/^[0-9a-f]{40}$/.test(body.revision)) throw new Error("no revision")
    state().latest = { revision: body.revision, date: typeof body.date === "string" ? body.date : null }
  } catch (err) {
    // Offline, or the site is down: keep what we knew, say nothing new.
    console.warn(`[latest-release] could not read ${LATEST_URL}: ${(err as Error).message}`)
  }
}

export function releaseStatus(): ReleaseStatus {
  const version = liteVersion()
  const revision = revisionOf(version)
  const latest = state().latest
  return { version, revision, latest, available: !!revision && !!latest && latest.revision !== revision }
}

/** Started once by server.ts. */
export function startLatestReleaseCheck(): void {
  const s = state()
  if (!ENABLED || s.started) return
  s.started = true
  void check()
  setInterval(() => void check(), CHECK_INTERVAL_MS).unref()
}
