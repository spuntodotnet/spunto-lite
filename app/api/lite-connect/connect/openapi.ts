import { z } from "zod"
import { describe } from "@/lib/openapi"

export default describe({
  POST: {
    summary: "Start connecting this Lite to Spunto",
    description:
      "Registers this Lite as an OAuth client at Spunto if needed, then answers the consent page's URL to send the browser to; it comes back to `/api/lite-connect/callback`.",
    tags: ["Lite"],
    response: { schema: z.object({ url: z.string().describe("Spunto's consent page") }), description: "Where to send the browser" },
    errors: [400, 502],
  },
})
