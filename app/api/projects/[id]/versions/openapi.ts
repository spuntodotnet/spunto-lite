import { describe } from "@/lib/openapi"

export default describe({
  GET: {
    summary: "List a project's versions",
    description: "Every saved configuration, newest first. An unknown project answers an empty list.",
    tags: ["Projects"],
    response: "ProjectVersion[]",
  },
})
