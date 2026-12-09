"use client"

import { useState } from "react"
import Link from "next/link"
import { toast } from "@spunto/design-system"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import {
  Activity,
  Cpu,
  MemoryStick,
  HardDrive,
  Layers,
  Box,
  Container,
  Code2,
  ChevronRight,
  RefreshCw,
  Server,
  Network,
  Eraser,
} from "lucide-react"
import { cn } from "@/lib/utils"
import { api } from "@/lib/api"
import type {
  NetworkPruneResult,
  NetworkResource,
  ResourcesFreshness,
  ResourcesOverview,
  ServiceResource,
  WorkerResource,
} from "@/lib/types"
import { Button } from "@/components/ui/button"
import { ConfirmDialog } from "@/components/confirm-dialog"
import { workerBaseUrl } from "@/lib/worker-url"
import { cfgFor, ResourceBars, formatRelativeTime } from "@/components/worker-card"

// ─── Formatting helpers ──────────────────────────────────────────────────────

function formatBytes(bytes: number): string {
  if (bytes < 0) return "—"
  if (bytes === 0) return "0 B"
  const units = ["B", "KB", "MB", "GB", "TB"]
  const i = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)))
  const val = bytes / Math.pow(1024, i)
  return `${val.toFixed(val >= 100 || i === 0 ? 0 : 1)} ${units[i]}`
}

function formatMb(mb: number): string {
  return mb >= 1024 ? `${(mb / 1024).toFixed(2)} GB` : `${Math.round(mb)} MB`
}

const VOLUME_KIND_LABEL: Record<string, string> = {
  workspace: "Workspace",
  docker: "Docker (DinD)",
  containerd: "containerd (DinD)",
  shared: "Shared (project)",
  service: "Service data",
  other: "Other",
}

// ─── Summary tile ────────────────────────────────────────────────────────────

function StatTile({
  icon: Icon,
  label,
  value,
  sub,
  accent,
}: {
  icon: React.ComponentType<{ className?: string }>
  label: string
  value: string
  sub?: string
  accent?: string
}) {
  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <div className="flex items-center gap-2 text-xs text-muted-foreground">
        <Icon className={cn("size-4", accent)} /> {label}
      </div>
      <div className="mt-2 text-2xl font-semibold tabular-nums tracking-tight">{value}</div>
      {sub && <div className="text-xs text-muted-foreground mt-0.5">{sub}</div>}
    </div>
  )
}

// ─── Worker row (container) ──────────────────────────────────────────────────

function WorkerRow({ w }: { w: WorkerResource }) {
  const cfg = cfgFor(w.state)
  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className={cn("h-2 w-2 rounded-full shrink-0", cfg.dotClass)} />
            <Link
              href={`/projects/${w.projectId}/workers/${w.id}`}
              className="font-semibold text-sm leading-none hover:text-primary truncate"
            >
              {w.name}
            </Link>
            <span className={cn("inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-medium leading-none", cfg.pillClass)}>
              {cfg.label}
            </span>
            <span className="inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-mono leading-none bg-muted text-muted-foreground border-border">
              v{w.projectVersion}
            </span>
          </div>
          <div className="mt-1.5 text-[11px] text-muted-foreground flex items-center gap-1.5 flex-wrap">
            <Link href={`/projects/${w.projectId}`} className="hover:text-foreground truncate">
              {w.projectName}
            </Link>
            {w.taskId && (
              <>
                <span className="text-muted-foreground/40">·</span>
                <Link
                  href={`/projects/${w.projectId}/tasks/${w.taskId}`}
                  className="hover:text-foreground truncate max-w-[220px]"
                  title={w.taskTitle ?? undefined}
                >
                  {w.taskTitle}
                </Link>
              </>
            )}
            <span className="text-muted-foreground/40">·</span>
            <span>{formatRelativeTime(w.createdAt)}</span>
          </div>
        </div>
        {w.running && w.ide && (
          <a
            href={workerBaseUrl(w.id)}
            target="_blank"
            rel="noreferrer"
            title="Open in VS Code"
            className="shrink-0 inline-flex items-center gap-1 rounded-md border border-border px-2 py-1 text-[11px] text-muted-foreground hover:text-foreground hover:border-primary/40 transition-colors"
          >
            <Code2 className="size-3.5" /> VS Code
          </a>
        )}
      </div>

      {w.running && w.stats ? (
        <ResourceBars stats={w.stats} />
      ) : w.running ? (
        <div className="mt-3 rounded-lg border border-border/40 bg-muted/20 px-3 py-2.5 text-[11px] text-muted-foreground">
          Measuring CPU and memory…
        </div>
      ) : (
        <div className="mt-3 rounded-lg border border-border/40 bg-muted/20 px-3 py-2.5 text-[11px] text-muted-foreground">
          Not consuming resources ({cfg.label.toLowerCase()}).
        </div>
      )}
    </div>
  )
}

// ─── Shared-service row (container) ──────────────────────────────────────────

/**
 * A shared service, listed next to the workers because it's the same kind of thing
 * on the daemon — a container burning CPU and RAM — but with a lifecycle of its own:
 * no project, no worker, and it survives both.
 */
function ServiceRow({ s }: { s: ServiceResource }) {
  const cfg = cfgFor(s.state)
  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className={cn("h-2 w-2 rounded-full shrink-0", cfg.dotClass)} />
            <Link href="/services" className="font-semibold text-sm leading-none hover:text-primary truncate">
              {s.slug}
            </Link>
            <span className={cn("inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-medium leading-none", cfg.pillClass)}>
              {cfg.label}
            </span>
            <span className="inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-mono leading-none bg-muted text-muted-foreground border-border">
              shared
            </span>
          </div>
          <div className="mt-1.5 text-[11px] text-muted-foreground flex items-center gap-1.5 flex-wrap">
            <span className="font-mono truncate">{s.address}</span>
            <span className="text-muted-foreground/40">·</span>
            <span className="font-mono truncate" title={s.image}>
              {s.image}
            </span>
          </div>
        </div>
      </div>

      {s.running && s.stats ? (
        <ResourceBars stats={s.stats} />
      ) : s.running ? (
        <div className="mt-3 rounded-lg border border-border/40 bg-muted/20 px-3 py-2.5 text-[11px] text-muted-foreground">
          Measuring CPU and memory…
        </div>
      ) : (
        <div className="mt-3 rounded-lg border border-border/40 bg-muted/20 px-3 py-2.5 text-[11px] text-muted-foreground">
          Not consuming resources ({cfg.label.toLowerCase()}).
        </div>
      )}
    </div>
  )
}

// ─── Freshness of the background measurements ────────────────────────────────

function formatDuration(ms: number): string {
  const s = Math.round(ms / 1000)
  if (s < 60) return `${s} s`
  const m = Math.floor(s / 60)
  return s % 60 ? `${m} min ${s % 60} s` : `${m} min`
}

/**
 * CPU/memory and volume sizes are measured in the background (services/resources.ts) — the
 * sizes take minutes to walk on a machine with DinD workers — so the page says how old they are,
 * and lets you ask for a new walk.
 */
function Freshness({ f, onMeasure, pending }: { f: ResourcesFreshness; onMeasure: () => void; pending: boolean }) {
  const measuring = !!f.sizesMeasuringSince
  return (
    <div className="flex flex-col items-end gap-1.5 text-[11px] text-muted-foreground text-right shrink-0">
      <div>CPU &amp; memory {f.statsAt ? `sampled ${formatRelativeTime(f.statsAt)}` : "being sampled…"}</div>
      <div className="flex items-center gap-2">
        <span>
          {measuring ? (
            <span className="inline-flex items-center gap-1">
              <RefreshCw className="size-3 animate-spin" /> Measuring volume sizes (started {formatRelativeTime(f.sizesMeasuringSince!)})
            </span>
          ) : f.sizesAt ? (
            <>
              Volume sizes measured {formatRelativeTime(f.sizesAt)}
              {f.sizesDurationMs !== null && <> · took {formatDuration(f.sizesDurationMs)}</>}
            </>
          ) : (
            "Volume sizes not measured yet"
          )}
        </span>
        <Button size="sm" variant="outline" className="h-6 px-2 text-[11px]" disabled={measuring || pending} onClick={onMeasure}>
          Measure now
        </Button>
      </div>
      {f.sizesError && !measuring && <div className="text-destructive">Last measurement failed: {f.sizesError}</div>}
    </div>
  )
}

// ─── Docker networks ─────────────────────────────────────────────────────────

const NETWORK_KIND_LABEL: Record<NetworkResource["kind"], string> = {
  worker: "Worker",
  shared: "Shared (services)",
  system: "Docker",
  other: "Other",
}

/**
 * Docker's default address pools (172.17–31.0.0/16 and 192.168.0.0/16 cut in /20) make about
 * thirty networks, and every worker takes one: past that, a new worker fails with "all predefined
 * address pools have been fully subnetted".
 */
const DEFAULT_POOL_NETWORKS = 30

function NetworkOwner({ n }: { n: NetworkResource }) {
  if (n.kind === "worker") {
    if (!n.projectId) return <span className="text-muted-foreground">deleted worker</span>
    const cfg = cfgFor(n.workerState ?? "stopped")
    return (
      <span className="flex items-center gap-1.5 min-w-0">
        <span className={cn("h-2 w-2 rounded-full shrink-0", cfg.dotClass)} title={cfg.label} />
        <Link href={`/projects/${n.projectId}/workers/${n.workerId}`} className="shrink-0 hover:text-primary">
          {n.workerName ?? n.workerId}
        </Link>
        {n.taskId && (
          <>
            <span className="text-muted-foreground/40">·</span>
            <Link
              href={`/projects/${n.projectId}/tasks/${n.taskId}`}
              className="truncate max-w-[260px] text-muted-foreground hover:text-primary"
              title={n.taskTitle ?? undefined}
            >
              {n.taskTitle}
            </Link>
          </>
        )}
        <span className="text-muted-foreground/40">·</span>
        <Link href={`/projects/${n.projectId}`} className="shrink-0 text-muted-foreground hover:text-primary">
          {n.projectName}
        </Link>
      </span>
    )
  }
  if (n.composeProject) return <span className="text-muted-foreground">compose · {n.composeProject}</span>
  return <span className="text-muted-foreground">—</span>
}

function NetworksSection({ data }: { data: ResourcesOverview }) {
  const qc = useQueryClient()
  const [confirming, setConfirming] = useState(false)
  const prune = useMutation({
    mutationFn: () => api.post<NetworkPruneResult>("/api/resources/networks/prune"),
    onSuccess: (r) => {
      qc.setQueryData(["resources"], r.overview)
      if (r.failed.length > 0) toast.error(`${r.removed.length} removed, ${r.failed.length} refused: ${r.failed[0].error}`)
      else toast.success(r.removed.length === 0 ? "No unused network" : `${r.removed.length} network${r.removed.length === 1 ? "" : "s"} removed`)
    },
    onError: (e: unknown) => toast.error((e as Error).message),
  })
  const unused = data.networks.filter((n) => n.unused)
  const ofWorkers = unused.filter((n) => n.kind === "worker").length
  const count = data.totals.networksCount
  const crowded = count !== null && count >= DEFAULT_POOL_NETWORKS - 5

  return (
    <section>
      <div className="flex items-center justify-between gap-3 mb-3">
        <div className="flex items-center gap-2">
          <h2 className="text-sm font-medium text-muted-foreground">Docker networks</h2>
          <span className="inline-flex items-center justify-center min-w-5 h-5 px-1.5 rounded-full bg-muted text-[11px] text-muted-foreground tabular-nums">
            {count ?? "—"}
          </span>
        </div>
        <Button
          size="sm"
          variant="outline"
          className="h-7 px-2.5 text-xs"
          disabled={unused.length === 0 || prune.isPending}
          onClick={() => setConfirming(true)}
        >
          <Eraser className="size-3.5" /> {prune.isPending ? "Pruning…" : `Prune unused networks (${unused.length})`}
        </Button>
      </div>
      <p className={cn("text-xs mb-3", crowded ? "text-amber-600 dark:text-amber-400" : "text-muted-foreground")}>
        Every worker gets a network of its own, and Docker&apos;s default address pools hold about {DEFAULT_POOL_NETWORKS}.
        Once they are used up, new workers fail with <span className="font-mono">all predefined address pools have been fully subnetted</span>.
        A stopped worker keeps its network: pruning frees it, and it is recreated when the worker starts again.
      </p>
      {count === null ? (
        <EmptyState icon={Network} text="Docker didn't list its networks." />
      ) : (
        <div className="overflow-hidden rounded-xl border border-border">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border bg-muted/30 text-left text-[11px] uppercase tracking-wide text-muted-foreground">
                <th className="px-4 py-2 font-medium">Network</th>
                <th className="px-4 py-2 font-medium">Type</th>
                <th className="px-4 py-2 font-medium">Worker · task · project</th>
                <th className="px-4 py-2 font-medium text-right">Containers</th>
                <th className="px-4 py-2 font-medium text-center">In use</th>
              </tr>
            </thead>
            <tbody>
              {data.networks.map((n) => (
                <tr key={n.id} className="border-b border-border/50 last:border-0">
                  <td className="px-4 py-2 max-w-[260px]">
                    <div className="font-mono text-[11px] text-muted-foreground truncate" title={n.name}>
                      {n.name}
                    </div>
                    {n.subnets.length > 0 && <div className="font-mono text-[10px] text-muted-foreground/70">{n.subnets.join(", ")}</div>}
                  </td>
                  <td className="px-4 py-2 text-xs">{NETWORK_KIND_LABEL[n.kind]}</td>
                  <td className="px-4 py-2 text-xs">
                    <NetworkOwner n={n} />
                  </td>
                  <td
                    className="px-4 py-2 text-right font-mono tabular-nums text-xs"
                    title={[
                      n.running.length > 0 ? `Running: ${n.running.join(", ")}` : "",
                      n.stopped.length > 0 ? `Stopped: ${n.stopped.join(", ")}` : "",
                      n.lite ? "Spunto Lite is on it" : "",
                    ]
                      .filter(Boolean)
                      .join("\n") || undefined}
                  >
                    {n.running.length}
                    {n.stopped.length > 0 && <span className="text-muted-foreground"> +{n.stopped.length} stopped</span>}
                  </td>
                  <td className="px-4 py-2 text-center">
                    {n.unused ? (
                      <span className="inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-medium leading-none bg-muted text-muted-foreground border-border">
                        unused
                      </span>
                    ) : (
                      <span
                        className={cn(
                          "inline-block h-2 w-2 rounded-full",
                          n.running.length > 0 ? "bg-green-500" : "bg-zinc-400 dark:bg-zinc-600",
                        )}
                        title={n.running.length > 0 ? "A running container is on it" : "Kept: Docker's own, or shared"}
                      />
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title={`Prune ${unused.length} unused network${unused.length === 1 ? "" : "s"}?`}
        description={
          <>
            Like <span className="font-mono">docker network prune</span>: every network no running container is on —{" "}
            {ofWorkers} of stopped or deleted workers, {unused.length - ofWorkers} other
            {unused.length - ofWorkers === 1 ? "" : "s"} (other compose projects included). A stopped worker gets its network
            back when it starts. Docker&apos;s own networks and the shared one stay.
          </>
        }
        confirmLabel="Prune"
        icon={Eraser}
        destructive
        onConfirm={() => prune.mutate()}
      />
    </section>
  )
}

// ─── Section wrapper ─────────────────────────────────────────────────────────

function SectionHeader({ title, count }: { title: string; count: number }) {
  return (
    <div className="flex items-center gap-2 mb-3">
      <h2 className="text-sm font-medium text-muted-foreground">{title}</h2>
      <span className="inline-flex items-center justify-center min-w-5 h-5 px-1.5 rounded-full bg-muted text-[11px] text-muted-foreground tabular-nums">
        {count}
      </span>
    </div>
  )
}

// ─── Page ────────────────────────────────────────────────────────────────────

export default function ResourcesPage() {
  const qc = useQueryClient()
  // Cheap now: the slow measurements come from the background, this only reads them.
  const { data, isLoading } = useQuery({
    queryKey: ["resources"],
    queryFn: () => api.get<ResourcesOverview>("/api/resources"),
    refetchInterval: 5000,
  })
  const measure = useMutation({
    mutationFn: () => api.post<ResourcesOverview>("/api/resources/refresh"),
    onSuccess: (overview) => qc.setQueryData(["resources"], overview),
  })

  return (
    <div className="max-w-6xl mx-auto p-6 space-y-8">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="font-[family-name:var(--font-syne)] text-2xl font-bold tracking-tight">Resources</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Everything that&apos;s switched on across all projects — running containers, live CPU/memory, volumes, images and Docker networks.
          </p>
        </div>
        {data && <Freshness f={data.freshness} onMeasure={() => measure.mutate()} pending={measure.isPending} />}
      </div>

      {isLoading || !data ? (
        <p className="text-sm text-muted-foreground">Loading…</p>
      ) : (
        <>
          {/* Summary tiles */}
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
            <StatTile
              icon={Activity}
              accent="text-green-500"
              label="Running containers"
              value={`${data.totals.workersRunning + data.totals.servicesRunning}`}
              sub={`${data.totals.workersRunning}/${data.totals.workersTotal} workspaces · ${data.totals.servicesRunning}/${data.totals.servicesTotal} services`}
            />
            <StatTile
              icon={Cpu}
              label="CPU in use"
              value={`${data.totals.cpuPercent.toFixed(1)}%`}
              sub="summed across running"
            />
            <StatTile
              icon={MemoryStick}
              label="Memory in use"
              value={formatMb(data.totals.memUsageMb)}
              sub="summed across running"
            />
            <StatTile
              icon={HardDrive}
              label="Volumes"
              value={`${data.totals.volumesCount}`}
              sub={data.freshness.sizesAt ? formatBytes(data.totals.volumesSizeBytes) : "size being measured…"}
            />
            <StatTile
              icon={Layers}
              label="Project images"
              value={`${data.totals.imagesCount}`}
              sub={formatBytes(data.totals.imagesSizeBytes)}
            />
            <StatTile
              icon={Network}
              accent={
                data.totals.networksCount !== null && data.totals.networksCount >= DEFAULT_POOL_NETWORKS - 5 ? "text-amber-500" : undefined
              }
              label="Docker networks"
              value={data.totals.networksCount === null ? "—" : `${data.totals.networksCount}`}
              sub={`${data.totals.networksUnused} unused · ~${DEFAULT_POOL_NETWORKS} max by default`}
            />
          </div>

          {/* Containers */}
          <section>
            <SectionHeader title="Containers" count={data.workers.length} />
            {data.workers.length === 0 ? (
              <EmptyState icon={Container} text="No workspaces spawned yet." />
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                {data.workers.map((w) => (
                  <WorkerRow key={w.id} w={w} />
                ))}
              </div>
            )}
          </section>

          {/* Shared services */}
          <section>
            <SectionHeader title="Shared services" count={data.services.length} />
            {data.services.length === 0 ? (
              <EmptyState icon={Server} text="No shared service declared yet." />
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                {data.services.map((s) => (
                  <ServiceRow key={s.id} s={s} />
                ))}
              </div>
            )}
          </section>

          {/* Volumes */}
          <section>
            <SectionHeader title="Volumes" count={data.volumes.length} />
            {data.volumes.length === 0 ? (
              <EmptyState icon={HardDrive} text="No worker or service volumes on disk." />
            ) : (
              <div className="overflow-hidden rounded-xl border border-border">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border bg-muted/30 text-left text-[11px] uppercase tracking-wide text-muted-foreground">
                      <th className="px-4 py-2 font-medium">Volume</th>
                      <th className="px-4 py-2 font-medium">Type</th>
                      <th className="px-4 py-2 font-medium">Owner</th>
                      <th className="px-4 py-2 font-medium text-right">Size</th>
                      <th className="px-4 py-2 font-medium text-center">In use</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.volumes.map((v) => (
                      <tr key={v.name} className="border-b border-border/50 last:border-0">
                        <td className="px-4 py-2 font-mono text-[11px] text-muted-foreground truncate max-w-[240px]" title={v.name}>
                          {v.name}
                        </td>
                        <td className="px-4 py-2 text-xs">
                          {VOLUME_KIND_LABEL[v.kind] ?? v.kind}
                          {v.kind === "shared" && v.mountPath && (
                            <span className="ml-1.5 font-mono text-[11px] text-muted-foreground">{v.mountPath}</span>
                          )}
                        </td>
                        <td className="px-4 py-2 text-xs">
                          {v.kind === "service" ? (
                            <Link href="/services" className="inline-flex items-center gap-0.5 hover:text-primary truncate">
                              {v.serviceSlug ?? "orphaned service"} <ChevronRight className="size-3" />
                            </Link>
                          ) : v.kind === "shared" ? (
                            // A shared volume belongs to a project, not to one
                            // workspace: name its owner and how many mount it.
                            <span className="truncate">
                              {v.projectId && v.projectName ? (
                                <Link href={`/projects/${v.projectId}`} className="hover:text-primary">
                                  {v.projectName}
                                </Link>
                              ) : (
                                <span className="text-muted-foreground">(deleted project)</span>
                              )}
                              <span className="text-muted-foreground">
                                {" · "}
                                {v.mountedBy === null
                                  ? "—"
                                  : `${v.mountedBy} workspace${v.mountedBy === 1 ? "" : "s"}`}
                              </span>
                            </span>
                          ) : v.workerId ? (
                            <span className="flex items-center gap-1.5 min-w-0">
                              {v.projectId ? (
                                <Link href={`/projects/${v.projectId}/workers/${v.workerId}`} className="shrink-0 hover:text-primary">
                                  {v.workerName ?? v.workerId}
                                </Link>
                              ) : (
                                <span className="shrink-0">{v.workerId}</span>
                              )}
                              {v.projectId && v.taskId && (
                                <>
                                  <span className="text-muted-foreground/40">·</span>
                                  <Link
                                    href={`/projects/${v.projectId}/tasks/${v.taskId}`}
                                    className="truncate max-w-[260px] text-muted-foreground hover:text-primary"
                                    title={v.taskTitle ?? undefined}
                                  >
                                    {v.taskTitle}
                                  </Link>
                                </>
                              )}
                              {v.projectId && v.projectName && (
                                <>
                                  <span className="text-muted-foreground/40">·</span>
                                  <Link href={`/projects/${v.projectId}`} className="shrink-0 text-muted-foreground hover:text-primary">
                                    {v.projectName}
                                  </Link>
                                </>
                              )}
                            </span>
                          ) : (
                            <span className="text-muted-foreground">orphaned</span>
                          )}
                        </td>
                        <td
                          className="px-4 py-2 text-right font-mono tabular-nums text-xs"
                          title={v.sizeBytes < 0 ? "Not measured yet — sizes are measured in the background" : undefined}
                        >
                          {formatBytes(v.sizeBytes)}
                        </td>
                        <td className="px-4 py-2 text-center">
                          <span
                            className={cn(
                              "inline-block h-2 w-2 rounded-full",
                              v.inUse ? "bg-green-500" : "bg-zinc-400 dark:bg-zinc-600",
                            )}
                            title={v.inUse ? "Attached to a container" : "Not attached"}
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* Images */}
          <section>
            <SectionHeader title="Project images" count={data.images.length} />
            {data.images.length === 0 ? (
              <EmptyState icon={Box} text="No project images built yet." />
            ) : (
              <div className="overflow-hidden rounded-xl border border-border">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border bg-muted/30 text-left text-[11px] uppercase tracking-wide text-muted-foreground">
                      <th className="px-4 py-2 font-medium">Image</th>
                      <th className="px-4 py-2 font-medium">Project</th>
                      <th className="px-4 py-2 font-medium text-right">Containers</th>
                      <th className="px-4 py-2 font-medium text-right">Size</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.images.map((img) => (
                      <tr key={img.ref} className="border-b border-border/50 last:border-0">
                        <td className="px-4 py-2 font-mono text-[11px] text-muted-foreground truncate max-w-[260px]" title={img.ref}>
                          {img.ref}
                        </td>
                        <td className="px-4 py-2 text-xs">
                          {img.projectId ? (
                            <Link href={`/projects/${img.projectId}`} className="inline-flex items-center gap-0.5 hover:text-primary">
                              {img.projectName} <ChevronRight className="size-3" />
                            </Link>
                          ) : (
                            <span className="text-muted-foreground">{img.projectName ?? "—"}</span>
                          )}
                        </td>
                        <td className="px-4 py-2 text-right font-mono tabular-nums text-xs">{img.containers < 0 ? "—" : img.containers}</td>
                        <td className="px-4 py-2 text-right font-mono tabular-nums text-xs">{formatBytes(img.sizeBytes)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <NetworksSection data={data} />
        </>
      )}
    </div>
  )
}

function EmptyState({ icon: Icon, text }: { icon: React.ComponentType<{ className?: string }>; text: string }) {
  return (
    <div className="rounded-xl border border-dashed border-border py-10 text-center">
      <Icon className="size-6 mx-auto text-muted-foreground mb-2" />
      <p className="text-sm text-muted-foreground">{text}</p>
    </div>
  )
}
