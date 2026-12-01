import { describe } from "@/lib/openapi"

export default describe({
  POST: {
    summary: "Restore a project version",
    description: "Saves that version's configuration as a new version; history is never rewritten.",
    tags: ["Projects"],
    response: { type: "SerializedProject", from: "services/projects.ts" },
    errors: [400, 404],
  },
})
