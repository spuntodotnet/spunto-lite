import { describe } from "@/lib/openapi"

export default describe({
  POST: {
    summary: "Measure volume sizes now",
    description: "Starts a measurement and answers at once with the overview, `freshness.sizesMeasuringSince` set. The walk can take minutes: poll the overview.",
    tags: ["Resources"],
    response: { status: 202, type: "ResourcesOverview", from: "services/resources.ts" },
  },
})
