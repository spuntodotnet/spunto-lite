import { z } from "zod"

export const FavoriteSchema = z.object({ favorite: z.boolean() })
