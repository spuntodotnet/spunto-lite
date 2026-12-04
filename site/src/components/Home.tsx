import { HomeEditionView } from "@spunto/brand-kit/home"
import { HOME } from "../home"

// The home page: our edition (../home.ts), drawn by the brand kit's sections. Its 3D scenes react to the screen, so
// the page mounts it as an island (`client:visible`) and only passes the locale — a function can't cross into an
// island, so the links are rewritten here: an internal link takes `/fr` in French (`/` → `/fr`, `/docs/x` → `/fr/docs/x`).
export function Home({ locale }: { locale: "en" | "fr" }) {
  const href = (h: string) => (h.startsWith("/") && locale === "fr" ? `/fr${h === "/" ? "" : h}` : h)
  return <HomeEditionView edition={HOME} locale={locale} href={href} />
}
