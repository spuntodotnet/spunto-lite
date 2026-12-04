import { defineConfig } from "astro/config"
import react from "@astrojs/react"
import sitemap from "@astrojs/sitemap"
import tailwindcss from "@tailwindcss/vite"
import { runnerImport } from "vite"

// The brand kit and the design system ship TypeScript source: the check below compiles them too.
const sources = ["@spunto/brand-kit", "@spunto/design-system"]

// The home (src/home.ts) through the kit's check (`checkEdition`: both languages, sourced figures, real modules,
// links that are paths or https): an error stops `astro build` — the CI's too (site.yml) —, `astro dev` shows it.
const homeCheck = {
  name: "home-check",
  hooks: {
    "astro:config:setup": async ({ command, logger }) => {
      const { module } = await runnerImport("./scripts/check-home.ts", {
        root: import.meta.dirname,
        configFile: false,
        ssr: { noExternal: sources },
      })
      const errors = []
      for (const i of module.issues) {
        const message = `src/home.ts${i.section ? ` (section ${i.section})` : ""}: ${i.message}`
        if (i.level === "error") errors.push(message)
        logger[i.level === "error" ? "error" : "warn"](message)
      }
      if (errors.length && command === "build") throw new Error(`the home fails the brand kit's check:\n${errors.join("\n")}`)
    },
  },
}

// lite.spunto.net — fully static (`dist/`), published by .github/workflows/site.yml.
// English without a prefix, French under /fr, like spunto.net.
export default defineConfig({
  site: "https://lite.spunto.net",
  trailingSlash: "ignore",
  devToolbar: { enabled: false },
  integrations: [
    homeCheck,
    react(),
    sitemap({
      i18n: { defaultLocale: "en", locales: { en: "en", fr: "fr" } },
    }),
  ],
  markdown: {
    shikiConfig: { themes: { light: "github-light", dark: "github-dark" } },
  },
  vite: {
    plugins: [tailwindcss()],
    // @spunto/brand-kit ships TypeScript source (like the design system): Vite compiles it for the build.
    ssr: { noExternal: ["@spunto/brand-kit"] },
    server: { allowedHosts: true },
  },
})
