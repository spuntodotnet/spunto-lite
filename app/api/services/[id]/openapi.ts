import { describe } from "@/lib/openapi"
import { UpdateServiceSchema } from "@/lib/validation"

export default describe({
  GET: {
    summary: "Get a service",
    description: "The service's row, reconciled with its container's live state first.",
    tags: ["Services"],
    response: "Service",
    errors: [404],
  },
  PATCH: {
    summary: "Update a service",
    description:
      "Applies the fields given. The container is removed (named volumes are kept); a service that was up is recreated in the background with the new spec, a stopped one stays stopped.",
    tags: ["Services"],
    body: UpdateServiceSchema,
    response: "Service",
    errors: [400, 404],
  },
  DELETE: {
    summary: "Delete a service",
    description: "Removes its container and its volumes (the data is gone), then the row. Answers 204 for an unknown id too.",
    tags: ["Services"],
    response: { content: "", status: 204, description: "Deleted" },
  },
})
