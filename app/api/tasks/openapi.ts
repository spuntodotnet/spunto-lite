import { z } from "zod"
import { describe } from "@/lib/openapi"

const TaskListQuery = z.object({
  state: z.string().optional().describe("Comma-separated states to keep (queued, running, in-review, failed, done); unknown ones are ignored. The counts ignore it."),
  q: z.string().optional().describe("Case-insensitive search in the titles."),
  projectId: z.string().optional().describe("Only this project's tasks."),
  parentTaskId: z.string().optional().describe("Only this task's sub-tasks, on hold or not."),
  "metadata[key]": z
    .string()
    .optional()
    .describe("Repeatable, with the metadata key in brackets (`metadata[ticket]=ABC-1`): keep the tasks carrying every given pair. An invalid key is a 400."),
  onHold: z
    .enum(["true", "false", "1", "0"])
    .optional()
    .describe("Which side of « On hold » to list: absent leaves the tasks on hold out (unless filtering by metadata or parent), true lists only them."),
  limit: z.number().int().optional().describe("Page size, 1 to 100 (default 40)."),
  offset: z.number().int().optional().describe("Tasks to skip (default 0)."),
})

export default describe({
  GET: {
    summary: "List tasks",
    description:
      "Every task of the install, filtered and paged, ordered by state (queued, running, in review, failed, done) then most recent activity. `counts` per state and `onHoldCount` are computed under the same filters but ignore `state`.",
    tags: ["Tasks"],
    query: TaskListQuery,
    response: { type: "TaskListPage", from: "services/tasks.ts" },
    errors: [400],
  },
})
