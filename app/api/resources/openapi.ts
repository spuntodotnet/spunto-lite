import { describe } from "@/lib/openapi"

export default describe({
  GET: {
    summary: "Get the resources overview",
    description: "Lite's containers, volumes and images with their CPU, memory and disk use. Volume sizes are measured in the background; `freshness` says when.",
    tags: ["Resources"],
    response: { type: "ResourcesOverview", from: "services/resources.ts" },
  },
})
