import { describe } from "@/lib/openapi"
import { GitCredentialRequestSchema, GitCredentialSchema } from "./schemas"

export default describe({
  POST: {
    summary: "Get the git credential for a host",
    description:
      "Called by a worker's git credential helper, authenticated with that worker's token (`Authorization: Bearer …`). Answers the token of the integration connected for that exact origin; 404 when there is none.",
    tags: ["Workers"],
    body: GitCredentialRequestSchema,
    response: { schema: GitCredentialSchema, description: "What git's credential helper protocol expects" },
    errors: [400, 401, 404],
    internal: true,
  },
})
