// The facts the home states as figures — written whole, each with where it comes from. The page draws a fact's
// `value` only through here (`fact()`), so a figure on the home always has a source; check.ts fails the build and
// `npm test` on a fact without one. Change the source with the value.

import type { L } from "./copy.ts"

export type Fact = {
  id: string
  /** What the page prints. */
  value: L
  /** What it counts, for whoever reads the list (and the alt text of a figure). */
  label: L
  /** Where it comes from: a file of this repository, a page, a measure — enough to check it again. */
  source: string
}

export const FACTS = [
  {
    id: "license",
    value: { en: "MIT", fr: "MIT" },
    label: { en: "Licence", fr: "Licence" },
    source: "LICENSE (MIT License), at the root of spuntodotnet/spunto-lite",
  },
  {
    id: "platforms",
    value: { en: "amd64 and arm64", fr: "amd64 et arm64" },
    label: { en: "Architectures of the published image", fr: "Architectures de l’image publiée" },
    source: ".github/workflows/docker.yml: `platforms: linux/amd64,linux/arm64` for ghcr.io/spuntodotnet/spunto-lite",
  },
  {
    id: "telemetry",
    value: { en: "no telemetry", fr: "aucune télémétrie" },
    label: { en: "What Lite sends home", fr: "Ce que Lite envoie chez nous" },
    source:
      "README § Telemetry (opt-in): nothing is sent unless TELEMETRY_OTLP_ENDPOINT points at a collector of your own; docs/security § Telemetry",
  },
] as const satisfies readonly Fact[]

export type FactId = (typeof FACTS)[number]["id"]

export function fact(id: FactId): Fact {
  return FACTS.find((f) => f.id === id)!
}
