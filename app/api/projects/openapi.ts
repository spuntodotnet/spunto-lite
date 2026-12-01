import { describe } from "@/lib/openapi"
import { CreateProjectSchema } from "@/lib/validation"

export default describe({
  GET: {
    summary: "List projects",
    description: "Every project, with its workers' counts and its last activity.",
    tags: ["Projects"],
    response: { type: "ProjectListItem[]", from: "services/projects.ts" },
  },
  POST: {
    summary: "Create a project",
    tags: ["Projects"],
    body: CreateProjectSchema,
    response: { status: 201, type: "SerializedProject", from: "services/projects.ts" },
    errors: [400],
  },
})
