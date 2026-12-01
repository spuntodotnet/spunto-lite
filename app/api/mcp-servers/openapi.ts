import { describe } from "@/lib/openapi"
import { CreateMcpServerSchema } from "./schemas"

export default describe({
  GET: {
    summary: "List MCP servers",
    description: "Never a token, a client secret or a header value.",
    tags: ["MCP servers"],
    response: { type: "SerializedMcpServer[]", from: "services/mcp-servers.ts" },
  },
  POST: {
    summary: "Declare an MCP server",
    description:
      "Probes the URL to tell how it authenticates (none, OAuth, or the fixed header given). An OAuth server still has to be connected (`POST /api/mcp-servers/{id}/connect`). Task sessions reach it through Lite's gateway.",
    tags: ["MCP servers"],
    body: CreateMcpServerSchema,
    response: { status: 201, type: "SerializedMcpServer", from: "services/mcp-servers.ts" },
    errors: [400, 409, 502],
  },
})
