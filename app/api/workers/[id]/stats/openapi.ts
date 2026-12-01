import { describe } from "@/lib/openapi"

export default describe({
  GET: {
    summary: "Get a worker's current CPU and memory usage",
    description: "A one-shot read of the container's stats. `null` when the worker has no container or Docker cannot answer.",
    tags: ["Workers"],
    response: { type: "ContainerStats", description: "The usage, or null" },
  },
})
