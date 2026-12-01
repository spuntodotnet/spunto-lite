import { z } from "zod"
import { describe } from "@/lib/openapi"
import { CreateTaskSchema } from "@/lib/validation"

export default describe({
  GET: {
    summary: "List a project's tasks",
    description:
      "The 100 most recently active. `metadata[key]=value` (repeatable) keeps the tasks carrying every pair; tasks on hold are left out unless `onHold=true`.",
    tags: ["Projects", "Tasks"],
    query: z.object({
      "metadata[key]": z.string().optional().describe("Keep tasks whose metadata `key` equals this value; one parameter per key"),
      onHold: z.enum(["true", "false", "1", "0"]).optional().describe("`true`: only the tasks set aside; `false`: only the others"),
    }),
    response: { type: "SerializedTask[]", from: "services/tasks.ts" },
    errors: [400, 404],
  },
  POST: {
    summary: "Create a task",
    description:
      "Answers at once with the task `queued`; allocating a worker and starting the agent's session happen afterwards. No branch is created: the agent makes one if it needs it.",
    tags: ["Projects", "Tasks"],
    body: CreateTaskSchema,
    response: { status: 201, type: "SerializedTask", from: "services/tasks.ts" },
    errors: [400, 404, 409],
  },
})
