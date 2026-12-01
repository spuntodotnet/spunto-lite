import { describe } from "@/lib/openapi"

export default describe({
  DELETE: {
    summary: "Disconnect a forge account",
    description: "Forgets a saved token. A connection from the environment (`env:…`) cannot be removed here: 404.",
    tags: ["Integrations"],
    response: { content: "", status: 204, description: "Disconnected" },
    errors: [404],
  },
})
