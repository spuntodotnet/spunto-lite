import { z } from "zod"
import { describe } from "@/lib/openapi"

const FilePatchQuery = z.object({
  path: z.string().describe("The file's path in its repository."),
  repo: z.string().optional().describe("The repository directory, as listed by the diff (default: the first)."),
  oldPath: z.string().optional().describe("The file's previous path, for a rename."),
  untracked: z.enum(["true", "false"]).optional().describe("`true` for a new file git does not track yet."),
})

export default describe({
  GET: {
    summary: "Get one file's patch in a task's diff",
    tags: ["Tasks"],
    query: FilePatchQuery,
    response: { type: "TaskFilePatch", from: "services/task-diff.ts" },
    errors: [400, 404],
  },
})
