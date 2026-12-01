import { z } from "zod"
import { describe } from "@/lib/openapi"

export default describe({
  POST: {
    summary: "Start an MCP server's OAuth connection",
    description:
      "Registers an OAuth client if needed, then answers the authorization URL to send the browser to; it comes back to `/api/mcp/oauth/callback`. Only for a server that authenticates through OAuth.",
    tags: ["MCP servers"],
    response: { schema: z.object({ url: z.string().describe("The authorization URL") }), description: "Where to send the browser" },
    errors: [400, 404, 502],
  },
})
