import { z } from "zod"

const MAX_PROJECT_TAGS = 20

export const TagsSchema = z.object({ tags: z.array(z.string().max(40)).max(MAX_PROJECT_TAGS) })
