import { SpuntoLogo } from "@spunto/design-system/brand"
import { SiteFooter, SiteHeader } from "@spunto/design-system/marketing"
import { lhref, switchLocale, REPO_URL, SPUNTO_URL, UI, type Locale } from "../lib/i18n"
import { ThemeToggle } from "./ThemeToggle"

// The bar and the footer of every page: the design system's `SiteHeader` / `SiteFooter`, fed with this site's links.
// Server components; the header brings its own prop-less island (scroll, Escape), the theme toggle is another.

function Logo({ locale, size }: { locale: Locale; size: number }) {
  return (
    <a href={lhref(locale, "/")} className="flex items-center gap-2.5">
      <SpuntoLogo tone="product" size={size} title="Spunto" />
      <span className="font-display text-base font-bold tracking-tight">
        Spunto <span className="text-surface-accent">Lite</span>
      </span>
    </a>
  )
}

/** Above the bar of every page: Spunto Lite has stopped (2027-01-01). Over the home's hero the bar is fixed:
 *  the note stays on top and the layout moves the bar down by its height (`top-10`). */
export function Discontinued({ locale, overHero }: { locale: Locale; overHero: boolean }) {
  return (
    <p role="note" className={`flex h-10 items-center justify-center bg-foreground px-4 text-sm font-medium text-background ${overHero ? "sticky top-0 z-[60]" : ""}`}>
      {locale === "fr" ? "Spunto Lite est arrêté." : "Spunto Lite is discontinued."}
    </p>
  )
}

/** Over the home's hero (`overHero`): transparent on its field surface, solid paper once the page scrolls. Elsewhere,
 *  sticky on the paper. */
export function Header({ locale, path, overHero }: { locale: Locale; path: string; overHero: boolean }) {
  const t = UI[locale]
  const other: Locale = locale === "en" ? "fr" : "en"
  return (
    <SiteHeader
      logo={<Logo locale={locale} size={30} />}
      overlay={overHero}
      surface={overHero ? "field" : "paper"}
      scrolledSurface={overHero ? "paper" : undefined}
      links={[
        { label: t.docs, href: lhref(locale, "/docs/"), active: /^(\/fr)?\/docs(\/|$)/.test(path) },
        { label: t.changelog, href: lhref(locale, "/changelog/"), active: /^(\/fr)?\/changelog(\/|$)/.test(path) },
        { label: t.github, href: REPO_URL },
      ]}
      utilities={
        <>
          <a
            href={switchLocale(path, other)}
            hrefLang={other}
            lang={other}
            title={t.languageName}
            className="rounded-md px-2.5 py-1.5 font-mono text-xs uppercase tracking-[0.14em] transition-colors hover:text-surface-foreground"
          >
            {other}
          </a>
          <ThemeToggle label={t.theme} />
        </>
      }
      cta={{ label: t.getStarted, href: lhref(locale, "/docs/installation/") }}
      menuLabel={t.menu}
    />
  )
}

export function Footer({ locale }: { locale: Locale }) {
  const t = UI[locale]
  const spunto = locale === "fr" ? `${SPUNTO_URL}/fr` : SPUNTO_URL
  return (
    <SiteFooter
      logo={<Logo locale={locale} size={24} />}
      tagline={t.footerTagline}
      columns={[
        {
          title: "Spunto Lite",
          links: [
            { label: t.docs, href: lhref(locale, "/docs/") },
            { label: t.changelog, href: lhref(locale, "/changelog/") },
            { label: t.github, href: REPO_URL },
          ],
        },
        { title: "Spunto", links: [{ label: "spunto.net", href: spunto }] },
      ]}
      bottom={
        <>
          <a href={spunto} className="hover:text-surface-foreground">
            {t.footerBy}
          </a>
          <span>
            {t.license} · {t.builtOn}{" "}
            <a href="https://ui.shadcn.com" className="hover:text-surface-foreground">
              shadcn/ui
            </a>
          </span>
        </>
      }
    />
  )
}
