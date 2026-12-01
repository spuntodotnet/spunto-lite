import { describe } from "@/lib/openapi"
import { SpawnWorkerSchema } from "./schemas"

export default describe({
  GET: {
    summary: "List a project's workers",
    description: "Each worker's state is reconciled with its Docker container first. An unknown project answers an empty list.",
    tags: ["Projects", "Workers"],
    response: "Worker[]",
  },
  POST: {
    summary: "Create a worker",
    description:
      "Answers at once with the worker `provisioning`; the image build, the container and the setup happen in the background. `branch` is checked out in every repository instead of its default.",
    tags: ["Projects", "Workers"],
    body: SpawnWorkerSchema,
    response: { status: 201, type: "Worker" },
    errors: [400],
  },
})
