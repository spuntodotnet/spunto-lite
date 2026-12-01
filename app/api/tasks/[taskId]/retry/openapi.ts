import { describe } from "@/lib/openapi"

export default describe({
  POST: {
    summary: "Retry a failed task",
    description:
      "Starts a failed task over from the top. Only for a task whose session never started (`retryBlocker` is null); 409 otherwise.",
    tags: ["Tasks"],
    response: { status: 202, type: "SerializedTask", from: "services/tasks.ts", description: "Accepted: the task, as it stands now" },
    errors: [404, 409],
  },
})
