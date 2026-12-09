// The Open Graph and Twitter tags of every public page: absolute addresses from the production origin (SITE_URL),
// never from the request's host. One image per language, 1200 × 630, made by scripts/og.mjs from
// src/components/OgCard.tsx (`/_og/<locale>/`) and committed in public/. Checked on the export by src/export.test.ts.

import type { Locale } from "./i18n"
import { SITE_URL } from "./site"

export const OG_IMAGE = {
  en: { path: "/og.png", alt: "Spunto Lite — A sandbox for every agent. On your machine." },
  fr: { path: "/og-fr.png", alt: "Spunto Lite — Une sandbox par agent. Sur votre machine." },
} satisfies Record<Locale, { path: string; alt: string }>

export const OG_SIZE = { width: 1200, height: 630 }

const OG_LOCALE: Record<Locale, string> = { en: "en_US", fr: "fr_FR" }

export type OgPage = {
  locale: Locale
  title: string
  description: string
  /** The page's own address (absolute); none for the not-found page. */
  url?: string
  /** Whether the page exists in the other language. */
  translated?: boolean
}

/** The tags, as [attribute, key, content] — written as JSX by the layout, as HTML by the pages outside it (`/api/`). */
type Tag = ["property" | "name", string, string]

export function ogTags({ locale, title, description, url, translated = true }: OgPage): Tag[] {
  const image = OG_IMAGE[locale]
  const src = new URL(image.path, SITE_URL).href
  const other: Locale = locale === "en" ? "fr" : "en"
  return [
    ["property", "og:type", "website"],
    ["property", "og:site_name", "Spunto Lite"],
    ["property", "og:title", title],
    ["property", "og:description", description],
    ...(url ? [["property", "og:url", url] as Tag] : []),
    ["property", "og:locale", OG_LOCALE[locale]],
    ...(translated ? [["property", "og:locale:alternate", OG_LOCALE[other]] as Tag] : []),
    ["property", "og:image", src],
    ["property", "og:image:type", "image/png"],
    ["property", "og:image:width", String(OG_SIZE.width)],
    ["property", "og:image:height", String(OG_SIZE.height)],
    ["property", "og:image:alt", image.alt],
    ["name", "twitter:card", "summary_large_image"],
    ["name", "twitter:title", title],
    ["name", "twitter:description", description],
    ["name", "twitter:image", src],
    ["name", "twitter:image:alt", image.alt],
  ]
}

const escape = (s: string) => s.replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;")

export function ogHtml(page: OgPage): string {
  return ogTags(page)
    .map(([attr, key, content]) => `<meta ${attr}="${key}" content="${escape(content)}">`)
    .join("")
}
