import "./styles/global.css"
import type { LayoutProps } from "@spunto/boiler"
import { SiteFooter } from "./components/SiteFooter"
import { SiteNav } from "./components/SiteNav"
import { SITE_URL } from "./lib/site"
import { localeOf, switchLocale } from "./lib/i18n"

// Light by default; the toggle's choice wins, before first paint.
const THEME = `if (localStorage.getItem("theme") === "dark") document.documentElement.classList.add("dark")`
// On a page sent without JavaScript (`js: false`, the docs), the theme toggle has no React to run its onClick: this
// does what it does. Not on the other pages: React handles the click there (a script React renders never runs).
const THEME_TOGGLE = `document.addEventListener("click", (e) => {
  if (!e.target.closest || !e.target.closest("#theme-toggle")) return
  localStorage.setItem("theme", document.documentElement.classList.toggle("dark") ? "dark" : "light")
})`

// Every page: its head (SEO, hreflang, Open Graph), the nav and the footer. What changes with the page is read from
// its address: the language (`/fr`), the home's nav over the dark product band, the docs' wider grid.
export type Env = { Variables: { notFound?: boolean } }

export function Layout({ title, description, children, c, js }: LayoutProps<Env>) {
  // The not-found page (404.html) answers every address: it has none of its own — no canonical, no other language.
  const notFound = c.get("notFound") === true
  const path = notFound ? "/" : c.req.path
  const locale = localeOf(path)
  const home = !notFound && (path === "/" || path === "/fr/")
  const docs = /^(\/fr)?\/docs\//.test(path)
  const url = (p: string) => new URL(p, SITE_URL).href
  const canonical = url(path)
  const alternates = { en: url(switchLocale(path, "en")), fr: url(switchLocale(path, "fr")) }
  return (
    // the theme's script sets `class="dark"` before React hydrates
    <html lang={locale} data-product="lite" suppressHydrationWarning>
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <title>{title}</title>
        <meta name="description" content={description} />
        {!notFound && (
          <>
            <link rel="canonical" href={canonical} />
            <link rel="alternate" hrefLang="en" href={alternates.en} />
            <link rel="alternate" hrefLang="fr" href={alternates.fr} />
            <link rel="alternate" hrefLang="x-default" href={alternates.en} />
          </>
        )}
        <link rel="icon" href="/favicon.svg" type="image/svg+xml" />
        <link rel="sitemap" href="/sitemap-index.xml" />
        <meta property="og:type" content="website" />
        <meta property="og:site_name" content="Spunto Lite" />
        <meta property="og:title" content={title} />
        <meta property="og:description" content={description} />
        {!notFound && <meta property="og:url" content={canonical} />}
        <meta property="og:image" content={url("/og.png")} />
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="theme-color" content="#1b2b4a" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <script dangerouslySetInnerHTML={{ __html: THEME }} />
        {js === false && <script dangerouslySetInnerHTML={{ __html: THEME_TOGGLE }} />}
      </head>
      <body className="min-h-screen overflow-x-clip bg-background font-sans text-foreground antialiased">
        <SiteNav locale={locale} path={path} overDark={home} wide={docs} />
        {children}
        <SiteFooter locale={locale} />
      </body>
    </html>
  )
}
