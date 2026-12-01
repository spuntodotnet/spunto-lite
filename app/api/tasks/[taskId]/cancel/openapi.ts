import { describe } from "@/lib/openapi"

export default describe({
  POST: {
    summary: "Drop a task",
    description:
      "Kills the session, runs the project's cleanup command and marks the task failed. Queued, running or in-review tasks only (409 otherwise); the cleanup goes on after the answer.",
    tags: ["Tasks"],
    response: { status: 202, type: "SerializedTask", from: "services/tasks.ts", description: "Accepted: the task, as it stands now" },
    errors: [404, 409],
  },
})
