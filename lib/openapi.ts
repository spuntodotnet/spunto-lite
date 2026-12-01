import type { ZodType } from "zod"

/**
 * How a route of Lite's API describes itself for the OpenAPI spec (`openapi.json`, served on
 * `/openapi.json` and `/api/docs`, published on lite.spunto.net). Cloud annotates its Hono routes
 * with `describeRoute`; a Next `route.ts` may only export its handlers and its segment config, so
 * here the description sits beside it, in an `openapi.ts` of the same folder:
 *
 *   // app/api/projects/openapi.ts
 *   export default describe({
 *     GET: { summary: "List projects", tags: ["Projects"], response: "ProjectWithStats[]" },
 *     POST: { summary: "Create a project", tags: ["Projects"], body: CreateProjectSchema, response: { status: 201, type: "Project" } },
 *   })
 *
 * `scripts/openapi.ts` collects them into `openapi.json`, and `npm run openapi:check` fails when a
 * handler has no description, a description has no handler, or the committed spec is stale.
 */

/**
 * A response body: the name of an exported TypeScript type (`Project`, `Project[]`), looked up in
 * `lib/types.ts` unless `from` names another file; or a zod schema; or a content type with prose
 * for what isn't JSON (a stream, a file, a redirect).
 */
export type OpenApiBody =
  | string
  | { type: string; from?: string; status?: number; description?: string }
  | { schema: ZodType; status?: number; description?: string }
  | { content: string; status?: number; description: string }

export type OpenApiOperation = {
  summary: string
  description?: string
  tags: string[]
  /** The JSON body it reads, validated by this schema. */
  body?: ZodType
  /** Query parameters, as a `z.object` (every key a parameter). */
  query?: ZodType
  /** What a success answers. Omitted: `{ ok: true }`-like JSON, described in `description`. */
  response?: OpenApiBody
  /** The error statuses it answers besides 500, with `{ error }` bodies. */
  errors?: number[]
  /**
   * Not a public operation: called by Lite's workers or agents, or a step of an OAuth dance.
   * Listed in the spec under the « Internal » tag, so nothing is left out, but marked as such.
   */
  internal?: boolean
}

export type OpenApiRoute = Partial<Record<"GET" | "POST" | "PUT" | "PATCH" | "DELETE", OpenApiOperation>>

/** Identity, for the types: `export default describe({ GET: {…} })`. */
export function describe(route: OpenApiRoute): OpenApiRoute {
  return route
}
