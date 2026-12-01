import { describe } from "@/lib/openapi"
import { ProjectServerSwitchSchema } from "./schemas"

export default describe({
  GET: {
    summary: "List MCP servers for a project",
    description: "Every MCP server, with whether this project's tasks get it and why (the server's mode, or the project's own setting).",
    tags: ["Projects", "MCP servers"],
    response: { type: "ProjectServerView[]", from: "services/mcp-servers.ts" },
    errors: [404],
  },
  PUT: {
    summary: "Turn an MCP server on or off for a project",
    description:
      "Saved outside the project's versions and read at the next session of a task (no new version, no rebuild). Setting what the server's mode already says removes the project's exception.",
    tags: ["Projects", "MCP servers"],
    body: ProjectServerSwitchSchema,
    response: { content: "", status: 204, description: "Saved" },
    errors: [400, 404],
  },
})
