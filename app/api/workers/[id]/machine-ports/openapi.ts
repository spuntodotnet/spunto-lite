import { describe } from "@/lib/openapi"

export default describe({
  GET: {
    summary: "List a worker's ports with their labels",
    description:
      "The ports the project declares (with labels and landing paths) merged with those listening inside the worker. Also answers for a worker that is not ready: the declared ports, none listening.",
    tags: ["Workers"],
    response: { type: "MachinePorts", from: "lib/ports.ts" },
    errors: [404],
  },
})
