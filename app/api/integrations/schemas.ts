import { z } from "zod"

export const ConnectIntegrationSchema = z.object({
  kind: z.enum(["github", "gitlab"]),
  /** Absent: the public instance (github.com, gitlab.com). */
  host: z.string().max(300).optional().describe("The forge's host; absent: github.com or gitlab.com"),
  token: z.string().min(1).max(1000).describe("A personal access token, stored encrypted and never returned"),
})
