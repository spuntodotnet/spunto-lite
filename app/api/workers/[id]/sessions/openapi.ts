import { z } from "zod"
import { describe } from "@/lib/openapi"

export default describe({
  GET: {
    summary: "List a worker's terminal sessions",
    description: "The persistent (dtach) sessions inside the worker, and whether a client is attached to each. An empty list when the worker has no container.",
    tags: ["Workers"],
    response: "TerminalSession[]",
  },
  POST: {
    summary: "Open a terminal session in a worker",
    description: "Creates a new persistent session with a generated name (`work-xxxx`); attach to it over the terminal WebSocket.",
    tags: ["Workers"],
    response: { schema: z.object({ name: z.string() }), status: 201, description: "The new session's name" },
    errors: [400],
  },
})
