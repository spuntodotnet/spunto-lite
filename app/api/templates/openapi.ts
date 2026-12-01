import { describe } from "@/lib/openapi"

export default describe({
  GET: {
    summary: "List starter templates",
    description: "Projects that scaffold a working app in /workspace at creation, without a repository.",
    tags: ["Templates"],
    response: "Template[]",
  },
})
