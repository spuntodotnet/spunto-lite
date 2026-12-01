import { applySelfUpdate, checkForUpdate, selfUpdateStatus } from "@/services/self-update"
import { json, badRequest } from "@/lib/http"

export const dynamic = "force-dynamic"
export const runtime = "nodejs"

/** Version, whether a newer image is published, and where an update under way is. `?check=1` asks the registry now. */
export async function GET(req: Request) {
  const check = new URL(req.url).searchParams.get("check") === "1"
  return json(check ? await checkForUpdate() : await selfUpdateStatus())
}

/** Pulls the new image and hands the swap over (services/self-update.ts): Lite restarts right after. */
export async function POST() {
  try {
    return json(await applySelfUpdate())
  } catch (err) {
    return badRequest((err as Error).message)
  }
}
