// `npm test`, after `npm run build`: the SEO of the export (dist/static), as a crawler without JavaScript reads it.
// For every public page (not the noindex redirects): one <h1> and headings that don't skip a level, the right
// <html lang>, a title and a description of its own, a canonical and hreflang alternates on the production origin that
// are files of the build, a language switch that keeps the page, JSON-LD that says what the page prints, images with
// alt and size. Then the sitemap, robots.txt and a real 404. (Open Graph: export.test.ts.)
import assert from "node:assert/strict"
import { spawn } from "node:child_process"
import { existsSync, readdirSync, readFileSync } from "node:fs"
import { createServer } from "node:net"
import { join, relative } from "node:path"
import { after, before, test } from "node:test"
import { SITE_URL } from "./lib/site.ts"

const root = join(import.meta.dirname, "../dist/static")
const built = existsSync(root)

function files(dir = root): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? files(join(dir, e.name)) : e.name.endsWith(".html") ? [join(dir, e.name)] : [],
  )
}

const decode = (s: string) =>
  s
    .replaceAll("&quot;", '"')
    .replaceAll("&#x27;", "'")
    .replaceAll("&#39;", "'")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&nbsp;", " ")
    .replaceAll("&amp;", "&")

/** What a reader sees: the body's text, without scripts and styles, whitespace folded. */
const visibleText = (html: string) =>
  decode(
    (/<body[^>]*>([\s\S]*)<\/body>/.exec(html)?.[1] ?? "")
      .replace(/<script[\s\S]*?<\/script>/g, " ")
      .replace(/<style[\s\S]*?<\/style>/g, " ")
      // inline tags join the words around them (`its <em>own box</em>.`), the others separate them
      .replace(/<\/?(?:em|strong|b|i|span|a|code|sup|sub|abbr|mark)\b[^>]*>/g, "")
      .replace(/<[^>]+>/g, " "),
  )
    .replace(/\s+/g, " ")
    .trim()

const attr = (tag: string, name: string) => {
  const v = new RegExp(`\\b${name}="([^"]*)"`).exec(tag)?.[1]
  return v === undefined ? undefined : decode(v)
}

/** A page's address on the site, from its file: `docs/x/index.html` → `/docs/x/`. */
const pathOf = (file: string) => `/${relative(root, file)}`.replace(/index\.html$/, "")
/** The file an address of the site is, in the export. */
const fileOf = (path: string) => join(root, path.endsWith("/") ? `${path}index.html` : path)

type Page = { file: string; path: string; html: string; head: string }
const all: Page[] = built
  ? files().map((file) => {
      const html = readFileSync(file, "utf8")
      return { file, path: pathOf(file), html, head: /<head>([\s\S]*?)<\/head>/.exec(html)?.[1] ?? "" }
    })
  : []
const isPublic = (p: Page) => !p.head.includes('<meta name="robots" content="noindex"')
const pages = all.filter((p) => isPublic(p) && p.path !== "/404.html")
const fr = (path: string) => path.startsWith("/fr/")
const counterpart = (path: string) => (fr(path) ? path.replace(/^\/fr/, "") : `/fr${path}`)
// The API reference (Scalar) exists only in English.
const ENGLISH_ONLY = new Set(["/api/"])

test("the site is built (npm run build) before this test", () => {
  assert.ok(built, "no dist/static: run `npm run build` first")
  assert.ok(pages.length >= 37, `only ${pages.length} public pages exported`)
})

for (const page of pages) {
  const { path, html, head } = page
  test(`SEO of ${path}`, () => {
    // 1. server rendered, one <h1>, headings in order
    const headings = [...html.matchAll(/<h([1-6])\b/g)].map((m) => Number(m[1]))
    assert.equal(headings.filter((h) => h === 1).length, 1, `${path}: ${headings.filter((h) => h === 1).length} <h1>`)
    assert.equal(headings[0], 1, `${path}: the first heading is an <h${headings[0]}>`)
    headings.forEach((h, i) => i > 0 && assert.ok(h <= headings[i - 1]! + 1, `${path}: an <h${h}> right after an <h${headings[i - 1]}>`))
    assert.ok(visibleText(html).length > 200, `${path}: almost no text without JavaScript`)

    // 2. its language
    const lang = fr(path) ? "fr" : "en"
    assert.equal(/<html lang="([^"]+)"/.exec(html)?.[1], lang, `${path}: <html lang>`)

    // 3. its head
    const title = decode(/<title>([^<]*)<\/title>/.exec(head)?.[1] ?? "")
    assert.ok(title.trim(), `${path}: no <title>`)
    const description = attr(/<meta name="description"[^>]*>/.exec(head)?.[0] ?? "", "content")
    assert.ok(description?.trim(), `${path}: no description`)
    const canonical = attr(/<link rel="canonical"[^>]*>/.exec(head)?.[0] ?? "", "href")
    assert.equal(canonical, `${SITE_URL}${path}`, `${path}: canonical`)
    const alternates = new Map(
      [...head.matchAll(/<link rel="alternate" (?:hrefLang|hreflang)="([^"]+)" href="([^"]+)"/gi)].map((m) => [m[1]!, m[2]!]),
    )
    const expected: Record<string, string> = ENGLISH_ONLY.has(path)
      ? { en: path, "x-default": path }
      : { en: fr(path) ? counterpart(path) : path, fr: fr(path) ? path : counterpart(path), "x-default": fr(path) ? counterpart(path) : path }
    assert.deepEqual(Object.fromEntries(alternates), Object.fromEntries(Object.entries(expected).map(([l, p]) => [l, `${SITE_URL}${p}`])), `${path}: hreflang`)
    for (const href of alternates.values()) assert.ok(existsSync(fileOf(new URL(href).pathname)), `${path}: hreflang ${href} is not a page of the build`)

    // 4. no absolute address from the request's host
    for (const m of head.matchAll(/\b(?:href|content|src)="(https?:\/\/[^"]+)"/g))
      assert.ok(m[1]!.startsWith(SITE_URL) || !/^https?:\/\/(localhost|127\.)/.test(m[1]!), `${path}: ${m[1]} in the head`)

    // the language switch keeps the page
    if (!ENGLISH_ONLY.has(path)) {
      const other = fr(path) ? "en" : "fr"
      const switches = [...html.matchAll(/<a [^>]*>/g)].map((m) => m[0]).filter((a) => attr(a, "hrefLang") === other || attr(a, "hreflang") === other)
      assert.ok(switches.some((a) => attr(a, "href") === counterpart(path)), `${path}: no language switch to ${counterpart(path)}`)
    }

    // 7. JSON-LD: valid, the organisation everywhere; on the home, the product and its FAQ, as printed
    const blocks = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]!))
    assert.ok(blocks.length > 0, `${path}: no JSON-LD`)
    const graph = blocks.flatMap((b) => b["@graph"] ?? [b]) as Record<string, unknown>[]
    const types = graph.map((n) => n["@type"])
    assert.ok(types.includes("Organization"), `${path}: no Organization`)
    const text = visibleText(html)
    if (path === "/" || path === "/fr/") {
      const app = graph.find((n) => n["@type"] === "SoftwareApplication")
      assert.ok(app, `${path}: no SoftwareApplication`)
      assert.equal(app.name, "Spunto Lite")
      assert.ok(text.includes(app.description as string), `${path}: the SoftwareApplication's description isn't on the page`)
      const faq = graph.find((n) => n["@type"] === "FAQPage") as { mainEntity: { name: string; acceptedAnswer: { text: string } }[] } | undefined
      assert.ok(faq && faq.mainEntity.length >= 3, `${path}: no FAQPage`)
      for (const q of faq.mainEntity) {
        assert.ok(text.includes(q.name), `${path}: FAQ question not on the page: ${q.name}`)
        assert.ok(text.includes(q.acceptedAnswer.text), `${path}: FAQ answer not on the page: ${q.acceptedAnswer.text}`)
      }
    } else assert.ok(!types.includes("FAQPage"), `${path}: a FAQPage without a FAQ`)

    // 8. images: alt and size; internal links are <a href>
    for (const [img] of html.matchAll(/<img\b[^>]*>/g)) {
      assert.ok(attr(img, "alt") !== undefined, `${path}: an <img> without alt: ${img}`)
      assert.ok(attr(img, "width") && attr(img, "height"), `${path}: an <img> without width/height: ${img}`)
    }
  })
}

test("titles and descriptions are the page's own", () => {
  for (const key of ["title", "description"] as const) {
    const seen = new Map<string, string>()
    for (const { path, head } of pages) {
      const v =
        key === "title" ? decode(/<title>([^<]*)<\/title>/.exec(head)?.[1] ?? "") : attr(/<meta name="description"[^>]*>/.exec(head)?.[0] ?? "", "content")!
      assert.ok(!seen.has(v), `${path} and ${seen.get(v)} share their ${key}: ${v}`)
      seen.set(v, path)
    }
  }
})

test("the server-rendered home says it all without JavaScript", () => {
  for (const [path, words] of [
    ["/", ["A sandbox for every agent.", "Each agent in its own box.", "docker run -d --name spunto-lite", "Is there a login screen?", "Spunto Cloud"]],
    ["/fr/", ["Une sandbox par agent.", "Chaque agent dans sa boîte.", "docker run -d --name spunto-lite", "Y a-t-il un écran de connexion ?", "Spunto Cloud"]],
  ] as const) {
    const text = visibleText(all.find((p) => p.path === path)!.html)
    for (const w of words) assert.ok(text.includes(w), `${path}: “${w}” is not in the HTML`)
  }
})

test("the command's copy button speaks the page's language", () => {
  for (const [path, label, word] of [
    ["/", "Copy the command", "copy"],
    ["/fr/", "Copier la commande", "copier"],
  ] as const) {
    const html = all.find((p) => p.path === path)!.html
    const button = new RegExp(`<button[^>]*aria-label="${label}"[^>]*>([\\s\\S]*?)</button>`).exec(html)
    assert.ok(button, `${path}: no “${label}” button`)
    assert.equal(visibleText(`<body>${button[1]}</body>`), word, `${path}: the copy button doesn't say “${word}”`)
  }
})

test("/sitemap.xml lists every public page with its alternates; robots.txt names it", () => {
  const sitemap = readFileSync(join(root, "sitemap.xml"), "utf8")
  const urls = [...sitemap.matchAll(/<url><loc>([^<]+)<\/loc>([\s\S]*?)<\/url>/g)]
  const listed = new Map(urls.map((m) => [m[1]!, m[2]!]))
  for (const { path } of pages) {
    const alts = listed.get(`${SITE_URL}${path}`)
    assert.ok(alts !== undefined, `${path} is not in the sitemap`)
    for (const lang of ENGLISH_ONLY.has(path) ? ["en", "x-default"] : ["en", "fr", "x-default"])
      assert.match(alts, new RegExp(`hreflang="${lang}"`), `${path}: no ${lang} alternate in the sitemap`)
  }
  for (const loc of listed.keys()) assert.ok(existsSync(fileOf(new URL(loc).pathname)), `the sitemap lists ${loc}, not a page of the build`)
  assert.equal(listed.size, pages.length, "the sitemap lists pages that aren't public")
  assert.match(readFileSync(join(root, "robots.txt"), "utf8"), new RegExp(`^Sitemap: ${SITE_URL}/sitemap\\.xml$`, "m"))
})

// 6. a real 404: the export's 404.html, as GitHub Pages serves it (scripts/serve.mjs does the same)
let server: ReturnType<typeof spawn> | undefined
let base = ""
before(async () => {
  if (!built) return
  const port = await new Promise<number>((resolve) => {
    const s = createServer().listen(0, () => {
      const { port } = s.address() as { port: number }
      s.close(() => resolve(port))
    })
  })
  base = `http://localhost:${port}`
  server = spawn(process.execPath, [join(import.meta.dirname, "../scripts/serve.mjs"), String(port)], { stdio: "ignore" })
  for (let i = 0; i < 50 && !(await fetch(base).then((r) => r.ok, () => false)); i++) await new Promise((r) => setTimeout(r, 100))
})
after(() => server?.kill())

test("an unknown address answers 404, with the site's not-found page", async () => {
  for (const path of ["/nope/", "/fr/docs/nope/", "/docs/installation/nope"]) {
    const res = await fetch(base + path)
    assert.equal(res.status, 404, `${path}: ${res.status}`)
    const html = await res.text()
    assert.match(html, /<h1[^>]*>Page not found<\/h1>/, `${path}: not the not-found page`)
    assert.match(html, /data-surface="paper"/, `${path}: the not-found page isn't drawn with the design system`)
  }
})
