import { describe } from "@/lib/openapi"
import { UpdateTaskSchema } from "@/lib/validation"

export default describe({
  GET: {
    summary: "Get a task",
    description: "Re-derived from its session, with `canResume`, `canReopen`, `retryBlocker` and its parent task.",
    tags: ["Tasks"],
    response: { type: "SerializedTaskDetail", from: "services/tasks.ts" },
    errors: [404],
  },
  PATCH: {
    summary: "Update a task's title, links or metadata",
    description:
      "In any state. `title` renames the task, `links` replaces the links as a whole, `metadata` merges key by key: a string sets a key, `null` or `\"\"` removes it, an absent key is left alone.",
    tags: ["Tasks"],
    body: UpdateTaskSchema,
    response: { type: "SerializedTaskDetail", from: "services/tasks.ts" },
    errors: [400, 404],
  },
  DELETE: {
    summary: "Delete a task",
    description: "Forgets a finished task and its history. A live task has to be dropped first (409).",
    tags: ["Tasks"],
    response: { content: "", status: 204, description: "Deleted" },
    errors: [404, 409],
  },
})
