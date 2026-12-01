import { describe } from "@/lib/openapi"

export default describe({
  DELETE: {
    summary: "Delete a global secret",
    description: "Answers 204 even when no secret has this id.",
    tags: ["Secrets"],
    response: { content: "", status: 204, description: "Deleted" },
  },
})
