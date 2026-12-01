import { describe } from "@/lib/openapi"

export default describe({
  POST: {
    summary: "Restart a service",
    description: "Stops its container, then starts it again in the background: answers the service in `provisioning`.",
    tags: ["Services"],
    response: "Service",
    errors: [404],
  },
})
