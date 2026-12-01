import { describe } from "@/lib/openapi"

export default describe({
  GET: {
    summary: "List the links and files shared in a task's conversation",
    description:
      "Every http(s) link written in a message, either side, outside fenced code (deduplicated, newest first), and every file attached to or shown in the conversation, without its bytes. Derived from the stored events at each read; ingests nothing.",
    tags: ["Tasks"],
    response: { type: "TaskShared", from: "services/task-shared.ts" },
    errors: [404],
  },
})
