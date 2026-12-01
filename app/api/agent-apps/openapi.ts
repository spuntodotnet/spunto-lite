import { describe } from "@/lib/openapi"

export default describe({
  GET: {
    summary: "List agent apps",
    description: "The agent apps a project can run its tasks with, each with its catalog: the models and the app's own parameters.",
    tags: ["Integrations"],
    response: "AgentAppInfo[]",
  },
})
