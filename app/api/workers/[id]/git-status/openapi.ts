import { describe } from "@/lib/openapi"

export default describe({
  GET: {
    summary: "Get the git status of a worker's repositories",
    description:
      "For each repository of the project, its branch, count of modified files, and commits ahead of and behind its upstream, read inside the container. An empty list when the worker has no container or the read fails.",
    tags: ["Workers"],
    response: { type: "GitRepoStatus[]", from: "lib/docker.ts" },
  },
})
