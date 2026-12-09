import { createApp } from "@spunto/boiler"
import type { Context } from "hono"
import { execFileSync } from "node:child_process"
import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { Layout, type Env } from "./Layout"
import { changelogOf, docOf, docsFor, hrefOf } from "./lib/docs"
import { lhref, UI, type Locale } from "./lib/i18n"
import { SITE_URL } from "./lib/site"
import { ChangelogPage } from "./pages/ChangelogPage"
import { DocPage } from "./pages/DocPage"
import { OgCard } from "./components/OgCard"
import { jsonLd, jsonLdScript } from "./lib/jsonld"
import { ogHtml } from "./lib/og"
import { HomePage } from "./pages/HomePage"
import { NotFoundPage } from "./pages/NotFoundPage"

// lite.spunto.net: the home (pages/HomePage.tsx, the design system's marketing blocks), the docs (markdown, both languages), the API
// reference, and the files a running Lite or a crawler reads. Exported to static files (vite.config.ts): each page
// at `<path>/index.html`, as GitHub Pages serves them. The pages' addresses end with `/`.
const app = createApp<Env>({ layout: Layout })

const HOME = {
  en: {
    title: "Spunto Lite — self-hosted dev environments and agent sandboxes in one container",
    description:
      "Spunto Lite is an MIT-licensed control plane you run on your own machine: devcontainer-style projects, disposable Docker workspaces with an IDE in the browser, a persistent terminal, shared services, and coding agents (Claude Code, Codex, Mistral Vibe) you review before accepting. One container, your Docker socket, no account.",
  },
  fr: {
    title: "Spunto Lite — environnements de dev et sandboxes d’agents auto-hébergés, dans un conteneur",
    description:
      "Spunto Lite est un plan de contrôle sous licence MIT que vous faites tourner sur votre machine : projets à la devcontainer, espaces de travail Docker jetables avec un IDE dans le navigateur, terminal persistant, services partagés, et agents de code (Claude Code, Codex, Mistral Vibe) que vous relisez avant d’accepter. Un conteneur, votre socket Docker, aucun compte.",
  },
}

for (const locale of ["en", "fr"] as const) {
  // The home: pages/HomePage.tsx, its words in home/copy.ts and its figures in home/facts.ts.
  app.get(lhref(locale, "/"), (c) => c.render(<HomePage locale={locale} />, HOME[locale]))
  app.get(lhref(locale, "/docs/"), (c) => renderDoc(c, locale, "introduction"))
  app.get(lhref(locale, "/changelog/"), (c) =>
    c.render(<ChangelogPage locale={locale} />, {
      title: `${changelogOf(locale).data.title} — Spunto Lite`,
      description: changelogOf(locale).data.description,
      js: false,
    }),
  )
  // Where the changelog was, in the docs, until it got its own page: a link to it still lands on it.
  app.get(lhref(locale, "/docs/changelog/"), (c) => {
    const to = lhref(locale, "/changelog/")
    return c.html(
      `<!doctype html><html lang="${locale}"><head><meta charset="utf-8"><title>${UI[locale].changelog} — Spunto Lite</title><link rel="canonical" href="${SITE_URL}${to}"><meta name="robots" content="noindex"><meta http-equiv="refresh" content="0; url=${to}"></head><body><a href="${to}">${SITE_URL}${to}</a><script>location.replace(${JSON.stringify(to)} + location.hash)</script></body></html>`,
    )
  })
  app.get(lhref(locale, "/docs/:slug/"), (c) => renderDoc(c, locale, c.req.param("slug") ?? ""))
}

// The Open Graph card of a language, at its exact size (1200 × 630), for scripts/og.mjs to capture into public/ from
// the dev server. Dev only: the export would otherwise have to publish it (the images are what it publishes).
if (import.meta.env.DEV)
  app.get("/_og/:locale/", (c) => {
    const locale = c.req.param("locale")
    if (locale !== "en" && locale !== "fr") return c.notFound()
    c.set("bare", true)
    return c.render(<OgCard locale={locale} />, { title: "Spunto Lite", description: HOME[locale].description })
  })

function renderDoc(c: Context, locale: Locale, slug: string) {
  const doc = docOf(locale, slug)
  if (!doc) return c.notFound()
  // A page of documentation is plain HTML (`js: false`, Boiler 0.14): no JavaScript to download, like the Astro site
  // was. Its links load the next page for real; the theme toggle works by the layout's inline script.
  return c.render(<DocPage locale={locale} doc={doc} />, {
    title: `${doc.data.title} — ${locale === "fr" ? "Doc Spunto Lite" : "Spunto Lite docs"}`,
    description: doc.data.description,
    js: false,
  })
}

// The interactive reference of /openapi.json (Scalar), like Cloud's /api/docs: a page of its own, outside the layout —
// Scalar lays out the whole page. Linked from /docs/api/.
const API_DESCRIPTION = "Every operation of the Spunto Lite API, generated from its OpenAPI spec."
// Scalar draws the page in the browser: without JavaScript (a crawler that doesn't run it), the <noscript> says what
// the page is and links to the spec and the docs.
function apiIndex() {
  const spec = JSON.parse(readFileSync(resolve(process.cwd(), "../openapi.json"), "utf8")) as {
    tags?: { name: string }[]
    paths: Record<string, Record<string, { summary?: string; tags?: string[] }>>
  }
  const esc = (s: string) => s.replaceAll("&", "&amp;").replaceAll("<", "&lt;")
  const ops = Object.entries(spec.paths).flatMap(([path, methods]) =>
    Object.entries(methods).map(([method, op]) => ({ path, method: method.toUpperCase(), summary: op.summary ?? "", tag: op.tags?.[0] ?? "Other" })),
  )
  const tags = [...new Set([...(spec.tags ?? []).map((t) => t.name), ...ops.map((o) => o.tag)])].filter((t) => ops.some((o) => o.tag === t))
  return `<main><h1>API reference · Spunto Lite</h1><p>${API_DESCRIPTION} <a href="/openapi.json">openapi.json</a> · <a href="/docs/api/">API docs</a> · <a href="/">Spunto Lite</a></p>${tags
    .map((tag) => `<h2>${esc(tag)}</h2><ul>${ops.filter((o) => o.tag === tag).map((o) => `<li><code>${o.method} ${esc(o.path)}</code> — ${esc(o.summary)}</li>`).join("")}</ul>`)
    .join("")}</main>`
}
const jsonLdHtml = `<script type="application/ld+json">${jsonLdScript(jsonLd("en", { home: false }))}</script>`
app.get("/api/", (c) =>
  c.html(
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>API reference · Spunto Lite</title><meta name="description" content="${API_DESCRIPTION}"><link rel="canonical" href="${SITE_URL}/api/"><link rel="alternate" hreflang="en" href="${SITE_URL}/api/"><link rel="alternate" hreflang="x-default" href="${SITE_URL}/api/"><link rel="icon" href="/favicon.svg" type="image/svg+xml">${ogHtml({ locale: "en", title: "API reference · Spunto Lite", description: API_DESCRIPTION, url: `${SITE_URL}/api/`, translated: false })}${jsonLdHtml}</head><body><noscript>${apiIndex()}</noscript><script id="api-reference" data-url="/openapi.json"></script><script src="https://cdn.jsdelivr.net/npm/@scalar/api-reference"></script></body></html>`,
  ),
)

/**
 * `/latest.json`: the latest Spunto Lite image published on GHCR — what a running Lite compares its own revision with
 * to say « New version available » (services/latest-release.ts in the app).
 *
 * The image is built from every push to main except the ones that only touch the site (the `paths-ignore` of
 * .github/workflows/docker.yml): the latest release is the last commit outside those paths. docker.yml redeploys the
 * site once the image is pushed, so this file never names an image that isn't there yet. Needs the git history
 * (site.yml checks out with fetch-depth 0). Built from `site/`, hence the `..`.
 */
app.get("/latest.json", (c) => {
  const git = (...args: string[]) => execFileSync("git", args, { encoding: "utf8" }).trim()
  const image = "ghcr.io/spuntodotnet/spunto-lite:latest"
  let body: Record<string, string | null>
  try {
    const revision = git("log", "-1", "--first-parent", "--format=%H", "--", "..", ":(exclude)../site", ":(exclude)../.github/workflows/site.yml")
    body = { revision, date: git("log", "-1", "--format=%cI", revision), image }
  } catch {
    body = { revision: null, date: null, image }
  }
  return c.body(JSON.stringify(body, null, 2), 200, { "content-type": "application/json" })
})

/**
 * `/openapi.json`: the API of the latest Lite, as OpenAPI 3.1 — the `openapi.json` at the root of the repository,
 * generated from the app's routes (`npm run openapi`, scripts/openapi.ts). The same file a running Lite serves on its
 * own `/openapi.json`. Republished with every image (docker.yml redeploys the site once the image is pushed).
 */
app.get("/openapi.json", (c) =>
  c.body(readFileSync(resolve(process.cwd(), "../openapi.json"), "utf8"), 200, { "content-type": "application/json" }),
)

// The sitemap: every public page, in address order, with its other language and the x-default (`xhtml:link`). At
// /sitemap.xml (robots.txt names it); /sitemap-index.xml, the address the Astro site gave it, still lists it.
const xml = (body: string) => ({ body: `<?xml version="1.0" encoding="UTF-8"?>${body}`, type: { "content-type": "application/xml" } })
app.get("/sitemap-index.xml", (c) => {
  const { body, type } = xml(
    `<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><sitemap><loc>${SITE_URL}/sitemap.xml</loc></sitemap></sitemapindex>`,
  )
  return c.body(body, 200, type)
})
app.get("/sitemap.xml", (c) => {
  // [path, has a version in the other language]
  const pages: [string, boolean][] = [["/api/", false]]
  for (const locale of ["en", "fr"] as const) {
    pages.push([lhref(locale, "/"), true])
    pages.push([lhref(locale, "/changelog/"), true])
    for (const doc of docsFor(locale)) pages.push([hrefOf(locale, doc.slug), true])
  }
  const bare = (path: string) => path.replace(/^\/fr(?=\/)/, "")
  const link = (lang: string, path: string) => `<xhtml:link rel="alternate" hreflang="${lang}" href="${SITE_URL}${path}"/>`
  const urls = pages
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([path, translated]) => {
      const alternates = translated
        ? [...(["en", "fr"] as const).map((l) => link(l, lhref(l, bare(path)))), link("x-default", bare(path))].join("")
        : [link("en", path), link("x-default", path)].join("")
      return `<url><loc>${SITE_URL}${path}</loc>${alternates}</url>`
    })
    .join("")
  const { body, type } = xml(`<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">${urls}</urlset>`)
  return c.body(body, 200, type)
})

// 404.html in the export: GitHub Pages serves it for an address the site doesn't have.
app.notFound((c) => {
  c.set("notFound", true)
  return c.render(<NotFoundPage />, { title: "Page not found — Spunto Lite", description: "This page doesn’t exist.", status: 404 })
})

export default app
