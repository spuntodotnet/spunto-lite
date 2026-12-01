import { describe } from "@/lib/openapi"
import { UpdateMcpServerSchema } from "../schemas"

export default describe({
  PATCH: {
    summary: "Change an MCP server's mode",
    description: "`default`: every project's tasks get it unless a project turns it off. `optional`: only the projects that turn it on.",
    tags: ["MCP servers"],
    body: UpdateMcpServerSchema,
    response: { type: "SerializedMcpServer", from: "services/mcp-servers.ts" },
    errors: [400, 404],
  },
  DELETE: {
    summary: "Delete an MCP server",
    description: "Its connection and per-project settings go with it. Running sessions lose it at their next call.",
    tags: ["MCP servers"],
    response: { content: "", status: 204, description: "Deleted" },
    errors: [404],
  },
})
