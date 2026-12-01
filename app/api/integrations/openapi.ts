import { describe } from "@/lib/openapi"
import { ConnectIntegrationSchema } from "./schemas"

export default describe({
  GET: {
    summary: "List integrations",
    description: "The forges Lite can connect (GitHub, GitLab), and the accounts connected — from Settings or from the environment. Never a token.",
    tags: ["Integrations"],
    response: { type: "IntegrationsOverview", from: "services/integrations/index.ts" },
  },
  POST: {
    summary: "Connect a forge account",
    description:
      "Asks the forge whose token it is, then saves it (encrypted); a token for a host already connected replaces it. A token the forge refuses is not saved (400).",
    tags: ["Integrations"],
    body: ConnectIntegrationSchema,
    response: { status: 201, type: "IntegrationConnectionView", from: "services/integrations/index.ts" },
    errors: [400, 502],
  },
})
