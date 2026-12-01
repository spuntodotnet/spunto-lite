import { describe } from "@/lib/openapi"
import type { OpenApiOperation } from "@/lib/openapi"

const relay = (method: string): OpenApiOperation => ({
  summary: `Relay an MCP ${method} to a server (gateway)`,
  description:
    "An MCP server's Streamable HTTP endpoint, as a task session reaches it with its task's gateway token (`Authorization: Bearer lmg_…`). Lite relays the exchange with its own credential for the server (refreshing an OAuth token if needed) and streams the upstream's answer back as-is, with its status. A failure answering a JSON-RPC request is a JSON-RPC error with HTTP 200; otherwise 503.",
  tags: ["MCP servers"],
  response: { content: "text/event-stream", description: "The upstream's answer, unbuffered: `application/json` or `text/event-stream`" },
  errors: [403, 404, 503],
  internal: true,
})

export default describe({
  GET: relay("GET"),
  POST: relay("POST"),
  DELETE: relay("DELETE"),
})
