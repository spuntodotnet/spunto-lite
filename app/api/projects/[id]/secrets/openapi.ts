import { describe } from "@/lib/openapi"
import { SecretInputSchema } from "@/lib/validation"

export default describe({
  GET: {
    summary: "List a project's secrets",
    description: "Names only, never values.",
    tags: ["Projects", "Secrets"],
    response: "SecretMeta[]",
  },
  POST: {
    summary: "Set a project secret",
    description: "Creates the secret, or replaces the value of the one with that name. Answers the project's secrets.",
    tags: ["Projects", "Secrets"],
    body: SecretInputSchema,
    response: { status: 201, type: "SecretMeta[]" },
    errors: [400],
  },
})
