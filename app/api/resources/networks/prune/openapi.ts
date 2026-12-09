import { describe } from "@/lib/openapi"

export default describe({
  POST: {
    summary: "Prune unused networks",
    description:
      "Removes every Docker network no running container is on, as `docker network prune` does, plus the networks of stopped workers: Lite leaves them first, and each is recreated when its worker starts. Docker's own networks and the shared network stay.",
    tags: ["Resources"],
    response: { type: "NetworkPruneResult", from: "services/resources.ts" },
  },
})
