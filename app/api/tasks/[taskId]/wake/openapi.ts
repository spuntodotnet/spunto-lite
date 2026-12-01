import { describe } from "@/lib/openapi"

export default describe({
  POST: {
    summary: "Wake a task's parked machine",
    description:
      "Starts the parked machine of a task in review, without doing anything else in it. 409 unless the machine is parked.",
    tags: ["Tasks"],
    response: { type: "SerializedTask", from: "services/tasks.ts" },
    errors: [404, 409],
  },
})
