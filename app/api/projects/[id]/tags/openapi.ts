import { z } from "zod"
import { describe } from "@/lib/openapi"
import { TagsSchema } from "./schemas"

export default describe({
  PUT: {
    summary: "Replace a project's tags",
    description:
      "Tags label the Projects table; they are not part of the configuration (no new version, no rebuild). Trimmed, duplicates kept once, case-sensitive.",
    tags: ["Projects"],
    body: TagsSchema,
    response: { schema: z.object({ tags: z.array(z.string()) }), description: "The tags as stored" },
    errors: [400, 404],
  },
})
