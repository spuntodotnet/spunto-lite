import { z } from "zod"

// Never logged, never stored: see lib/ssh-agent.ts. It only reaches ssh-add's stdin.
export const UnlockSshKeySchema = z.object({ passphrase: z.string().min(1).max(1024) })
