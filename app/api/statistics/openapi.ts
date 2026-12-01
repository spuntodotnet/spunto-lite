import { z } from "zod"
import { describe } from "@/lib/openapi"

export default describe({
  GET: {
    summary: "Get worker start and image build statistics",
    description: "How long workers take to be usable and where the time goes, from what Lite recorded of each start and each image build.",
    tags: ["Statistics"],
    query: z.object({
      range: z.enum(["24h", "7d", "30d", "90d"]).optional().describe("Period covered, 30d by default"),
      projectId: z.string().optional().describe("Only this project's workers and builds"),
    }),
    response: { type: "LifecycleStats", from: "services/statistics.ts" },
    errors: [400],
  },
})
