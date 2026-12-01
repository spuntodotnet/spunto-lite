import { describe } from "@/lib/openapi"

export default describe({
  POST: {
    summary: "Interrupt a task's current turn",
    description:
      "Stops the agent's turn without killing the session. Running tasks only (409 otherwise); 400 when the session predates the agent contract and cannot be interrupted.",
    tags: ["Tasks"],
    response: { status: 202, type: "SerializedTask", from: "services/tasks.ts", description: "Accepted: the task, as it stands now" },
    errors: [400, 404, 409],
  },
})
