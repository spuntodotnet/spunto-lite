// What must hold for the home's words (copy.ts) and figures (facts.ts) — the brand kit's `checkEdition` for a home
// that is no longer an edition. Run by `npm test` (home.test.ts) and by `vite build` (vite.config.ts), where an
// error stops the build; `vite` (dev) prints it.
//
//   - every text exists in both languages, not empty;
//   - every fact has a value in both languages, a label and a source, and a unique id;
//   - a figure in the prose (a digit in a text) is a fact's value, or sits in a block with its own source (the
//     comparison): a number the page prints always says where it comes from;
//   - a link is a path of the site or an https address.

import { HOME, type L } from "./copy.ts"
import { FACTS, type Fact } from "./facts.ts"

export type Issue = { path: string; message: string }

const isL = (v: unknown): v is L =>
  typeof v === "object" && v !== null && !Array.isArray(v) && Object.keys(v).sort().join() === "en,fr"

/** Every `{ en, fr }` of a tree, with where it is. */
function texts(node: unknown, path: string, out: { path: string; text: L }[] = []) {
  if (isL(node)) out.push({ path, text: node })
  else if (Array.isArray(node)) node.forEach((v, i) => texts(v, `${path}.${i}`, out))
  else if (typeof node === "object" && node !== null) for (const [k, v] of Object.entries(node)) texts(v, `${path}.${k}`, out)
  return out
}

/** Every `href` of a tree. */
function hrefs(node: unknown, path: string, out: { path: string; href: unknown }[] = []) {
  if (Array.isArray(node)) node.forEach((v, i) => hrefs(v, `${path}.${i}`, out))
  else if (typeof node === "object" && node !== null)
    for (const [k, v] of Object.entries(node)) {
      if (k === "href") out.push({ path: `${path}.href`, href: v })
      else hrefs(v, `${path}.${k}`, out)
    }
  return out
}

// Blocks that print their own source under them: a figure there is covered by it.
const SOURCED = ["home.vs"]

export function checkHome(home: unknown = HOME, facts: readonly Fact[] = FACTS): Issue[] {
  const issues: Issue[] = []

  for (const { path, text } of texts(home, "home"))
    for (const locale of ["en", "fr"] as const)
      if (typeof text[locale] !== "string" || !text[locale].trim()) issues.push({ path: `${path}.${locale}`, message: `missing in ${locale}` })

  const ids = new Set<string>()
  for (const [i, f] of facts.entries()) {
    const path = `facts.${f.id || i}`
    if (!f.id) issues.push({ path, message: "a fact needs an id" })
    else if (ids.has(f.id)) issues.push({ path, message: `two facts are called ${f.id}` })
    ids.add(f.id)
    if (!f.source?.trim()) issues.push({ path: `${path}.source`, message: "a figure without a source" })
    for (const { path: p, text } of texts({ value: f.value, label: f.label }, path))
      for (const locale of ["en", "fr"] as const)
        if (!text[locale]?.trim()) issues.push({ path: `${p}.${locale}`, message: `missing in ${locale}` })
  }

  // The facts a section names exist.
  for (const { path, id } of factRefs(home, "home"))
    if (!ids.has(id)) issues.push({ path, message: `no fact called ${id} in facts.ts` })

  for (const { path, text } of texts(home, "home")) {
    const block = SOURCED.find((s) => path.startsWith(`${s}.`))
    if (block) {
      const source = (home as Record<string, { source?: string }>)[block.slice("home.".length)]?.source
      if (!source?.trim()) issues.push({ path: `${block}.source`, message: "a block with figures needs its source" })
      continue
    }
    for (const locale of ["en", "fr"] as const) {
      let rest = text[locale] ?? ""
      for (const f of facts) rest = rest.split(f.value[locale]).join("")
      // `http://localhost`, `/workspace`… carry no digit; a version, a price, a count, an architecture do.
      if (/\d/.test(rest)) issues.push({ path: `${path}.${locale}`, message: `a figure without a source: “${text[locale]}” — write it as a fact (facts.ts)` })
    }
  }

  for (const { path, href } of hrefs(home, "home"))
    if (typeof href !== "string" || !(/^\/(?!\/)/.test(href) || href.startsWith("https://")))
      issues.push({ path, message: `a link is a path of the site or an https address, not ${JSON.stringify(href)}` })

  return issues
}

function factRefs(node: unknown, path: string, out: { path: string; id: string }[] = []) {
  if (Array.isArray(node)) node.forEach((v, i) => factRefs(v, `${path}.${i}`, out))
  else if (typeof node === "object" && node !== null)
    for (const [k, v] of Object.entries(node)) {
      if (k === "facts" && Array.isArray(v)) v.forEach((id, i) => out.push({ path: `${path}.facts.${i}`, id: String(id) }))
      else factRefs(v, `${path}.${k}`, out)
    }
  return out
}
