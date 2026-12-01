import { describe } from "@/lib/openapi"

export default describe({
  GET: {
    summary: "Get a task's diff",
    description: "What the task changed since its base, read with git in its own worker: files and totals, per repository. Unavailable (with a reason) when the machine is gone or stopped.",
    tags: ["Tasks"],
    response: { type: "TaskDiff", from: "services/task-diff.ts" },
    errors: [404],
  },
})
