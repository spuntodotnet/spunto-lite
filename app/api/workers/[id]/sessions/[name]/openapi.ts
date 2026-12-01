import { describe } from "@/lib/openapi"

export default describe({
  DELETE: {
    summary: "Close a worker's terminal session",
    description: "Kills the session and what runs in it. Best effort: answers 204 even when the worker or the session does not exist.",
    tags: ["Workers"],
    response: { content: "", status: 204, description: "Closed" },
  },
})
