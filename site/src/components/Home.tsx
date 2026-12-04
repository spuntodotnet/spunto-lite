"use client"

import { HomeEditionView } from "@spunto/brand-kit/home"
import { HOME } from "../home"
import { pageHref } from "../lib/links"

// The home page: our edition (../home.ts), drawn by the brand kit's sections. Its 3D scenes react to the screen: a
// client component, which only takes the locale — a function can't cross from the server — so the links are rewritten
// here: an internal link takes `/fr` in French and the trailing `/` of the site's pages (`/docs/x` → `/fr/docs/x/`).
export function Home({ locale }: { locale: "en" | "fr" }) {
  const href = (h: string) => (h.startsWith("/") ? pageHref(locale === "fr" ? `/fr${h}` : h) : h)
  return <HomeEditionView edition={HOME} locale={locale} href={href} />
}
