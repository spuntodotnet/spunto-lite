import { z } from "zod"
import { LITE_CAPABILITIES } from "@/lib/lite-relay"

export const UpdateLiteConnectSchema = z.object({
  spuntoUrl: z.string().min(1).max(500).optional().describe("Spunto's URL; can only change while disconnected"),
  machineName: z.string().max(100).nullable().optional().describe("The name Spunto lists this machine under; null: the default"),
  capabilities: z.array(z.enum(LITE_CAPABILITIES)).optional().describe("What Spunto may do through the tunnel"),
})
