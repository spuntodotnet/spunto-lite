// `npm test`: the home's words in both languages, its figures sourced (check.ts). Node runs the TypeScript as is.
import assert from "node:assert/strict"
import { test } from "node:test"
import { checkHome } from "./check.ts"
import { HOME } from "./copy.ts"
import { FACTS } from "./facts.ts"

test("the home holds: both languages, sourced figures, real links", () => {
  assert.deepEqual(checkHome(), [])
})

test("a text missing in one language fails", () => {
  const home = structuredClone(HOME)
  home.hero.lede.fr = ""
  assert.deepEqual(checkHome(home).map((i) => i.path), ["home.hero.lede.fr"])
})

test("a fact without its source fails", () => {
  const facts = FACTS.map((f) => (f.id === "platforms" ? { ...f, source: " " } : f))
  assert.deepEqual(checkHome(HOME, facts).map((i) => i.path), ["facts.platforms.source"])
})

test("a figure written in the prose, not as a fact, fails", () => {
  const home = structuredClone(HOME)
  home.run.lede.en = "Then open http://localhost:8080. Ready in 3 seconds."
  assert.deepEqual(checkHome(home).map((i) => i.path), ["home.run.lede.en"])
})

test("a figure that is a fact passes; the comparison is covered by its own source", () => {
  const home = structuredClone(HOME)
  home.faq.items[2]!.a.en = "Any with Docker: amd64 and arm64."
  home.vs.rows[0]!.us.en = "On 2 architectures"
  assert.deepEqual(checkHome(home), [])
  home.vs.source = ""
  assert.ok(checkHome(home).some((i) => i.path === "home.vs.source"))
})

test("a section naming a fact that doesn't exist fails", () => {
  const home = structuredClone(HOME) as unknown as { end: { facts: string[] } }
  home.end.facts = ["license", "uptime"]
  assert.deepEqual(checkHome(home).map((i) => i.path), ["home.end.facts.1"])
})

test("a link that is neither a path nor https fails", () => {
  const home = structuredClone(HOME)
  home.hero.actions[1] = { ...home.hero.actions[1]!, href: "http://github.com/spuntodotnet/spunto-lite" }
  assert.deepEqual(checkHome(home).map((i) => i.path), ["home.hero.actions.1.href"])
})
