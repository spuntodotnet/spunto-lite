import { describe } from "@/lib/openapi"
import { SecretInputSchema } from "@/lib/validation"

export default describe({
  GET: {
    summary: "List global secrets",
    description: "Names and ids only: a secret's value is write-only.",
    tags: ["Secrets"],
    response: { type: "SecretMeta[]", from: "services/secrets.ts" },
  },
  POST: {
    summary: "Set a global secret",
    description: "Creates the secret, or replaces the value of the one with that name. Answers the list of secrets (names only, no values).",
    tags: ["Secrets"],
    body: SecretInputSchema,
    response: { status: 201, type: "SecretMeta[]", from: "services/secrets.ts" },
    errors: [400],
  },
})
