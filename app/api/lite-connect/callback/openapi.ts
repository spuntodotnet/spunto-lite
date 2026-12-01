import { z } from "zod"
import { describe } from "@/lib/openapi"

export default describe({
  GET: {
    summary: "Finish connecting this Lite to Spunto",
    description:
      "The redirect URI Spunto's consent page sends the browser back to. Exchanges the code, opens the tunnel, then redirects to `/settings?liteConnected=1` or `/settings?liteError=<why>`.",
    tags: ["Lite"],
    query: z.object({
      state: z.string().optional().describe("The state Lite sent with the authorization request"),
      code: z.string().optional().describe("The authorization code"),
      error: z.string().optional().describe("Why the authorization was not granted"),
      error_description: z.string().optional().describe("A human-readable explanation of `error`"),
    }),
    response: { content: "", status: 302, description: "Back to Settings, with the outcome in the query" },
    internal: true,
  },
})
