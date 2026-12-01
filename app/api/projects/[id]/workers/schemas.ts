import { z } from "zod"

/**
 * `branch` (optional) is checked out at clone time for every repository of the project, overriding
 * their defaults; absent/empty = the remote's default branch.
 */
export const SpawnWorkerSchema = z.object({ name: z.string().optional(), branch: z.string().optional() })
