import rehypeShiki from "@shikijs/rehype"
import rehypeRaw from "rehype-raw"
import rehypeSlug from "rehype-slug"
import rehypeStringify from "rehype-stringify"
import remarkFrontmatter from "remark-frontmatter"
import remarkGfm from "remark-gfm"
import remarkParse from "remark-parse"
import remarkRehype from "remark-rehype"
import remarkSmartypants from "remark-smartypants"
import { unified } from "unified"
import { parse as parseYaml } from "yaml"
import { z } from "zod"
import { lhref, type Locale } from "./i18n"
import { pageHref } from "./links"

// The docs: one markdown file per page and per language, `content/docs/en/<slug>.md` and `content/docs/fr/<slug>.md`
// with the same slug, so the language switch lands on the same page. Rendered on the server (at build time for the
// export): the highlighter never reaches the browser.

export const GROUPS = ["start", "use", "agents", "operate"] as const

// A page whose frontmatter doesn't hold stops the build (it renders every page).
const Frontmatter = z.object({
  title: z.string(),
  description: z.string(),
  group: z.enum(GROUPS),
  order: z.number(),
})

export type Heading = { depth: number; slug: string; text: string }

export type Doc = {
  /** `en/projects` */
  id: string
  locale: Locale
  /** `projects`; the index page is `introduction`, served at /docs/ */
  slug: string
  data: z.infer<typeof Frontmatter>
}

const sources = import.meta.glob<string>("../content/docs/*/*.md", { query: "?raw", import: "default", eager: true })

// The changelog is written next to the docs (`content/docs/<locale>/changelog.md`, where the weekly entries have always
// gone) but is a page of its own, `/changelog/` (pages/ChangelogPage.tsx): not in the docs' sidebar nor at /docs/.
export const CHANGELOG = "changelog"

const parsed: Doc[] = Object.entries(sources).map(([file, source]) => {
  const id = file.slice("../content/docs/".length, -".md".length)
  const [locale, slug] = id.split("/") as [Locale, string]
  const yaml = /^---\n([\s\S]*?)\n---/.exec(source)?.[1] ?? ""
  const data = Frontmatter.safeParse(parseYaml(yaml))
  if (!data.success) throw new Error(`src/content/docs/${id}.md: ${z.prettifyError(data.error)}`)
  return { id, locale, slug, data: data.data }
})
const all = parsed.filter((d) => d.slug !== CHANGELOG)

/** The changelog of a language: its frontmatter and its markdown. */
export function changelogOf(locale: Locale): { data: Doc["data"]; source: string } {
  const doc = parsed.find((d) => d.locale === locale && d.slug === CHANGELOG)!
  return { data: doc.data, source: sources[`../content/docs/${doc.id}.md`]! }
}

/** A language's pages, in reading order: by group, then by `order`. */
export function docsFor(locale: Locale): Doc[] {
  return all
    .filter((d) => d.locale === locale)
    .sort((a, b) => GROUPS.indexOf(a.data.group) - GROUPS.indexOf(b.data.group) || a.data.order - b.data.order)
}

export function docOf(locale: Locale, slug: string): Doc | undefined {
  return all.find((d) => d.locale === locale && d.slug === slug)
}

/** The page's address: `/docs/<slug>/`, `/docs/` for the introduction, under `/fr` in French. */
export function hrefOf(locale: Locale, slug: string): string {
  return lhref(locale, slug === "introduction" ? "/docs/" : `/docs/${slug}/`)
}

// GitHub-flavored markdown and smart punctuation, raw HTML kept, heading ids, code highlighted with a light and a
// dark theme (the dark one in --shiki-dark* variables, switched to under `.dark` by global.css): what Astro did.
const processor = unified()
  .use(remarkParse)
  .use(remarkFrontmatter)
  .use(remarkGfm)
  .use(remarkSmartypants)
  .use(remarkRehype, { allowDangerousHtml: true })
  .use(rehypeRaw)
  .use(rehypeSlug)
  .use(() => (tree: any) => {
    // the site's own links take their trailing `/`
    const visit = (node: any) => {
      if (node.tagName === "a" && typeof node.properties?.href === "string") node.properties.href = pageHref(node.properties.href)
      node.children?.forEach(visit)
    }
    visit(tree)
  })
  .use(rehypeShiki, { themes: { light: "github-light", dark: "github-dark" } })
  .use(rehypeStringify)

const rendered = new Map<string, Promise<{ html: string; headings: Heading[] }>>()

/** A piece of markdown's HTML, with the docs' processing (links, highlighting). */
export async function renderMarkdown(source: string): Promise<string> {
  return (await render(source)).html
}

/** A page's HTML and its headings (for "On this page"). */
export function renderDoc(doc: Doc) {
  let page = rendered.get(doc.id)
  if (!page) {
    page = render(sources[`../content/docs/${doc.id}.md`]!)
    rendered.set(doc.id, page)
  }
  return page
}

async function render(source: string) {
  const headings: Heading[] = []
  const text = (node: any): string => (node.type === "text" ? node.value : (node.children ?? []).map(text).join(""))
  const html = String(
    await processor()
      .use(() => (tree: any) => {
        for (const node of tree.children)
          if (node.tagName === "h2" || node.tagName === "h3")
            headings.push({ depth: Number(node.tagName[1]), slug: node.properties.id, text: text(node) })
      })
      .process(source),
  )
  return { html, headings }
}
