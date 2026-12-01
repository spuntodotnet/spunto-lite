import { z } from "zod"

export const SetWorkerTagsSchema = z.object({
  tags: z.array(z.string()).describe("The worker's tags, replacing the current ones"),
})
