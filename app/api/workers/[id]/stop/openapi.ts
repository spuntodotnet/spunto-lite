import { describe } from "@/lib/openapi"

export default describe({
  POST: {
    summary: "Stop a worker",
    description: "Stops its container (the workspace is kept) and answers the worker in `stopped`. A worker without a container is answered unchanged.",
    tags: ["Workers"],
    response: "Worker",
    errors: [404],
  },
})
