import { getLiteConnectView, LiteConnectError, updateLiteConnect } from "@/services/lite-connect"
import { json, parseBody } from "@/lib/http"
import { UpdateLiteConnectSchema } from "./schemas"

export const dynamic = "force-dynamic"
export const runtime = "nodejs"

/** Settings → Connect to Spunto (docs/lite-connect.md): the link, the tunnel, never a token. */
export async function GET() {
  return json(getLiteConnectView())
}

/** The Spunto URL (while disconnected), the machine's name, the capabilities — a change of these redials. */
export async function PATCH(req: Request) {
  const parsed = await parseBody(req, UpdateLiteConnectSchema)
  if ("response" in parsed) return parsed.response
  try {
    return json(updateLiteConnect(parsed.data))
  } catch (err) {
    if (err instanceof LiteConnectError) return Response.json({ error: err.message }, { status: err.status })
    throw err
  }
}
