import { z } from "zod"

export const ProjectServerSwitchSchema = z.object({ serverId: z.string().min(1), enabled: z.boolean() })
