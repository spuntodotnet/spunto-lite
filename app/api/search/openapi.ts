import { describe } from "@/lib/openapi"

export default describe({
  GET: {
    summary: "Get the search index",
    description: "Everything searchable (projects, workers, services, builds, secrets, templates) in one answer; the client filters it.",
    tags: ["Search"],
    response: { type: "SearchIndex", from: "services/search.ts" },
  },
})
