import { describe } from "@/lib/openapi"

export default describe({
  GET: {
    summary: "Get a worker",
    description: "The worker's row, reconciled with its container's live state first.",
    tags: ["Workers"],
    response: "Worker",
    errors: [404],
  },
  DELETE: {
    summary: "Delete a worker",
    description: "Removes its container and its volumes (the workspace is lost), then the row. Answers 204 for an unknown id too.",
    tags: ["Workers"],
    response: { content: "", status: 204, description: "Deleted" },
  },
})
