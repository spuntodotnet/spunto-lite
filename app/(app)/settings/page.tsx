"use client"

import { useEffect, useState } from "react"
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query"
import { toast } from "@spunto/design-system"
import Link from "next/link"
import { KeyRound, User, FileCode2, Trash2, CheckCircle2, Lock, BarChart3, ChevronRight } from "lucide-react"
import { api } from "@/lib/api"
import type { Settings, HostKey } from "@/lib/types"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { Badge } from "@/components/ui/badge"
import { SshKeyUnlock, SSH_AGENT_QUERY_KEY } from "@/components/ssh-key-unlock"
import { McpServersCard } from "@/components/mcp-servers-card"
import { IntegrationsCard } from "@/components/integrations-card"
import { AppearanceCard } from "@/components/appearance-card"
import { DefaultProjectCard } from "@/components/default-project-card"
import { LiteConnectCard } from "@/components/lite-connect-card"
import { SelfUpdateCard } from "@/components/self-update-card"

// Google "G" mark (inline so we don't pull in an icon dependency).
function GoogleLogo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden focusable="false">
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  )
}

export default function SettingsPage() {
  const qc = useQueryClient()
  const { data: settings } = useQuery({ queryKey: ["settings"], queryFn: () => api.get<Settings>("/api/settings") })
  const { data: keys = [] } = useQuery({ queryKey: ["ssh-keys"], queryFn: () => api.get<HostKey[]>("/api/settings/ssh-keys") })

  const [name, setName] = useState("")
  const [email, setEmail] = useState("")
  const [keyPath, setKeyPath] = useState("")
  const [dotfilesRepo, setDotfilesRepo] = useState("")
  const [gcpKey, setGcpKey] = useState("")

  useEffect(() => {
    if (settings) {
      setName(settings.gitUserName ?? "")
      setEmail(settings.gitUserEmail ?? "")
      setKeyPath(settings.sshKeyPath ?? "")
      setDotfilesRepo(settings.dotfilesRepo ?? "")
    }
  }, [settings])

  const save = useMutation({
    mutationFn: () =>
      api.patch("/api/settings", {
        gitUserName: name || null,
        gitUserEmail: email || null,
        sshKeyPath: keyPath || null,
        dotfilesRepo: dotfilesRepo.trim() || null,
        // Write-only: only send the key when the user typed a new one, so saving
        // other settings never clears an existing credential.
        ...(gcpKey.trim() ? { gcpRegistryKey: gcpKey.trim() } : {}),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["settings"] })
      // The selected key may have changed, and with it whether it needs unlocking.
      qc.invalidateQueries({ queryKey: SSH_AGENT_QUERY_KEY })
      setGcpKey("")
      toast.success("Settings saved")
    },
    onError: (e) => toast.error((e as Error).message),
  })

  const removeGcpKey = useMutation({
    mutationFn: () => api.patch("/api/settings", { gcpRegistryKey: null }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["settings"] })
      setGcpKey("")
      toast.success("Registry credential removed")
    },
    onError: (e) => toast.error((e as Error).message),
  })

  return (
    <div className="max-w-2xl mx-auto p-6 space-y-6">
      <div>
        <h1 className="font-display text-2xl tracking-tight">Settings</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Git identity and SSH key injected into every worker, plus private registry access for base images.
        </p>
      </div>

      <SelfUpdateCard />

      <Link
        href="/settings/statistics"
        className="flex items-center gap-3 rounded-xl border border-border bg-card px-4 py-3 text-sm transition-colors hover:bg-muted/40"
        data-slot="settings-statistics-link"
      >
        <BarChart3 className="size-4 text-muted-foreground" />
        <span className="flex-1">
          <span className="font-medium">Statistics</span>
          <span className="block text-xs text-muted-foreground">How long your workers take to be usable, and where that time goes.</span>
        </span>
        <ChevronRight className="size-4 text-muted-foreground" />
      </Link>

      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <User className="size-4" /> Git identity
          </CardTitle>
          <CardDescription>Used for `git config user.name/email` inside workers.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="gn">Name</Label>
            <Input id="gn" value={name} onChange={(e) => setName(e.target.value)} placeholder="Ada Lovelace" />
          </div>
          <div className="space-y-2">
            <Label htmlFor="ge">Email</Label>
            <Input id="ge" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="ada@example.com" />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <KeyRound className="size-4" /> SSH key
          </CardTitle>
          <CardDescription>
            Discovered from your mounted <code className="font-mono text-xs">~/.ssh</code>. The selected private key is
            injected so `git push` works as you.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {keys.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No keys found. Mount your host <code className="font-mono text-xs">~/.ssh</code> (the compose file does this
              by default).
            </p>
          ) : (
            <div className="space-y-1.5">
              {keys.map((k) => (
                <label
                  key={k.name}
                  className="flex items-center gap-3 rounded-md border border-border px-3 py-2 cursor-pointer hover:bg-accent"
                >
                  <input
                    type="radio"
                    name="sshkey"
                    className="accent-[var(--primary)]"
                    checked={keyPath === k.name}
                    onChange={() => setKeyPath(k.name)}
                  />
                  <span className="font-mono text-sm">{k.name}</span>
                  {!k.hasPublic && <span className="text-xs text-muted-foreground">(no .pub)</span>}
                  {k.encrypted && (
                    <Badge variant="muted" className="ml-auto gap-1">
                      <Lock className="size-3" /> passphrase
                    </Badge>
                  )}
                </label>
              ))}
            </div>
          )}
          {keyPath !== (settings?.sshKeyPath ?? "") ? (
            keys.find((k) => k.name === keyPath)?.encrypted && (
              <p className="text-xs text-muted-foreground">Save settings, then unlock this key with its passphrase.</p>
            )
          ) : (
            <SshKeyUnlock />
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <FileCode2 className="size-4" /> Dotfiles
          </CardTitle>
          <CardDescription>
            A personal dotfiles repo, cloned into{" "}
            <code className="font-mono text-xs">~/dotfiles</code> on each worker&apos;s first boot; its install script (
            <code className="font-mono text-xs">install.sh</code>, <code className="font-mono text-xs">bootstrap.sh</code>,{" "}
            <code className="font-mono text-xs">setup.sh</code> or <code className="font-mono text-xs">script/setup</code>)
            is run, else every dotfile is symlinked into <code className="font-mono text-xs">$HOME</code>. Private repos use
            your SSH key.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-2">
          <Label htmlFor="df">Repository</Label>
          <Input
            id="df"
            value={dotfilesRepo}
            onChange={(e) => setDotfilesRepo(e.target.value)}
            placeholder="git@example.com:me/dotfiles.git"
          />
          <p className="text-xs text-muted-foreground">
            A full clone URL — SSH or HTTPS. Leave empty to disable.
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <GoogleLogo className="size-4" /> Container registry
          </CardTitle>
          <CardDescription>
            To use a <strong>private</strong> base image from Google Artifact Registry / GCR (e.g.{" "}
            <code className="font-mono text-xs">europe-west1-docker.pkg.dev/…</code>), paste a GCP credential — either a{" "}
            <strong>service-account key</strong> (<code className="font-mono text-xs">roles/artifactregistry.reader</code>)
            or your own <strong>gcloud user credentials</strong> (
            <code className="font-mono text-xs">~/.config/gcloud/application_default_credentials.json</code>, from{" "}
            <code className="font-mono text-xs">gcloud auth application-default login</code>). We exchange it for a
            short-lived token to pull, just like the host&apos;s credential helper. Stored encrypted; used only to pull
            images, never injected into workers.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {settings?.gcpRegistryConfigured && (
            <div className="flex items-center justify-between rounded-md border border-border px-3 py-2">
              <Badge variant="secondary" className="gap-1.5">
                <CheckCircle2 className="size-3.5" /> Key configured
              </Badge>
              <Button
                variant="ghost"
                size="sm"
                className="text-destructive hover:text-destructive"
                onClick={() => removeGcpKey.mutate()}
                disabled={removeGcpKey.isPending}
              >
                <Trash2 className="size-4" /> Remove
              </Button>
            </div>
          )}
          <div className="space-y-2">
            <Label htmlFor="gcp">{settings?.gcpRegistryConfigured ? "Replace credential" : "GCP credential"}</Label>
            <Textarea
              id="gcp"
              value={gcpKey}
              onChange={(e) => setGcpKey(e.target.value)}
              placeholder={'{\n  "type": "service_account" | "authorized_user",\n  ...\n}\n\n— raw JSON or its base64 encoding'}
              className="font-mono text-xs min-h-28"
              spellCheck={false}
            />
            <p className="text-xs text-muted-foreground">
              Accepts the raw JSON (service-account key or authorized_user credential) or its base64 encoding. Leave empty
              to keep the current one.
            </p>
          </div>
        </CardContent>
      </Card>

      <div className="flex justify-end">
        <Button onClick={() => save.mutate()} disabled={save.isPending}>
          {save.isPending ? "Saving…" : "Save settings"}
        </Button>
      </div>

      {/* Saved on each action, outside the form above. */}
      <DefaultProjectCard value={settings?.defaultProjectId} />
      <AppearanceCard initial={settings?.dashboardColor} />
      <IntegrationsCard />
      <McpServersCard />
      <LiteConnectCard />
    </div>
  )
}
