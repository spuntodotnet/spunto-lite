import { describe } from "@/lib/openapi"

export default describe({
  GET: {
    summary: "List the repositories the connected forges reach",
    description:
      "For the project form's repository picker, each with the clone URL the project will store. Cached for two minutes. A forge that fails does not fail the call: its source carries an `error`.",
    tags: ["Integrations"],
    response: { type: "RepositoryListing", from: "services/integrations/index.ts" },
  },
})
