import { SpuntoLogo } from "@spunto/design-system/brand"
import { lhref, switchLocale, REPO_URL, UI, type Locale } from "../lib/i18n"
import { NavHeader, ThemeToggle } from "./NavHeader"

const OVER_DARK_HOVER = "group-data-[over-dark]/nav:not-group-data-[scrolled]/nav:hover:text-white"

export function SiteNav({ locale, path, overDark, wide }: { locale: Locale; path: string; overDark: boolean; wide: boolean }) {
  const t = UI[locale]
  const other: Locale = locale === "en" ? "fr" : "en"
  const inDocs = /^(\/fr)?\/docs(\/|$)/.test(path)
  const inChangelog = /^(\/fr)?\/changelog(\/|$)/.test(path)
  return (
    <NavHeader overDark={overDark}>
      <div className={`mx-auto flex h-16 items-center justify-between gap-4 px-5 md:px-10 ${wide ? "max-w-7xl" : "max-w-6xl"}`}>
        <a href={lhref(locale, "/")} className="flex items-center gap-2.5">
          <SpuntoLogo tone="product" size={30} title="Spunto" />
          <span className="font-display text-base font-bold tracking-tight text-foreground group-data-[over-dark]/nav:not-group-data-[scrolled]/nav:text-white">
            Spunto <span className="text-primary group-data-[over-dark]/nav:not-group-data-[scrolled]/nav:text-signal">Lite</span>
          </span>
        </a>

        <nav className="flex items-center gap-1 text-sm text-muted-foreground group-data-[over-dark]/nav:not-group-data-[scrolled]/nav:text-stone-300">
          <a
            href={lhref(locale, "/docs/")}
            className={`rounded-md px-3 py-1.5 transition-colors hover:text-foreground ${OVER_DARK_HOVER}${inDocs ? " text-foreground" : ""}`}
          >
            {t.docs}
          </a>
          <a
            href={lhref(locale, "/changelog/")}
            className={`hidden rounded-md px-3 py-1.5 transition-colors hover:text-foreground sm:inline ${OVER_DARK_HOVER}${inChangelog ? " text-foreground" : ""}`}
          >
            {t.changelog}
          </a>
          <a href={REPO_URL} className={`hidden rounded-md px-3 py-1.5 transition-colors hover:text-foreground sm:inline ${OVER_DARK_HOVER}`}>
            {t.github}
          </a>
          <a
            href={switchLocale(path, other)}
            hrefLang={other}
            lang={other}
            className={`rounded-md px-3 py-1.5 font-mono text-xs uppercase tracking-[0.14em] transition-colors hover:text-foreground ${OVER_DARK_HOVER}`}
            title={t.languageName}
          >
            {other}
          </a>
          <ThemeToggle label={t.theme} className={`rounded-md p-2 transition-colors hover:text-foreground ${OVER_DARK_HOVER}`} />
          <a
            href={lhref(locale, "/docs/installation/")}
            className="ml-1 hidden rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90 md:inline-flex"
          >
            {t.getStarted}
          </a>
        </nav>
      </div>
    </NavHeader>
  )
}
