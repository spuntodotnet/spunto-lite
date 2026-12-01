import { describe } from "@/lib/openapi"

export default describe({
  GET: {
    summary: "This Lite's version, and the latest published",
    description: "Read from lite.spunto.net/latest.json at start and every six hours.",
    tags: ["Lite"],
    response: { type: "ReleaseStatus", from: "services/latest-release.ts" },
  },
})
