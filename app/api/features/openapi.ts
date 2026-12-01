import { describe } from "@/lib/openapi"

export default describe({
  GET: {
    summary: "List the dev container features a project can pick",
    description: "Agent apps' own features are left out: they come with the app, never from the picker.",
    tags: ["Projects"],
    response: "DevFeature[]",
  },
})
