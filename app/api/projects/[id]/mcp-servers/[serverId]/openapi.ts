import { describe } from "@/lib/openapi"

export default describe({
  DELETE: {
    summary: "Reset an MCP server for a project",
    description: "Removes the project's own setting: the server is on or off again as its mode says. An unknown server id is a no-op.",
    tags: ["Projects", "MCP servers"],
    response: { content: "", status: 204, description: "Reset" },
    errors: [404],
  },
})
