import { z } from "zod"
import { describe } from "@/lib/openapi"

export default describe({
  GET: {
    summary: "Get agent usage",
    description:
      "Answers at once with the last report computed for this period; a fresh one is computed in the background. While `computing` is true, poll again.",
    tags: ["Usage"],
    query: z.object({
      days: z.enum(["1", "7", "30", "90", "0"]).optional().describe("Period in days, 0 for all time; 30 by default (any other value too)"),
      tz: z.string().optional().describe("IANA time zone the days are cut in; UTC by default"),
    }),
    response: "UsageSnapshot",
  },
})
