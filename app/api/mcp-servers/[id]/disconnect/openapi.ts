import { describe } from "@/lib/openapi"

export default describe({
  POST: {
    summary: "Disconnect an MCP server",
    description: "Forgets the connection's tokens; the server stays declared. Effective at the gateway's next call.",
    tags: ["MCP servers"],
    response: { content: "", status: 204, description: "Disconnected" },
    errors: [404],
  },
})
