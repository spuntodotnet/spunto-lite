import { describe } from "@/lib/openapi"

export default describe({
  POST: {
    summary: "Put a task on hold",
    description:
      "Parks the machine of a task in review and sets the task aside: the lists leave it out unless asked (`onHold=true`). 409 when the task is not in review or an action is pending on it.",
    tags: ["Tasks"],
    response: { type: "SerializedTask", from: "services/tasks.ts" },
    errors: [404, 409],
  },
})
