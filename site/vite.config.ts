import boiler from "@spunto/boiler/vite"
import tailwindcss from "@tailwindcss/vite"
import { readdirSync } from "node:fs"
import { defineConfig, runnerImport, type Plugin } from "vite"
import { SITE_URL } from "./src/lib/site"

// The brand kit and the design system ship TypeScript source: the server builds compile them instead of leaving them
// to Node.
const sources = ["@spunto/brand-kit", "@spunto/design-system"]

// The home's words and figures (src/home/check.ts: both languages, every figure sourced, links that are paths or
// https) — what `npm test` checks too: an error stops `vite build` — the CI's too (site.yml) —, `vite` (dev) prints it.
function homeCheck(): Plugin {
  let checked = false
  return {
    name: "home-check",
    async buildStart() {
      // the build runs this hook once per environment (rsc, ssr, client): check once
      if (checked) return
      checked = true
      const { module } = await runnerImport<typeof import("./src/home/check")>("./src/home/check.ts", {
        root: import.meta.dirname,
        configFile: false,
      })
      for (const i of module.checkHome()) {
        const message = `src/home (${i.path}): ${i.message}`
        if (this.meta.watchMode === false) this.error(`the home doesn't hold: ${message}`)
        else this.warn(message)
      }
    },
  }
}

// Every docs page, in both languages: the sidebars link to them all, `paths` names them anyway so that a page no
// link reaches is still exported — `/docs/changelog/` among them, the changelog's old address, now a redirect to
// `/changelog/` (app.tsx). URLs end with `/`, as GitHub Pages serves a folder's index.html.
const docsPaths = () =>
  ["en", "fr"].flatMap((locale) =>
    readdirSync(`src/content/docs/${locale}`)
      .filter((file) => file.endsWith(".md"))
      .map((file) => file.slice(0, -3))
      .map((slug) => `${locale === "fr" ? "/fr" : ""}/docs/${slug === "introduction" ? "" : `${slug}/`}`),
  )

// lite.spunto.net — Boiler (Hono + React Server Components), exported as static files to dist/static, which
// .github/workflows/site.yml publishes. English without a prefix, French under /fr, like spunto.net.
export default defineConfig({
  plugins: [
    tailwindcss(),
    homeCheck(),
    boiler({
      allowedHosts: true,
      // Pages rendered as requests to the production origin: an absolute address the site writes (canonical, og:image)
      // is its own, followed by the export — an og:image that isn't a file of the build fails it.
      export: { origin: SITE_URL, paths: docsPaths },
      // Not pages of the layout — the API reference (Scalar's own HTML), the JSON files, the changelog's old address —:
      // a link to one loads it, instead of asking first for a payload it doesn't have.
      reload: ["/api", "/openapi.json", "/latest.json", "/docs/changelog", "/fr/docs/changelog"],
    }),
  ],
  ssr: { noExternal: sources },
  environments: {
    rsc: { resolve: { noExternal: sources } },
    ssr: { resolve: { noExternal: sources } },
  },
})
