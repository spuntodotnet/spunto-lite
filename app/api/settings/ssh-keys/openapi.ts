import { describe } from "@/lib/openapi"

export default describe({
  GET: {
    summary: "List the host's SSH keys",
    description: "The private keys found in the SSH directory mounted from the host, for the key picker. Never their content.",
    tags: ["Settings"],
    response: { type: "HostKey[]", from: "lib/ssh-keys.ts" },
  },
})
