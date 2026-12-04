import { lhref, UI } from "../lib/i18n"

// 404.html: GitHub Pages serves it for any address the site doesn't have, in either language — so both are on it.
export function NotFoundPage() {
  return (
    <main className="mx-auto flex min-h-[70vh] max-w-6xl flex-col justify-center px-5 pt-16 md:px-10">
      <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-primary">404</p>
      <h1 className="mt-3 font-display text-4xl font-bold tracking-tight">Page not found</h1>
      <p className="mt-4 max-w-[60ch] text-lg text-muted-foreground">
        This page doesn’t exist, or not anymore. The <a className="text-primary hover:underline" href="/docs/">{UI.en.docs.toLowerCase()}</a> start here.
      </p>
      <p lang="fr" className="mt-2 max-w-[60ch] text-muted-foreground">
        Cette page n’existe pas, ou plus. La <a className="text-primary hover:underline" href={lhref("fr", "/docs/")}>doc</a> commence ici.
      </p>
    </main>
  )
}
