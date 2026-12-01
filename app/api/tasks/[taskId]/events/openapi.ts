import { z } from "zod"
import { describe } from "@/lib/openapi"

const TaskEventsQuery = z.object({
  since: z.number().int().optional().describe("Forward paging: the events after this `seq` (default 0), what a poll sends with the last `lastSeq`."),
  tail: z.enum(["true", "false"]).optional().describe("`true` to open at the end: the last `limit` events."),
  before: z.number().int().optional().describe("Backward paging: the events before this `seq`. Takes precedence over `since` and `tail`."),
  limit: z.number().int().optional().describe("Page size, 1 to 2000 (default 500)."),
  source: z.enum(["true", "false"]).optional().describe("`true` adds to each event the harness line it was read from."),
})

export default describe({
  GET: {
    summary: "Read a task's session events",
    description:
      "The session, event by event. Reading also ingests what the session wrote since the last read. `usage` covers the whole task, never just the page; `draft` is the text the agent is still writing (in memory, not an event).",
    tags: ["Tasks"],
    query: TaskEventsQuery,
    response: { type: "TaskEventsPage", from: "services/task-events.ts" },
    errors: [404],
  },
})
