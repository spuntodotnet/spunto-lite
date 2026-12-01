import { describe } from "@/lib/openapi"

const NOT_ALLOWED = {
  summary: "Not allowed (stateless MCP server)",
  description: "Always 405 with a JSON-RPC error: the server is stateless, POST only.",
  tags: ["Tasks"],
  response: { content: "application/json", status: 405, description: "JSON-RPC error: method not allowed" },
  internal: true,
}

export default describe({
  POST: {
    summary: "Sub-tasks MCP server (spunto-tasks)",
    description:
      "MCP over Streamable HTTP (stateless, JSON responses) for a task's own agent: `Authorization: Bearer <gateway token>` identifies the task, and the tools act on its sub-tasks only. 403 without a valid token (not 401, so MCP clients do not look for OAuth).",
    tags: ["Tasks"],
    response: { content: "application/json", description: "A JSON-RPC response" },
    errors: [403, 404],
    internal: true,
  },
  GET: NOT_ALLOWED,
  DELETE: NOT_ALLOWED,
})
