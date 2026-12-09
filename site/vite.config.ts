import boiler from "@spunto/boiler/vite"
import tailwindcss from "@tailwindcss/vite"
import { readdirSync } from "node:fs"
import { defineConfig, runnerImport, type Plugin } from "vite"

// The brand kit and the design system ship TypeScript source: the server builds (and the check below) compile them
// instead of leaving them to Node.
const sources = ["@spunto/brand-kit", "@spunto/design-system"]

// The home (src/home.ts) through the kit's check (`checkEdition`: both languages, sourced figures, real modules,
// links that are paths or https): an error stops `vite build` — the CI's too (site.yml) —, `vite` (dev) prints it.
function homeCheck(): Plugin {
  let checked = false
  return {
    name: "home-check",
    async buildStart() {
      // the build runs this hook once per environment (rsc, ssr, client): check once
      if (checked) return
      checked = true
      const { module } = await runnerImport<typeof import("./scripts/check-home")>("./scripts/check-home.ts", {
        root: import.meta.dirname,
        configFile: false,
        ssr: { noExternal: sources },
      })
      for (const i of module.issues) {
        const message = `src/home.ts${i.section ? ` (section ${i.section})` : ""}: ${i.message}`
        if (i.level === "error" && this.meta.watchMode === false) this.error(`the home fails the brand kit's check: ${message}`)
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
      export: { paths: docsPaths },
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
