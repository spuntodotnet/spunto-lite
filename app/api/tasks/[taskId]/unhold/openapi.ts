import { describe } from "@/lib/openapi"

export default describe({
  POST: {
    summary: "Take a task off hold",
    description:
      "Back to review, without waking its machine.",
    tags: ["Tasks"],
    response: { type: "SerializedTask", from: "services/tasks.ts" },
    errors: [404, 409],
  },
})
