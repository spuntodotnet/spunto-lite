import { z } from "zod"
import { describe } from "@/lib/openapi"

export default describe({
  GET: {
    summary: "Finish an MCP server's OAuth connection",
    description:
      "The redirect URI an MCP server's authorization page sends the browser back to. Exchanges the code, then redirects to `/settings?mcpConnected=<name>` or `/settings?mcpError=<why>`.",
    tags: ["MCP servers"],
    query: z.object({
      state: z.string().optional().describe("The state Lite sent with the authorization request"),
      code: z.string().optional().describe("The authorization code"),
      iss: z.string().optional().describe("The authorization server's issuer (RFC 9207)"),
      error: z.string().optional().describe("Why the authorization was not granted"),
    }),
    response: { content: "", status: 302, description: "Back to Settings, with the outcome in the query" },
    internal: true,
  },
})
