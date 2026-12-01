import { describe } from "@/lib/openapi"

export default describe({
  POST: {
    summary: "Accept a task's work",
    description:
      "In review only. Runs the project's accept command if it has one; the task becomes done when it exits 0. Asynchronous: the answer comes before the command ends.",
    tags: ["Tasks"],
    response: { status: 202, type: "SerializedTask", from: "services/tasks.ts", description: "Accepted: the task, as it stands now" },
    errors: [404, 409],
  },
})
