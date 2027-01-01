import "./styles/global.css"
import type { LayoutProps } from "@spunto/boiler"
import { Discontinued, Footer, Header } from "./components/SiteChrome"
import { SITE_URL } from "./lib/site"
import { localeOf, switchLocale } from "./lib/i18n"
import { jsonLd, jsonLdScript } from "./lib/jsonld"
import { ogTags } from "./lib/og"

// Light by default; the toggle's choice wins, before first paint.
const THEME = `if (localStorage.getItem("theme") === "dark") document.documentElement.classList.add("dark")`
// On a page sent without JavaScript (`js: false`, the docs), the theme toggle has no React to run its onClick: this
// does what it does. Not on the other pages: React handles the click there (a script React renders never runs).
const THEME_TOGGLE = `document.addEventListener("click", (e) => {
  if (!e.target.closest || !e.target.closest("#theme-toggle")) return
  localStorage.setItem("theme", document.documentElement.classList.toggle("dark") ? "dark" : "light")
})`

// Every page: its head (SEO, hreflang, Open Graph), the design system's header and footer (components/SiteChrome.tsx).
// What changes with the page is read from its address: the language (`/fr`), the home's header over its hero.
// `bare`: the page alone, without header and footer, not indexed — the Open Graph card that scripts/og.mjs captures.
export type Env = { Variables: { notFound?: boolean; bare?: boolean } }

export function Layout({ title, description, children, c, js }: LayoutProps<Env>) {
  // The not-found page (404.html) answers every address: it has none of its own — no canonical, no other language.
  const notFound = c.get("notFound") === true
  const bare = c.get("bare") === true
  const path = notFound ? "/" : c.req.path
  const locale = localeOf(path)
  const home = !notFound && (path === "/" || path === "/fr/")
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
        <link rel="sitemap" href="/sitemap.xml" />
        {/* Open Graph and Twitter: absolute addresses from SITE_URL, one image per language (lib/og.ts) */}
        {ogTags({ locale, title: title ?? "Spunto Lite", description: description ?? "", url: notFound ? undefined : canonical, translated: !notFound }).map(([attr, key, content]) =>
          attr === "property" ? <meta key={key} property={key} content={content} /> : <meta key={key} name={key} content={content} />,
        )}
        {bare && <meta name="robots" content="noindex" />}
        {!bare && !notFound && (
          <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(jsonLd(locale, { home })) }} />
        )}
        <meta name="theme-color" content="#1b2b4a" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <script dangerouslySetInnerHTML={{ __html: THEME }} />
        {js === false && <script dangerouslySetInnerHTML={{ __html: THEME_TOGGLE }} />}
      </head>
      <body className={`min-h-screen overflow-x-clip bg-background font-sans text-foreground antialiased ${home && !bare ? "[&>[data-site-header]]:!top-10" : ""}`}>
        {bare ? (
          children
        ) : (
          <>
            <Discontinued locale={locale} overHero={home} />
            <Header locale={locale} path={path} overHero={home} />
            {children}
            <Footer locale={locale} />
          </>
        )}
      </body>
    </html>
  )
}
