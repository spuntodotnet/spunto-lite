import { readFileSync } from "node:fs"
import { resolve } from "node:path"

/**
 * `/openapi.json`: the API of the latest Lite, as OpenAPI 3.1 — the `openapi.json` at the root of
 * the repository, generated from the app's routes (`npm run openapi`, scripts/openapi.ts). The same
 * file a running Lite serves on its own `/openapi.json`. Republished with every image (docker.yml
 * redeploys the site once the image is pushed). Built from `site/`, hence the `..`.
 */
export function GET() {
  return new Response(readFileSync(resolve(process.cwd(), "../openapi.json"), "utf8"), {
    headers: { "content-type": "application/json" },
  })
}
