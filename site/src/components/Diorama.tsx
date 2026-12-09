"use client"

import { Module3DView } from "@spunto/brand-kit/three"

// The hero's 3D scene: a laptop and the workspaces it runs, as toy boxes around it. Harvested from this site's first
// hero, it lives in the brand kit (`@spunto/brand-kit/three`, module `diorama`), which keeps the scenes that carry the
// brand; the design system's own (`@spunto/design-system/three`) are abstract. A client island: three.js loads once
// the frame nears the screen, the server and a browser without WebGL draw its SVG still.
export function Diorama({ locale }: { locale: "en" | "fr" }) {
  return <Module3DView module="diorama" product="lite" theme="night" locale={locale} />
}
