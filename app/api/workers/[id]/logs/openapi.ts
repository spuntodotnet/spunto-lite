import { describe } from "@/lib/openapi"

export default describe({
  GET: {
    summary: "Get a worker's logs",
    description:
      "The last 400 lines of the container's output. For a worker that runs the agent, the setup's log (recipe, clones, postCreate, postStart) when there is one. Empty when the worker has no container.",
    tags: ["Workers"],
    response: { content: "text/plain", description: "The logs, as plain text" },
  },
})
