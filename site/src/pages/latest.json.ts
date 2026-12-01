import { execFileSync } from "node:child_process"

/**
 * `/latest.json`: the latest Spunto Lite image published on GHCR — what a running Lite compares its
 * own revision with to say « New version available » (services/latest-release.ts in the app).
 *
 * The image is built from every push to main except the ones that only touch the site (the
 * `paths-ignore` of .github/workflows/docker.yml): the latest release is the last commit outside
 * those paths. docker.yml redeploys the site once the image is pushed, so this file never names an
 * image that isn't there yet. Needs the git history (site.yml checks out with fetch-depth 0).
 */
const git = (...args: string[]) => execFileSync("git", args, { encoding: "utf8" }).trim()

export function GET() {
  let body: Record<string, string | null>
  try {
    const revision = git("log", "-1", "--first-parent", "--format=%H", "--", "..", ":(exclude)../site", ":(exclude)../.github/workflows/site.yml")
    body = {
      revision,
      date: git("log", "-1", "--format=%cI", revision),
      image: "ghcr.io/spuntodotnet/spunto-lite:latest",
    }
  } catch {
    body = { revision: null, date: null, image: "ghcr.io/spuntodotnet/spunto-lite:latest" }
  }
  return new Response(JSON.stringify(body, null, 2), { headers: { "content-type": "application/json" } })
}
