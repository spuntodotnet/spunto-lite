import { describe } from "@/lib/openapi"

export default describe({
  POST: {
    summary: "Disconnect this Lite from Spunto",
    description:
      "Revokes the refresh token at Spunto, then forgets the tokens and closes the tunnel — even when Spunto could not be told (`revoked: false`, the reason in `lastError`).",
    tags: ["Lite"],
    response: { type: "LiteDisconnectResult", from: "services/lite-connect.ts" },
  },
})
