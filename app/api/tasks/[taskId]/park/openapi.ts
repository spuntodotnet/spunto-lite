import { describe } from "@/lib/openapi"

export default describe({
  POST: {
    summary: "Park a task's machine",
    description:
      "Stops the container of a task in review; its disk is kept and the task still holds it. 409 unless the machine is awake and no other task works in it.",
    tags: ["Tasks"],
    response: { type: "SerializedTask", from: "services/tasks.ts" },
    errors: [404, 409],
  },
})
