import { readFileSync } from "node:fs"
import { join } from "node:path"

export const dynamic = "force-dynamic"
export const runtime = "nodejs"

/**
 * Lite's API as OpenAPI 3.1 — the `openapi.json` at the root of the checkout, generated from the
 * `openapi.ts` beside each route (`npm run openapi`, scripts/openapi.ts). Same address as Cloud's.
 */
export async function GET() {
  return new Response(readFileSync(join(process.cwd(), "openapi.json"), "utf8"), {
    headers: { "content-type": "application/json; charset=utf-8", "access-control-allow-origin": "*" },
  })
}
