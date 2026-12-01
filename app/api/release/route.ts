import { releaseStatus } from "@/services/latest-release"
import { json } from "@/lib/http"

export const dynamic = "force-dynamic"
export const runtime = "nodejs"

/** This Lite's version and the latest one published on lite.spunto.net (services/latest-release.ts). */
export async function GET() {
  return json(releaseStatus())
}
