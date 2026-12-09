import { getResourcesOverview, pruneUnusedNetworks } from "@/services/resources"
import { json } from "@/lib/http"

export const dynamic = "force-dynamic"
export const runtime = "nodejs"

/**
 * Remove every unused Docker network — `docker network prune`, plus the networks of stopped
 * workers (Lite leaves them first; each is recreated when its worker starts). Answers with what
 * was removed and the overview after.
 */
export async function POST() {
  const result = await pruneUnusedNetworks()
  return json({ ...result, overview: await getResourcesOverview() })
}
