import { describe } from "@/lib/openapi"
import { UpdateLiteConnectSchema } from "./schemas"

export default describe({
  GET: {
    summary: "Get the Connect to Spunto status",
    description: "The link to Spunto, its settings and the tunnel's state. Never a token.",
    tags: ["Lite"],
    response: { type: "LiteConnectView", from: "services/lite-connect.ts" },
  },
  PATCH: {
    summary: "Update the Connect to Spunto settings",
    description: "Spunto's URL (only while disconnected: 409 otherwise), the machine's name, the capabilities. A change of capabilities while connected reopens the tunnel.",
    tags: ["Lite"],
    body: UpdateLiteConnectSchema,
    response: { type: "LiteConnectView", from: "services/lite-connect.ts" },
    errors: [400, 409],
  },
})
