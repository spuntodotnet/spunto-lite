import { describe } from "@/lib/openapi"

export default describe({
  GET: {
    summary: "Get the extra blocks of a task's details",
    description:
      "In the design system's tile vocabulary: Claude Code's view of its session (quota, MCP servers, skills, cost per model), read from its output, and the pull requests among the shared links, with their state when the forge is connected in Integrations.",
    tags: ["Tasks"],
    response: "TaskAppTile[]",
    errors: [404],
  },
})
