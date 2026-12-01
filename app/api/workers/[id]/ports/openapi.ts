import { z } from "zod"
import { describe } from "@/lib/openapi"

export default describe({
  GET: {
    summary: "List the ports listening inside a worker",
    description: "The bare TCP port numbers. An empty list when the worker has no container or the probe fails. `machine-ports` adds the project's declared ports and labels.",
    tags: ["Workers"],
    response: { schema: z.array(z.number().int()), description: "Listening port numbers" },
  },
})
