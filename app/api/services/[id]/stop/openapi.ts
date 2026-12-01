import { describe } from "@/lib/openapi"

export default describe({
  POST: {
    summary: "Stop a service",
    description: "Stops its container; its volumes and spec are kept.",
    tags: ["Services"],
    response: "Service",
    errors: [404],
  },
})
