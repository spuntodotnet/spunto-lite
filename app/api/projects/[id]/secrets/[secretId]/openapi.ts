import { describe } from "@/lib/openapi"

export default describe({
  DELETE: {
    summary: "Delete a project secret",
    description: "An unknown id is a no-op.",
    tags: ["Projects", "Secrets"],
    response: { content: "", status: 204, description: "Deleted" },
  },
})
