import { connect, IntegrationError, integrationOffers, listConnections } from "@/services/integrations"
import { json, parseBody } from "@/lib/http"
import { ConnectIntegrationSchema } from "./schemas"

export const dynamic = "force-dynamic"
export const runtime = "nodejs"

/** Integrations (docs/integrations.md): the forges Lite can connect, and the accounts connected. */
export async function GET() {
  return json({ offers: integrationOffers(), connections: listConnections() })
}

/** Saves a token once the forge said whose it is. 400 when it refuses it — nothing is saved then. */
export async function POST(req: Request) {
  const parsed = await parseBody(req, ConnectIntegrationSchema)
  if ("response" in parsed) return parsed.response
  try {
    return json(await connect(parsed.data), { status: 201 })
  } catch (err) {
    if (err instanceof IntegrationError) return Response.json({ error: err.message }, { status: err.status === 404 ? 400 : err.status })
    throw err
  }
}
