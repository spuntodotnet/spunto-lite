import { describe } from "@/lib/openapi"
import { UpdateProjectSchema } from "@/lib/validation"

export default describe({
  GET: {
    summary: "Get a project",
    tags: ["Projects"],
    response: { type: "SerializedProject", from: "services/projects.ts" },
    errors: [404],
  },
  PATCH: {
    summary: "Update a project",
    description: "Fields left out keep their value. A change to what goes into the image saves a new version; task settings and port labels are saved without one.",
    tags: ["Projects"],
    body: UpdateProjectSchema,
    response: { type: "SerializedProject", from: "services/projects.ts" },
    errors: [400, 404],
  },
  DELETE: {
    summary: "Delete a project",
    description: "Removes the project with its workers' containers, its volumes and its images.",
    tags: ["Projects"],
    response: { content: "", status: 204, description: "Deleted" },
    errors: [404],
  },
})
