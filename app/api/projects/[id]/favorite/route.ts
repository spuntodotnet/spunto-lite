import { setFavorite } from "@/services/projects"
import { json, parseBody, notFound } from "@/lib/http"
import { FavoriteSchema } from "./schemas"

export const dynamic = "force-dynamic"
export const runtime = "nodejs"

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const parsed = await parseBody(req, FavoriteSchema)
  if ("response" in parsed) return parsed.response
  const updated = setFavorite(id, parsed.data.favorite)
  return updated ? json(updated) : notFound("Project not found")
}
