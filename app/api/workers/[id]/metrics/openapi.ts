import { z } from "zod"
import { describe } from "@/lib/openapi"

export default describe({
  GET: {
    summary: "Get a worker's CPU and memory history",
    description: "Averages per bucket (1 min, 5 min, 15 min or 1 h depending on the range) of the samples Lite takes every 30 seconds.",
    tags: ["Workers"],
    query: z.object({
      range: z.enum(["1h", "6h", "24h", "7d"]).optional().describe("How far back to go. Default `1h`; an unknown value also means `1h`."),
    }),
    response: { type: "WorkerMetrics", from: "services/worker-metrics.ts" },
    errors: [404],
  },
})
