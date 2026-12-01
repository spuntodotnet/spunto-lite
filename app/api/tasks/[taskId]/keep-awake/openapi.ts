import { describe } from "@/lib/openapi"

export default describe({
  POST: {
    summary: "Keep a task's machine awake",
    description:
      "Cancels the park scheduled for a task in review (its `parkAt`): the machine stays up for the rest of this review. 409 unless the task is in review with a park scheduled.",
    tags: ["Tasks"],
    response: { type: "SerializedTask", from: "services/tasks.ts" },
    errors: [404, 409],
  },
})
