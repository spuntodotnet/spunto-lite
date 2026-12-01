import { describe } from "@/lib/openapi"

export default describe({
  GET: {
    summary: "Get a service's logs",
    description: "The last 400 lines of the container's output. Empty when the service is unknown or has no container.",
    tags: ["Services"],
    response: { content: "text/plain", description: "The logs, as plain text" },
  },
})
