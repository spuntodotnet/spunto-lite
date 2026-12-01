import { describe } from "@/lib/openapi"

export default describe({
  GET: {
    summary: "Get a service's current CPU and memory usage",
    description: "A one-shot read of the container's stats. `null` when the service is unknown, has no container, or Docker cannot answer.",
    tags: ["Services"],
    response: { type: "ContainerStats", description: "The usage, or null" },
  },
})
