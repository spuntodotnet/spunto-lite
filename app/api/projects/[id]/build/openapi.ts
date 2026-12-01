import { z } from "zod"
import { describe } from "@/lib/openapi"

export default describe({
  POST: {
    summary: "Build a project's image",
    description:
      "Starts building the image of the project's current version in the background; follow it in the project's builds. Without `force`, nothing is done when the image already exists.",
    tags: ["Projects"],
    query: z.object({
      force: z.literal("1").optional().describe("`1` rebuilds every layer even when the image exists (minutes, and a fresh pull)"),
    }),
    response: { schema: z.object({ ok: z.literal(true) }), status: 202, description: "Build started" },
    errors: [404],
  },
})
