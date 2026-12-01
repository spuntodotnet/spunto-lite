import { describe } from "@/lib/openapi"
import { TaskMessageSchema } from "@/lib/validation"

export default describe({
  POST: {
    summary: "Send a message to a task",
    description:
      "A live interactive session gets it on its stdin at once, even mid-turn; otherwise a new turn resumes the session (a task in review, or a failed task that can be reopened). 409 when the task cannot be continued.",
    tags: ["Tasks"],
    body: TaskMessageSchema,
    response: { status: 202, type: "SerializedTask", from: "services/tasks.ts", description: "Accepted: the task, as it stands now" },
    errors: [400, 404, 409],
  },
})
