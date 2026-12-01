import { describe } from "@/lib/openapi"

export default describe({
  POST: {
    summary: "Rebuild a worker",
    description:
      "Removes the container but keeps the workspace volume, then respawns the worker in the background on the project's current version. Answers the worker in `provisioning`; poll it for the outcome.",
    tags: ["Workers"],
    response: "Worker",
    errors: [404],
  },
})
