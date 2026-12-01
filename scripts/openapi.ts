/**
 * Builds `openapi.json` — Lite's API, as OpenAPI 3.1 — from the `openapi.ts` beside each
 * `app/api/**​/route.ts` (lib/openapi.ts). Request bodies come from the zod schemas the routes
 * validate with, response bodies from the TypeScript types they answer (typescript-json-schema, which
 * reads them through the type checker: drizzle's inferred rows included).
 *
 *   npm run openapi          write openapi.json
 *   npm run openapi:check    fail if a handler is undescribed, a description has no handler, or
 *                            openapi.json is not what this script writes (CI, e2e-api.yml)
 *
 * Imports only the `openapi.ts` files — never a route, so nothing opens the database or Docker.
 */
import { readFileSync, readdirSync, existsSync, writeFileSync } from "node:fs"
import { join, relative, resolve } from "node:path"
import { pathToFileURL } from "node:url"
import { z, type ZodType } from "zod"
import * as TJS from "typescript-json-schema"
import type { OpenApiBody, OpenApiOperation, OpenApiRoute } from "../lib/openapi"

const ROOT = resolve(import.meta.dirname, "..")
const API_DIR = join(ROOT, "app/api")
const OUT = join(ROOT, "openapi.json")
const METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE"] as const
const TYPES_FILE = "lib/types.ts"
/** Routes under app/api that aren't operations of the API: the reference page of the spec itself. */
const EXCLUDED = new Set(["/api/docs"])
/** The reference's sections, in the order the product reads: what you make, then what runs it, then the rest. */
const TAGS: { name: string; description: string }[] = [
  { name: "Projects", description: "Devcontainer-style specs: image, features, repositories, lifecycle commands, secrets. Workers and tasks are spawned from them." },
  { name: "Workers", description: "The containers spawned from a project: lifecycle, ports, terminal sessions, logs and metrics." },
  { name: "Tasks", description: "Work delegated to an agent in a worker: its conversation, its diff, and the actions that move it along." },
  { name: "Services", description: "Shared, long-lived dependencies (Postgres, Elasticsearch…) every worker reaches by name." },
  { name: "Secrets", description: "Global secrets, encrypted at rest. Values are write-only: no operation returns them." },
  { name: "Settings", description: "Git identity, SSH key, dotfiles, registry access, appearance." },
  { name: "Integrations", description: "Forge accounts (GitHub, GitLab) connected with a token, and the agent apps a task can run." },
  { name: "MCP servers", description: "MCP servers declared once, whose credentials Lite holds and relays for task sessions." },
  { name: "Images", description: "Project images built on this machine." },
  { name: "Extensions", description: "The VS Code extension gallery (Open VSX, or the configured one)." },
  { name: "Templates", description: "Ready-made projects to start from." },
  { name: "Search", description: "The ⌘K palette's index." },
  { name: "Statistics", description: "How long workers take to be usable." },
  { name: "Usage", description: "What agents consumed: cost, tokens, tools." },
  { name: "Resources", description: "What Lite's containers and volumes take on the machine." },
  { name: "Lite", description: "This install: health, version, Connect to Spunto." },
  { name: "Internal", description: "Called by Lite's workers and agents, or a step of an OAuth flow — listed for completeness, not for scripts." },
]
const ERROR_SCHEMA = { $ref: "#/components/schemas/ErrorBody" }

type Json = Record<string, unknown>

function routeFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? routeFiles(join(dir, e.name)) : e.name === "route.ts" ? [join(dir, e.name)] : [],
  )
}

/** `app/api/tasks/[taskId]/route.ts` → `/api/tasks/{taskId}`, and its path parameters. */
function openApiPath(file: string): { path: string; params: string[] } {
  const params: string[] = []
  const path =
    "/" +
    relative(join(ROOT, "app"), file)
      .replace(/\/route\.ts$/, "")
      .replace(/\[([^\]]+)\]/g, (_, p: string) => {
        params.push(p)
        return `{${p}}`
      })
  return { path, params }
}

type Method = (typeof METHODS)[number]

function handledMethods(file: string): Method[] {
  const src = readFileSync(file, "utf8")
  return METHODS.filter((m) => new RegExp(`export\\s+(async\\s+function|function|const)\\s+${m}\\b`).test(src))
}

function zodSchema(schema: ZodType): Json {
  const out = z.toJSONSchema(schema, { io: "input", unrepresentable: "any" }) as Json
  delete out.$schema
  return out
}

// ─── Response types: TypeScript → JSON Schema, collected under components.schemas ────────────

const schemas: Record<string, Json> = {}
let generator: TJS.JsonSchemaGenerator | null = null

/** One program over every file a response type is read from: the type checker resolves them all. */
function loadTypes(files: string[]) {
  // The app's own tsconfig: same module resolution as the build, so types from packages
  // (`@spunto/build/types`, `@spunto/design-system`…) resolve like they do in the app.
  const program = TJS.programFromConfig(
    join(ROOT, "tsconfig.json"),
    files.map((f) => join(ROOT, f)),
  )
  generator = TJS.buildGenerator(program, { required: true, ignoreErrors: true, ref: true, topRef: false })
  if (!generator) throw new Error("typescript-json-schema could not read the response types")
}

/** A named definition stays a component; an anonymous one (`{a: string} & …`) is inlined where used. */
const isName = (k: string) => /^[A-Za-z_][\w]*$/.test(k)
function inlineAnonymous(node: unknown, defs: Record<string, Json>, seen = new Set<string>()): unknown {
  if (Array.isArray(node)) return node.map((n) => inlineAnonymous(n, defs, seen))
  if (!node || typeof node !== "object") return node
  const ref = (node as Json).$ref
  if (typeof ref === "string" && ref.startsWith("#/definitions/")) {
    const key = decodeURIComponent(ref.slice("#/definitions/".length))
    const raw = ref.slice("#/definitions/".length)
    if (!isName(key) && !seen.has(raw)) return inlineAnonymous(defs[raw] ?? defs[key] ?? {}, defs, new Set([...seen, raw]))
    return { $ref: `#/definitions/${key}` }
  }
  return Object.fromEntries(Object.entries(node).map(([k, v]) => [k, inlineAnonymous(v, defs, seen)]))
}

function typeSchema(typeName: string): Json {
  const array = typeName.endsWith("[]")
  const name = array ? typeName.slice(0, -2) : typeName
  if (!schemas[name]) {
    // typescript-json-schema warns about every computed field (`a ? b : c`) it reads through the
    // type checker instead — the schema is right, the noise isn't useful.
    const warn = console.warn
    console.warn = () => {}
    const generated = generator!.getSchemaForSymbol(name) as Json & { definitions?: Record<string, Json> }
    console.warn = warn
    const defs = generated.definitions ?? {}
    delete generated.definitions
    delete generated.$schema
    schemas[name] = inlineAnonymous(generated, defs) as Json
    for (const [k, v] of Object.entries(defs)) if (isName(k)) schemas[k] ??= inlineAnonymous(v, defs) as Json
  }
  const ref = { $ref: `#/components/schemas/${name}` }
  return array ? { type: "array", items: ref } : ref
}

function responseOf(body: OpenApiBody | undefined): { status: number; response: Json } {
  if (body === undefined) return { status: 200, response: { description: "Done", content: { "application/json": { schema: { type: "object" } } } } }
  if (typeof body === "string") return { status: 200, response: { description: "OK", content: { "application/json": { schema: typeSchema(body) } } } }
  const status = body.status ?? 200
  const description = body.description ?? "OK"
  if ("type" in body) return { status, response: { description, content: { "application/json": { schema: typeSchema(body.type) } } } }
  if ("schema" in body) return { status, response: { description, content: { "application/json": { schema: zodSchema(body.schema) } } } }
  return { status, response: { description, content: body.content ? { [body.content]: {} } : undefined } }
}

const ERROR_DESCRIPTIONS: Record<number, string> = {
  400: "Invalid request: the body or a parameter was rejected",
  401: "Not authorized",
  403: "Forbidden",
  404: "Not found",
  409: "Conflict with the current state",
  413: "Too large",
  502: "An upstream (Docker, a forge, Spunto) failed",
  503: "Not available right now",
}

function operation(method: string, path: string, params: string[], op: OpenApiOperation): Json {
  const { status, response } = responseOf(op.response)
  const responses: Json = { [status]: response }
  for (const code of op.errors ?? []) {
    responses[code] = {
      description: ERROR_DESCRIPTIONS[code] ?? "Error",
      content: { "application/json": { schema: ERROR_SCHEMA } },
    }
  }
  const parameters: Json[] = params.map((name) => ({ name, in: "path", required: true, schema: { type: "string" } }))
  if (op.query) {
    const q = zodSchema(op.query) as { properties?: Record<string, Json>; required?: string[] }
    for (const [name, schema] of Object.entries(q.properties ?? {})) {
      const { description, ...rest } = schema
      parameters.push({ name, in: "query", required: q.required?.includes(name) ?? false, schema: rest, ...(description ? { description } : {}) })
    }
  }
  const operationId =
    method.toLowerCase() +
    path
      .replace(/^\/api/, "")
      .split(/[/{}-]+/)
      .filter(Boolean)
      .map((s) => s[0].toUpperCase() + s.slice(1))
      .join("")
  return {
    operationId,
    summary: op.summary,
    ...(op.description ? { description: op.description } : {}),
    tags: op.internal ? [...op.tags, "Internal"] : op.tags,
    ...(parameters.length ? { parameters } : {}),
    ...(op.body ? { requestBody: { required: true, content: { "application/json": { schema: zodSchema(op.body) } } } } : {}),
    responses,
  }
}

// ─── Assemble ────────────────────────────────────────────────────────────────────────────────

async function build(): Promise<{ spec: Json; problems: string[] }> {
  const problems: string[] = []
  const paths: Record<string, Json> = {}
  const routes: { path: string; params: string[]; methods: Method[]; described: OpenApiRoute }[] = []
  for (const file of routeFiles(API_DIR).sort()) {
    const { path, params } = openApiPath(file)
    if (EXCLUDED.has(path)) continue
    const describedFile = join(file, "..", "openapi.ts")
    const methods = handledMethods(file)
    if (!existsSync(describedFile)) {
      problems.push(`${relative(ROOT, file)}: no openapi.ts beside it (${methods.join(", ")})`)
      continue
    }
    const described = ((await import(pathToFileURL(describedFile).href)) as { default: OpenApiRoute }).default
    for (const m of methods) if (!described[m]) problems.push(`${path}: ${m} is handled but not described`)
    for (const m of Object.keys(described) as Method[]) if (!methods.includes(m)) problems.push(`${path}: ${m} is described but not handled`)
    routes.push({ path, params, methods, described })
  }
  const typeFiles = new Set([TYPES_FILE])
  for (const r of routes)
    for (const op of Object.values(r.described))
      if (op?.response && typeof op.response === "object" && "type" in op.response && op.response.from) typeFiles.add(op.response.from)
  loadTypes([...typeFiles])
  const known = new Set(TAGS.map((t) => t.name))
  for (const { path, described } of routes)
    for (const [m, op] of Object.entries(described))
      for (const t of op?.tags ?? []) if (!known.has(t)) problems.push(`${path}: ${m} has the tag « ${t} », not in TAGS (scripts/openapi.ts)`)
  for (const { path, params, methods, described } of routes) {
    const item: Json = {}
    for (const m of METHODS) {
      const op = described[m]
      if (op && methods.includes(m)) item[m.toLowerCase()] = operation(m, path, params, op)
    }
    paths[path] = item
  }
  const pkg = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8")) as { version: string }
  const spec = {
    openapi: "3.1.0",
    info: {
      title: "Spunto Lite API",
      version: pkg.version,
      license: { name: "MIT", identifier: "MIT" },
      description: [
        "The HTTP API of a Spunto Lite install — what its dashboard calls: projects, workers, delegated tasks, shared services, secrets and settings.",
        "Lite runs on your machine and is single-user: there is no authentication, and the API answers on the address Lite listens on (`http://localhost` by default). Bodies are JSON; errors answer `{ \"error\": \"…\" }`.",
        "Operations tagged *Internal* are called by Lite's own workers and agents, or are a step of an OAuth flow: they are listed for completeness, not for scripts.",
      ].join("\n\n"),
    },
    servers: [{ url: "http://localhost", description: "A local install on its default port" }],
    tags: TAGS,
    // No authentication, said out loud (rather than left out): single-user, on your machine.
    security: [],
    paths,
    components: {
      schemas: {
        ErrorBody: { type: "object", properties: { error: { type: "string" } }, required: ["error"] },
        ...Object.fromEntries(Object.entries(schemas).sort(([a], [b]) => a.localeCompare(b))),
      },
    },
  }
  // ts-json-schema-generator writes `#/definitions/X`: OpenAPI keeps them under components.
  const text = JSON.stringify(spec).replaceAll('"#/definitions/', '"#/components/schemas/')
  return { spec: JSON.parse(text) as Json, problems }
}

const check = process.argv.includes("--check")
const { spec, problems } = await build()
const text = JSON.stringify(spec, null, 2) + "\n"
const count = Object.keys(spec.paths as Json).length
if (check) {
  const committed = existsSync(OUT) ? readFileSync(OUT, "utf8") : ""
  if (committed !== text) problems.push("openapi.json is stale — run `npm run openapi` and commit it")
} else {
  writeFileSync(OUT, text)
  console.log(`openapi: wrote ${relative(ROOT, OUT)} (${count} paths)`)
}
if (problems.length) {
  console.error(`openapi: ${problems.length} problem(s)\n` + problems.map((p) => `  - ${p}`).join("\n"))
  process.exit(1)
}
if (check) console.log(`openapi: openapi.json is up to date (${count} paths)`)
