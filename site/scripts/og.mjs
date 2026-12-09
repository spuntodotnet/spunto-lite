// The Open Graph images: src/components/OgCard.tsx rendered by the dev server at `/_og/<locale>/`, at its exact size
// (1200 × 630), captured by a headless Chrome into public/og.png (English) and public/og-fr.png (French).
//
//   npx playwright install chromium   # once, on a new machine
//   npm run og                        # starts `vite` on a free port, captures, stops it
//   OG_BASE=http://localhost:4321 npm run og   # or against a dev server already running
//
// Run it again when the home's title (src/home/copy.ts), the facts or the card change, and commit the two PNGs:
// src/export.test.ts checks every page names one, and that each is 1200 × 630 and under 300 kB.
import { spawn } from "node:child_process"
import { statSync } from "node:fs"
import { createServer } from "node:net"
import { join } from "node:path"
import { chromium } from "playwright"

const root = join(import.meta.dirname, "..")
const IMAGES = { en: "public/og.png", fr: "public/og-fr.png" }

const freePort = () =>
  new Promise((resolve) => {
    const s = createServer().listen(0, () => {
      const { port } = s.address()
      s.close(() => resolve(port))
    })
  })

let base = process.env.OG_BASE
let dev
if (!base) {
  const port = await freePort()
  base = `http://localhost:${port}`
  // vite itself, not through npx: killing it then stops the server, not only its wrapper
  dev = spawn(process.execPath, [join(root, "node_modules/vite/bin/vite.js"), "--port", String(port), "--strictPort"], { cwd: root, stdio: "ignore" })
  for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => (dev.kill(), process.exit(1)))
  for (let i = 0; ; i++) {
    if (await fetch(`${base}/_og/en/`).then((r) => r.ok, () => false)) break
    if (i > 120) throw new Error(`the dev server didn't answer on ${base}`)
    await new Promise((r) => setTimeout(r, 500))
  }
}

const browser = await chromium.launch()
try {
  // reduced motion: the glow and the dots hold still, so the same card gives the same image
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1, reducedMotion: "reduce" })
  for (const [locale, file] of Object.entries(IMAGES)) {
    await page.goto(`${base}/_og/${locale}/`, { waitUntil: "networkidle" })
    await page.evaluate(() => document.fonts.ready)
    await page.screenshot({ path: join(root, file), clip: { x: 0, y: 0, width: 1200, height: 630 } })
    console.log(`${file}: ${Math.round(statSync(join(root, file)).size / 1024)} kB`)
  }
} finally {
  await browser.close()
  dev?.kill()
}
