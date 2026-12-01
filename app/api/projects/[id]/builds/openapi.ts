import { describe } from "@/lib/openapi"

export default describe({
  GET: {
    summary: "List a project's image builds",
    description: "Newest first, with their logs and steps. An unknown project answers an empty list.",
    tags: ["Projects"],
    response: "ProjectImageBuild[]",
  },
})
