import { describe } from "@/lib/openapi"

export default describe({
  GET: {
    summary: "List the base images a project can pick",
    tags: ["Images"],
    response: "DevImage[]",
  },
})
