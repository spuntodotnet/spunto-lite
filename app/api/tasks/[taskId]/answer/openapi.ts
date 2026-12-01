import { describe } from "@/lib/openapi"
import { TaskAnswerSchema } from "@/lib/validation"

export default describe({
  POST: {
    summary: "Answer the agent's question",
    description:
      "Hands the chosen options (or own words) for the question the agent waits on (`pendingQuestion.callId`) to the live session. 409 when nothing waits on that `callId` any more or the session is gone; 400 when the session cannot be answered this way.",
    tags: ["Tasks"],
    body: TaskAnswerSchema,
    response: { status: 202, type: "SerializedTask", from: "services/tasks.ts", description: "Accepted: the task, as it stands now" },
    errors: [400, 404, 409],
  },
})
