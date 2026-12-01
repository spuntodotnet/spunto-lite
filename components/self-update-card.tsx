"use client"

import { useEffect, useRef, useState } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { formatDistanceToNow } from "date-fns"
import { toast } from "@spunto/design-system"
import { AlertTriangle, ArrowUpCircle, CheckCircle2, Loader2, RefreshCw } from "lucide-react"
import { api } from "@/lib/api"
import type { SelfUpdateStatus, SelfUpdateUnsupported } from "@/lib/self-update"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"

export const SELF_UPDATE_QUERY_KEY = ["self-update"]

const REPO_URL = "https://github.com/spuntodotnet/spunto-lite"
const CHANGELOG_URL = "https://lite.spunto.net/docs/changelog"

const UNSUPPORTED: Record<SelfUpdateUnsupported, string> = {
  "not-in-docker": "Lite runs outside Docker here (npm run dev): update the checkout instead.",
  "local-build": "This image was built from a checkout: git pull, then docker compose up -d --build.",
  pinned: "This container runs a pinned image (a commit or version tag, or a digest): nothing newer is published behind it. Recreate it on :latest to update in a click.",
  disabled: "Updates are turned off (SPUNTO_LITE_UPDATES=off).",
  "inspect-failed": "Docker would not describe Lite's own container, so it can't recreate it.",
}

/** Polls a restart until a Lite answers with another report than `previousReport`: the update is over. */
type Follow = { previousReport: string | null }

function isSettled(follow: Follow | null, data: SelfUpdateStatus | undefined, isError: boolean) {
  return !!follow && !isError && !!data?.lastUpdate && data.lastUpdate.at !== follow.previousReport
}

/** The status, polled — fast while an update is under way or `follow`s a restart. */
export function useSelfUpdate(follow: Follow | null = null) {
  return useQuery({
    queryKey: SELF_UPDATE_QUERY_KEY,
    queryFn: () => api.get<SelfUpdateStatus>("/api/self-update"),
    refetchInterval: (q) =>
      (follow && !isSettled(follow, q.state.data, q.state.status === "error")) ||
      (q.state.data && q.state.data.phase !== "idle")
        ? 2_000
        : 10 * 60_000,
    // While Lite restarts, the requests fail: keep showing the last answer, and keep asking.
    retry: follow ? false : 3,
  })
}

function VersionLabel({ status }: { status: SelfUpdateStatus }) {
  if (!status.revision) return <span className="font-mono">{status.version}</span>
  return (
    <a
      href={`${REPO_URL}/commit/${status.revision}`}
      target="_blank"
      rel="noreferrer"
      className="font-mono underline-offset-2 hover:underline"
    >
      {status.revision.slice(0, 7)}
    </a>
  )
}

/**
 * **Updates** (services/self-update.ts): which version runs, whether a newer image is published, and
 * the button that pulls it and recreates Lite's container — the volumes, ports and key carried over,
 * the workers left running. Then it follows the restart and reloads the page on the new version.
 */
export function SelfUpdateCard() {
  const qc = useQueryClient()
  // Set from the click: the report there was before, compared rather than dated (the browser's clock
  // and Docker's needn't agree).
  const [restart, setRestart] = useState<Follow | null>(null)
  const { data: status, isError } = useSelfUpdate(restart)
  // The new Lite (reload onto it), or the old one put back (say why).
  const settled = isSettled(restart, status, isError)
  const following = restart !== null && !settled
  const announced = useRef<string | null>(null)

  const check = useMutation({
    mutationFn: () => api.get<SelfUpdateStatus>("/api/self-update?check=1"),
    onSuccess: (s) => qc.setQueryData(SELF_UPDATE_QUERY_KEY, s),
    onError: (e) => toast.error((e as Error).message),
  })
  const apply = useMutation({
    mutationFn: () => api.post<SelfUpdateStatus>("/api/self-update"),
    onMutate: () => qc.setQueryData<SelfUpdateStatus>(SELF_UPDATE_QUERY_KEY, (s) => (s ? { ...s, phase: "pulling" } : s)),
    onSuccess: (s) => {
      qc.setQueryData(SELF_UPDATE_QUERY_KEY, s)
      if (s.phase === "restarting") setRestart({ previousReport: s.lastUpdate?.at ?? null })
      else toast.success("Already up to date")
    },
    onError: (e) => {
      qc.invalidateQueries({ queryKey: SELF_UPDATE_QUERY_KEY })
      toast.error((e as Error).message)
    },
  })

  useEffect(() => {
    const report = settled ? status?.lastUpdate : null
    if (!report || announced.current === report.at) return
    announced.current = report.at
    if (report.ok) {
      toast.success("Spunto Lite is up to date")
      window.location.reload()
    } else toast.error("The update was rolled back")
  }, [settled, status])

  const busy = following || status?.phase === "pulling" || status?.phase === "restarting"
  const failed = status?.lastUpdate && !status.lastUpdate.ok ? status.lastUpdate : null
  const progress = status?.progress && status.progress.total > 0 ? status.progress.current / status.progress.total : null

  return (
    <Card id="updates">
      <CardHeader>
        <CardTitle className="text-base flex items-center gap-2">
          <ArrowUpCircle className="size-4" /> Updates
        </CardTitle>
        <CardDescription>
          Pull the latest Spunto Lite and restart on it, with the same volumes, ports and encryption key. Workers keep
          running and reconnect; the dashboard is away for a few seconds.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4 text-sm">
        {!status ? (
          <p className="text-muted-foreground">Loading…</p>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="text-muted-foreground">Version</span>
              <VersionLabel status={status} />
              {status.image && <span className="font-mono text-xs text-muted-foreground">{status.image}</span>}
            </div>

            {status.unsupported ? (
              <p className="text-muted-foreground">{UNSUPPORTED[status.unsupported]}</p>
            ) : busy ? (
              <div className="space-y-2">
                <p className="flex items-center gap-2">
                  <Loader2 className="size-4 animate-spin" />
                  {status.phase === "pulling"
                    ? `Downloading the new image${progress !== null ? ` · ${Math.round(progress * 100)} %` : "…"}`
                    : "Restarting on the new version…"}
                </p>
                {status.phase === "pulling" && progress !== null && (
                  <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                    <div className="h-full bg-primary transition-[width]" style={{ width: `${progress * 100}%` }} />
                  </div>
                )}
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-3">
                {status.available ? (
                  <>
                    <Badge>Update available</Badge>
                    <Button onClick={() => apply.mutate()} disabled={apply.isPending}>
                      Update and restart
                    </Button>
                    <a href={CHANGELOG_URL} target="_blank" rel="noreferrer" className="text-muted-foreground underline-offset-2 hover:underline">
                      What&apos;s new
                    </a>
                  </>
                ) : (
                  <span className="flex items-center gap-1.5 text-muted-foreground">
                    {status.checkedAt && !status.checkError && <CheckCircle2 className="size-4 text-emerald-600" />}
                    {status.checkError
                      ? "Couldn't reach the registry"
                      : status.checkedAt
                        ? `Up to date · checked ${formatDistanceToNow(new Date(status.checkedAt), { addSuffix: true })}`
                        : "Not checked yet"}
                  </span>
                )}
                <Button variant="ghost" size="sm" onClick={() => check.mutate()} disabled={check.isPending || apply.isPending}>
                  <RefreshCw className={check.isPending ? "size-3.5 animate-spin" : "size-3.5"} /> Check now
                </Button>
              </div>
            )}

            {status.checkError && !status.unsupported && (
              <p className="text-xs text-muted-foreground">{status.checkError}</p>
            )}
            {status.error && !busy && <p className="text-xs text-destructive">{status.error}</p>}

            {failed && !busy && (
              <div className="space-y-2 rounded-md border border-destructive/40 bg-destructive/5 p-3">
                <p className="flex items-center gap-2 font-medium">
                  <AlertTriangle className="size-4 text-destructive" />
                  The update to {failed.to.slice(0, 19)} was rolled back{" "}
                  {formatDistanceToNow(new Date(failed.at), { addSuffix: true })}: this version kept running.
                </p>
                {failed.error && (
                  <pre className="max-h-48 overflow-auto whitespace-pre-wrap font-mono text-xs text-muted-foreground">
                    {failed.error}
                  </pre>
                )}
              </div>
            )}
          </>
        )}
      </CardContent>
    </Card>
  )
}
