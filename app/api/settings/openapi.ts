import { describe } from "@/lib/openapi"
import { SettingsSchema } from "@/lib/validation"

export default describe({
  GET: {
    summary: "Get the settings",
    description: "The GCP registry key is never returned, only whether one is set (`gcpRegistryConfigured`).",
    tags: ["Settings"],
    response: { type: "SettingsView", from: "services/settings.ts" },
  },
  PATCH: {
    summary: "Update the settings",
    description:
      "Absent fields are left unchanged; `null` clears one. `gcpRegistryKey` takes the service-account JSON key or its base64 encoding, and is write-only.",
    tags: ["Settings"],
    body: SettingsSchema,
    response: { type: "SettingsView", from: "services/settings.ts" },
    errors: [400],
  },
})
