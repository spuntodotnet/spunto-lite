// `npm test`, after `npm run build`: the Open Graph of the export (dist/static), as a crawler reads it. Every public
// page names an og:image that is an absolute https address on the production origin and a file of the build, with
// its size and alt text, and carries the rest of the tags (lib/og.ts). The redirect pages (noindex) are not public.
import assert from "node:assert/strict"
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs"
import { join, relative } from "node:path"
import { test } from "node:test"
import { SITE_URL } from "./lib/site.ts"

const root = join(import.meta.dirname, "../dist/static")

function pages(dir = root): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? pages(join(dir, e.name)) : e.name.endsWith(".html") ? [join(dir, e.name)] : [],
  )
}

/** The `<meta>` of a page, by property or name (several values for one key: og:locale:alternate). */
function metas(html: string) {
  const out = new Map<string, string[]>()
  for (const [tag] of html.matchAll(/<meta\s[^>]*>/g)) {
    const key = /\b(?:property|name)="([^"]+)"/.exec(tag)?.[1]
    const content = /\bcontent="([^"]*)"/.exec(tag)?.[1]
    if (key && content !== undefined) out.set(key, [...(out.get(key) ?? []), content.replaceAll("&amp;", "&")])
  }
  return out
}

const REQUIRED = [
  "og:type",
  "og:site_name",
  "og:title",
  "og:description",
  "og:locale",
  "og:image",
  "og:image:width",
  "og:image:height",
  "og:image:alt",
  "twitter:card",
  "twitter:image",
]

/** Width and height of a PNG, from its IHDR. */
function pngSize(file: string) {
  const b = readFileSync(file)
  assert.equal(b.toString("ascii", 1, 4), "PNG", `${file} is not a PNG`)
  return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) }
}

const built = existsSync(root)
const all = built ? pages() : []
const isPublic = (html: string) => !/<meta name="robots" content="noindex"/.test(html)

test("the site is built (npm run build) before this test", () => {
  assert.ok(built, "no dist/static: run `npm run build` first")
  assert.ok(all.length >= 40, `only ${all.length} pages exported`)
})

for (const file of all) {
  const html = readFileSync(file, "utf8")
  if (!isPublic(html)) continue
  const path = `/${relative(root, file)}`
  test(`Open Graph of ${path}`, () => {
    const m = metas(html)
    for (const key of REQUIRED) assert.ok(m.get(key)?.[0]?.trim(), `${path}: no ${key}`)
    const image = m.get("og:image")![0]!
    assert.ok(image.startsWith(`${SITE_URL}/`) && image.startsWith("https://"), `${path}: og:image ${image} is not on ${SITE_URL}`)
    assert.equal(m.get("twitter:image")![0], image, `${path}: twitter:image differs from og:image`)
    assert.equal(m.get("twitter:card")![0], "summary_large_image")
    const target = join(root, new URL(image).pathname)
    assert.ok(existsSync(target), `${path}: og:image ${image} is not a file of the build`)
    const size = pngSize(target)
    assert.deepEqual(size, { width: 1200, height: 630 }, `${path}: ${image} is ${size.width} × ${size.height}`)
    assert.equal(m.get("og:image:width")![0], "1200")
    assert.equal(m.get("og:image:height")![0], "630")
    assert.ok(statSync(target).size < 300 * 1024, `${image} weighs more than 300 kB`)
    // og:locale says the page's language; its image is the one of that language
    const fr = path.startsWith("/fr/")
    assert.equal(m.get("og:locale")![0], fr ? "fr_FR" : "en_US", `${path}: og:locale`)
    assert.equal(new URL(image).pathname, fr ? "/og-fr.png" : "/og.png", `${path}: the image of its language`)
    // every absolute address of the head is the production origin's, never the request's host
    for (const [key, values] of m)
      for (const v of values) assert.ok(!/^https?:\/\/(localhost|127\.0\.0\.1)/.test(v), `${path}: ${key} = ${v}`)
    if (path !== "/404.html") {
      const url = m.get("og:url")?.[0]
      assert.ok(url?.startsWith(`${SITE_URL}/`), `${path}: og:url ${url}`)
      const page = path.replace(/index\.html$/, "")
      assert.equal(new URL(url!).pathname, page, `${path}: og:url names another page`)
      // the docs and the changelog exist in both languages, the API reference only in English
      if (page !== "/api/") assert.equal(m.get("og:locale:alternate")?.[0], fr ? "en_US" : "fr_FR", `${path}: og:locale:alternate`)
    }
  })
}
