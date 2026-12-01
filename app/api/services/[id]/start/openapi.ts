import { describe } from "@/lib/openapi"

export default describe({
  POST: {
    summary: "Start a service",
    description: "Starts its container in the background: answers the service in `provisioning`, its `state` then reports the outcome.",
    tags: ["Services"],
    response: "Service",
    errors: [404],
  },
})
