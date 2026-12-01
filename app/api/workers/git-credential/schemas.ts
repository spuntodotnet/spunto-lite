import { z } from "zod"

export const GitCredentialRequestSchema = z.object({
  protocol: z.enum(["https", "http"]),
  host: z
    .string()
    .regex(/^[A-Za-z0-9.-]+(?::\d{1,5})?$/)
    .describe("As git gives it: `gitlab.example.com`, or `host:8443` with a port"),
})

export const GitCredentialSchema = z.object({ username: z.string(), password: z.string() })
