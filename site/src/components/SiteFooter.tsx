import { SpuntoLogo } from "@spunto/design-system/brand"
import { lhref, REPO_URL, SPUNTO_URL, UI, type Locale } from "../lib/i18n"

export function SiteFooter({ locale }: { locale: Locale }) {
  const t = UI[locale]
  const spunto = locale === "fr" ? `${SPUNTO_URL}/fr` : SPUNTO_URL
  const links: [string, string][] = [
    [t.docs, lhref(locale, "/docs/")],
    [t.changelog, lhref(locale, "/changelog/")],
    [t.github, REPO_URL],
    ["spunto.net", spunto],
  ]
  return (
    <footer className="border-t border-border">
      <div className="mx-auto flex max-w-6xl flex-col gap-6 px-5 py-10 md:flex-row md:items-center md:justify-between md:px-10">
        <div className="flex items-center gap-3">
          <SpuntoLogo tone="product" size={24} />
          <div>
            <p className="font-display text-sm font-bold tracking-tight">Spunto Lite</p>
            <p className="text-xs text-muted-foreground">{t.footerTagline}</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-muted-foreground">
          {links.map(([label, href]) => (
            <a key={href} href={href} className="transition-colors hover:text-foreground">
              {label}
            </a>
          ))}
        </div>
        <p className="text-xs text-muted-foreground/70">
          <a href={spunto} className="hover:text-foreground">
            {t.footerBy}
          </a>{" "}
          · {t.license} · {t.builtOn}{" "}
          <a href="https://ui.shadcn.com" className="hover:text-foreground">
            shadcn/ui
          </a>
        </p>
      </div>
    </footer>
  )
}
