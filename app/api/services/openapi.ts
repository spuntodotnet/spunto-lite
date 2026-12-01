import { describe } from "@/lib/openapi"
import { CreateServiceSchema } from "@/lib/validation"

export default describe({
  GET: {
    summary: "List services",
    description: "Every shared service, each reconciled with its container's live state.",
    tags: ["Services"],
    response: "Service[]",
  },
  POST: {
    summary: "Create a service",
    description:
      "Persists the service and, with `start`, starts its container in the background: the answer comes before the container is up, and the row's `state` reports the outcome.",
    tags: ["Services"],
    body: CreateServiceSchema,
    response: { status: 201, type: "Service" },
    errors: [400],
  },
})
