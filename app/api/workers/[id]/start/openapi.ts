import { describe } from "@/lib/openapi"

export default describe({
  POST: {
    summary: "Start a stopped worker",
    description: "Starts its container and answers the worker in `starting`; setup goes on in the background. A worker without a container is answered unchanged.",
    tags: ["Workers"],
    response: "Worker",
    errors: [404],
  },
})
