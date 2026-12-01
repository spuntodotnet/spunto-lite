import { describe } from "@/lib/openapi"
import { UnlockSshKeySchema } from "./schemas"

const status = { type: "SshAgentStatus", description: "How workers can now use the selected SSH key" }

export default describe({
  GET: {
    summary: "Get the SSH agent's status",
    description: "How workers authenticate with the SSH key selected in Settings: encrypted or not, which agent holds it, whether it is usable.",
    tags: ["Settings"],
    response: "SshAgentStatus",
  },
  POST: {
    summary: "Unlock the selected SSH key",
    description: "Decrypts the key into Lite's own ssh-agent with the passphrase, until Lite restarts or the key is locked. The passphrase is neither stored nor logged.",
    tags: ["Settings"],
    body: UnlockSshKeySchema,
    response: status,
    errors: [400],
  },
  DELETE: {
    summary: "Lock the selected SSH key",
    description: "Lite's ssh-agent forgets the decrypted key.",
    tags: ["Settings"],
    response: status,
  },
})
