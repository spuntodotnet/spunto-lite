import { createServer, listServers, McpServerError, serializeServer } from "@/services/mcp-servers"
import { json, parseBody } from "@/lib/http"
import { CreateMcpServerSchema } from "./schemas"

export const dynamic = "force-dynamic"
export const runtime = "nodejs"

/** MCP servers (docs/serveurs-mcp.md): declared once, given to task sessions through the gateway. */

export async function GET() {
  return json(listServers().map(serializeServer))
}

export async function POST(req: Request) {
  const parsed = await parseBody(req, CreateMcpServerSchema)
  if ("response" in parsed) return parsed.response
  try {
    return json(serializeServer(await createServer(parsed.data)), { status: 201 })
  } catch (err) {
    if (err instanceof McpServerError) return Response.json({ error: err.message }, { status: err.status })
    throw err
  }
}
