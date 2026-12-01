import { describe } from "@/lib/openapi"

export default describe({
  GET: {
    summary: "List the commands run for a task",
    description: "What the platform ran in the task's worker (a recycled worker's reset, the session, accept, drop), oldest first.",
    tags: ["Tasks"],
    response: { type: "TaskCommand[]", from: "db/schema.ts" },
    errors: [404],
  },
})
