import { SpuntoLogo } from "@spunto/design-system/brand"
import { Backdrop, Chip, Emphasis } from "@spunto/design-system/marketing"
import { HOME } from "../home/copy"
import { fact } from "../home/facts"
import type { Locale } from "../lib/i18n"

// The Open Graph image (1200 × 630), drawn with the design system: the logo, the name and the promise — the home's
// own title — on the product's field surface. Rendered at `/_og/<locale>/` (not exported: a route with a parameter)
// and captured by scripts/og.mjs into public/og.png and public/og-fr.png.
export function OgCard({ locale }: { locale: Locale }) {
  const chips = HOME.end.facts.map((id) => fact(id).value[locale])
  return (
    <div
      data-surface="field"
      className="relative isolate flex h-[630px] w-[1200px] flex-col overflow-hidden bg-surface px-[72px] py-[64px] text-surface-foreground"
    >
      <Backdrop kind="dots-glow" origin="bottom-right" />
      <div className="relative flex items-center gap-4">
        <SpuntoLogo tone="product" size={56} title="Spunto" />
        <span className="font-display text-[34px] font-bold tracking-tight">
          Spunto <span className="text-surface-accent">Lite</span>
        </span>
      </div>
      <h1 className="relative mt-auto max-w-[17ch] font-display text-[84px] leading-[0.98] tracking-[-0.025em]">
        <Emphasis text={HOME.hero.title[locale]} />
      </h1>
      <div className="relative mt-10 flex items-center justify-between">
        <div className="flex gap-2.5 [&>span]:px-3.5 [&>span]:py-1.5 [&>span]:text-[13px]">
          {chips.map((c) => (
            <Chip key={c} accent>
              {c}
            </Chip>
          ))}
        </div>
        <span className="font-mono text-[18px] text-surface-muted">lite.spunto.net{locale === "fr" ? "/fr" : ""}</span>
      </div>
    </div>
  )
}
