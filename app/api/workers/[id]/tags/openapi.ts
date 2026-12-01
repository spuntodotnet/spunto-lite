import { describe } from "@/lib/openapi"
import { SetWorkerTagsSchema } from "./schemas"

export default describe({
  POST: {
    summary: "Set a worker's tags",
    description: "Replaces the whole list.",
    tags: ["Workers"],
    body: SetWorkerTagsSchema,
    response: "Worker",
    errors: [400, 404],
  },
})
