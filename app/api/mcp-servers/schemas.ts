import { z } from "zod"

export const McpModeSchema = z.enum(["default", "optional"])

export const CreateMcpServerSchema = z.object({
  name: z.string().min(1).max(40),
  url: z.string().url().describe("The server's Streamable HTTP endpoint"),
  mode: McpModeSchema.optional(),
  headerName: z.string().max(100).optional().describe("A fixed header sent with every call (e.g. Authorization)"),
  headerValue: z.string().max(4000).optional().describe("Its value, stored encrypted and never returned"),
  /** Only for an authorization server that offers no dynamic registration. */
  clientId: z.string().max(500).optional().describe("An OAuth client id, only for an authorization server without dynamic registration"),
  clientSecret: z.string().max(500).optional().describe("Its secret, stored encrypted and never returned"),
})

export const UpdateMcpServerSchema = z.object({ mode: McpModeSchema })
