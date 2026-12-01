import { z } from "zod"
import { describe } from "@/lib/openapi"

export default describe({
  GET: {
    summary: "Check that Lite is up",
    tags: ["Lite"],
    response: { schema: z.object({ ok: z.literal(true), service: z.literal("spunto-lite") }), description: "Lite is up" },
  },
})
