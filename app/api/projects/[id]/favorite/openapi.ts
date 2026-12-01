import { describe } from "@/lib/openapi"
import { FavoriteSchema } from "./schemas"

export default describe({
  POST: {
    summary: "Star or unstar a project",
    tags: ["Projects"],
    body: FavoriteSchema,
    response: { type: "SerializedProject", from: "services/projects.ts" },
    errors: [400, 404],
  },
})
