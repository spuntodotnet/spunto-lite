// What the kit finds wrong with our home (src/home.ts) — read by vite.config.ts at build time.
import { checkEdition } from "@spunto/brand-kit/home"
import { HOME } from "../src/home"

export const issues = checkEdition(HOME)
