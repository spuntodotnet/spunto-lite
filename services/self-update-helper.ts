/**
 * The swap container of a self-update (services/self-update.ts): run once, from the image of the Lite
 * being replaced, with the Docker socket and the data volume. Follows the plan that Lite wrote:
 * stop it, keep it aside under another name, create and start its successor under its name, wait
 * for the successor to answer `/api/health` — and if it doesn't, put the old one back as it was.
 * Writes how it went into the data volume, where whichever Lite is left running reads it.
 *
 * Standalone on purpose: only dockerode, nothing of Lite's (no database, no env it would need).
 */
import { writeFileSync } from "node:fs"
import Docker from "dockerode"
import type { SelfUpdatePlan, SelfUpdateReport } from "../lib/self-update"

const HEALTH_TIMEOUT_MS = 3 * 60_000
const STOP_TIMEOUT_S = 30

const docker = new Docker({ socketPath: "/var/run/docker.sock" })
const plan = JSON.parse(process.env.SELF_UPDATE_PLAN ?? "null") as SelfUpdatePlan | null

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
const log = (msg: string) => console.log(`[self-update] ${msg}`)

function report(r: Omit<SelfUpdateReport, "at" | "from" | "to">) {
  if (!plan?.reportPath) return
  try {
    writeFileSync(plan.reportPath, JSON.stringify({ at: new Date().toISOString(), from: plan.from, to: plan.to, ...r }))
  } catch (err) {
    log(`could not write the report: ${err}`)
  }
}

/** Waits for the new container to answer, or says why it won't. */
async function waitHealthy(id: string): Promise<void> {
  const deadline = Date.now() + HEALTH_TIMEOUT_MS
  while (Date.now() < deadline) {
    const info = await docker.getContainer(id).inspect()
    if (!info.State.Running) throw new Error(`the new container stopped (exit code ${info.State.ExitCode})`)
    if (info.RestartCount > 0) throw new Error(`the new container restarted ${info.RestartCount} time(s)`)
    const host = plan!.health.network ? info.NetworkSettings.Networks[plan!.health.network]?.IPAddress : "127.0.0.1"
    if (host) {
      try {
        const res = await fetch(`http://${host}:${plan!.health.port}/api/health`, { signal: AbortSignal.timeout(3_000) })
        if (res.ok) return
      } catch {
        // Not listening yet: migrations, Next warming up.
      }
    }
    await sleep(2_000)
  }
  throw new Error(`the new container did not answer /api/health within ${HEALTH_TIMEOUT_MS / 1000} s`)
}

async function logsTail(id: string): Promise<string> {
  try {
    const buf = (await docker.getContainer(id).logs({ stdout: true, stderr: true, tail: 40 })) as unknown as Buffer
    // Demultiplex the 8-byte frame headers Docker puts in front of each chunk (no TTY).
    const out: string[] = []
    for (let i = 0; i + 8 <= buf.length; ) {
      const len = buf.readUInt32BE(i + 4)
      out.push(buf.subarray(i + 8, i + 8 + len).toString("utf8"))
      i += 8 + len
    }
    return out.join("").trim()
  } catch {
    return ""
  }
}

async function main() {
  if (!plan) throw new Error("SELF_UPDATE_PLAN is missing")
  // Let the old Lite answer the request that started us.
  await sleep(1_000)
  const old = docker.getContainer(plan.oldId)
  const aside = `${plan.name}-previous`
  await docker
    .getContainer(aside)
    .remove({ force: true })
    .catch(() => {})

  log(`stopping ${plan.name} (${plan.from})`)
  await old.stop({ t: STOP_TIMEOUT_S }).catch((err) => {
    if ((err as { statusCode?: number }).statusCode !== 304) throw err
  })
  await old.rename({ name: aside })

  let newId: string | null = null
  try {
    log(`starting ${plan.name} (${plan.to})`)
    const created = await docker.createContainer({ name: plan.name, ...plan.create } as Docker.ContainerCreateOptions)
    newId = created.id
    for (const n of plan.extraNetworks) {
      await docker
        .getNetwork(n.name)
        .connect({ Container: newId, EndpointConfig: n.endpoint })
        .catch((err) => log(`could not join ${n.name}: ${(err as Error).message}`))
    }
    await created.start()
    await waitHealthy(newId)
  } catch (err) {
    const tail = newId ? await logsTail(newId) : ""
    const error = `${(err as Error).message}${tail ? `\n\n${tail}` : ""}`
    log(`rolling back: ${error}`)
    if (newId) await docker.getContainer(newId).remove({ force: true }).catch(() => {})
    else await docker.getContainer(plan.name).remove({ force: true }).catch(() => {})
    await old.rename({ name: plan.name })
    await old.start()
    report({ ok: false, error })
    return
  }

  log(`${plan.name} is up on ${plan.to}; removing the previous container`)
  await old.remove({ force: true }).catch((err) => log(`could not remove ${aside}: ${(err as Error).message}`))
  report({ ok: true })
}

main().catch((err) => {
  log(`failed: ${(err as Error).stack ?? err}`)
  report({ ok: false, error: (err as Error).message })
  process.exit(1)
})
