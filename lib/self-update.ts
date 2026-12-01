/**
 * What the dashboard and the server share about Lite updating itself (services/self-update.ts):
 * the status the Settings card and the sidebar read, and the plan the swap container follows
 * (services/self-update-helper.ts). Types only, safe to import client-side.
 */

/** Why this install can't update itself in a click — each one says what to do instead. */
export type SelfUpdateUnsupported =
  /** `npm run dev` on the host: there is no container to replace. */
  | "not-in-docker"
  /** An image built from a checkout (`docker compose up --build`): no registry has its next version. */
  | "local-build"
  /** Run from an immutable reference (`:sha-…`, `:1.2.3`, `@sha256:…`): nothing newer will ever be behind it. */
  | "pinned"
  /** `SPUNTO_LITE_UPDATES=off`. */
  | "disabled"
  /** Docker would not tell us about our own container. */
  | "inspect-failed"

export type SelfUpdatePhase = "idle" | "checking" | "pulling" | "restarting"

/** The outcome of the last swap, written by the swap container into the data volume. */
export type SelfUpdateReport = {
  at: string
  ok: boolean
  from: string
  to: string
  /** Why it was rolled back, with the tail of the new container's logs. */
  error?: string
}

export type SelfUpdateStatus = {
  /** This process's version (Dockerfile's SPUNTO_LITE_VERSION, else package.json). */
  version: string
  /** The commit it was built from, when CI built it. */
  revision: string | null
  /** The image reference followed for updates (the one this container was created from). */
  image: string | null
  unsupported: SelfUpdateUnsupported | null
  /** The registry has another image behind `image` than the one we run. */
  available: boolean
  checkedAt: string | null
  checkError: string | null
  phase: SelfUpdatePhase
  /** Bytes pulled so far / to pull, while `phase` is "pulling". */
  progress: { current: number; total: number } | null
  /** Why the last attempt stopped before the swap (pull failed, Docker refused…). */
  error: string | null
  lastUpdate: SelfUpdateReport | null
}

/** Everything the swap container needs, computed by the old Lite before it hands over. */
export type SelfUpdatePlan = {
  /** The container being replaced, and the name the new one takes. */
  oldId: string
  name: string
  from: string
  to: string
  /** Body of `POST /containers/create` for the new container. */
  create: Record<string, unknown>
  /** Networks to join after create, beside the one `create` names. */
  extraNetworks: { name: string; endpoint: Record<string, unknown> }[]
  /** Where to ask the new Lite whether it is up: `http://<host>:<port>/api/health`. */
  health: { network: string | null; port: number }
  /** Where to write the SelfUpdateReport, inside the swap container (the data volume's mount). */
  reportPath: string | null
}

/** The commit a CI-built version names (`latest-<sha>`, `1.2.3-<sha>`), or null. */
export function revisionOf(version: string): string | null {
  return /([0-9a-f]{40})$/.exec(version)?.[1] ?? null
}
