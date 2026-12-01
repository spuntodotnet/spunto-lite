import { and, desc, eq, inArray, isNotNull, isNull, ne, or, sql } from "drizzle-orm"
import { MCP_ENV, STREAM_ENV, type AgentMcpServer } from "@spunto/build/agent-contract"
import {
  answerLine,
  interruptLine,
  isInteractive,
  sessionTitleRequestLine,
  userTurnLine,
  type AgentProtocol,
  type QuestionAnswer,
} from "@spunto/build/agent-stream"
import { db } from "../db/index"
import { projects, taskEvents, tasks, workers, type Project, type Task, type TaskCommand, type Worker } from "../db/schema"
import { newId } from "../lib/id"
import { shellQuote } from "../lib/shell"
import { internalUrl } from "../lib/agent"
import { liteTunnel } from "../lib/lite-connect-hooks"
import { AgentAppChoiceError, NO_AGENT_APP, protocolOf, resolveAgentOptions, resolveTaskAgentApp, taskAgentAppBlocker, taskHarness, type Harness } from "../lib/agent-apps"
import { MAX_TASK_METADATA_KEYS, type CreateTaskInput, type UpdateTaskInput } from "../lib/validation"
import { getProjectRow } from "./projects"
import { resolveSecretsForSpawn } from "./secrets"
import { getWorkerLive, getWorkerRow, rebuildWorker, spawnWorker, startWorker, stopWorker, setWorkerTags } from "./workers"
import * as commands from "./task-commands"
import * as events from "./task-events"
import * as attachments from "./task-attachments"
import type { InlineFile, StoredFile } from "./task-attachments"
import { mintMcpGatewayToken, taskMcpServers } from "./mcp-servers"
import { eventText } from "./lite-events"

/**
 * Delegated work (docs/taches.md): a prompt handed to an agent, in a worker of the project, with
 * something to review at the end. No branch of the platform's (RFC 0056): the agent makes one if
 * it wants one, and names it.
 *
 * Ported from Spunto Cloud's `tasks.service.ts`, and the same in everything that shows: the five
 * states, how they are derived, the pool, the session and its stream, Accept / Drop / reply /
 * interrupt. What differs is plumbing:
 *
 *  - **no durable job table.** Cloud runs `task.run`, `task.validate`… as jobs that survive a
 *    redeploy. Lite runs them in-process, fire-and-forget like a worker spawn — and writes the
 *    wait (`pendingAction`) on the row, cleared in a `finally`. A restart mid-job is caught at boot
 *    (`recoverInterruptedTasks`) and said on the task rather than left to spin.
 *  - **no members.** The pool is the project's, not a member's; there is one user.
 *  - **one Docker daemon** instead of an RPC per node.
 *
 * What does survive a restart is what matters most: the agent session is a background command
 * **in the worker** (lib/worker-commands.ts), and its stream is read from there by cursor.
 */

export const TASK_STATES = ["queued", "running", "in-review", "done", "failed"] as const
export type TaskState = (typeof TASK_STATES)[number]
export type TaskPendingAction = "accepting" | "dropping" | "replying"

/**
 * The tag that puts a worker in a project's **task pool**. Every worker a task spawns carries it,
 * and a worker a human is using never does — so it is never requisitioned. Tagging one by hand is
 * giving it to the pool.
 */
export const TASK_POOL_TAG = "task"

const WORKER_READY_TIMEOUT_MS = 30 * 60 * 1000
const WORKER_READY_POLL_MS = 3_000
const SESSION_TIMEOUT_MS = 6 * 60 * 60 * 1000
/** A read path pulls a live interactive stream at most this often per task. */
const LIVE_INGEST_MIN_INTERVAL_MS = 10_000

/**
 * When each task's stream was last pulled by a read — its own clock, not `lastRefreshedAt`.
 * Every read stamps that one, so throttling on it meant a client polling the task faster than the
 * throttle (a project list every 5 s) starved ingestion for good, and an interactive session —
 * whose hand-back is only visible in its stream — stayed `running` for ever. In memory: losing it
 * on a restart costs one extra read.
 */
const lastLiveIngest = new Map<string, number>()

// ─── Pure helpers ─────────────────────────────────────────────────────────────

const PLACEHOLDER_TITLE_CHARS = 72

/** A name for a task nobody named: the prompt's first line worth reading, cut at a word. */
export function titleFromPrompt(prompt: string): string {
  const line = prompt
    .split("\n")
    .map((l) => l.trim().replace(/^(?:[-*+>]\s+|\d+[.)]\s+|#{1,6}\s+)/, "").trim())
    .find((l) => /[\p{L}\p{N}]/u.test(l))
  if (!line) return "New task"
  if (line.length <= PLACEHOLDER_TITLE_CHARS) return line
  const cut = line.slice(0, PLACEHOLDER_TITLE_CHARS)
  const space = cut.lastIndexOf(" ")
  return `${(space > 24 ? cut.slice(0, space) : cut).replace(/[\s.,;:!?-]+$/, "")}…`
}

/** Not the task's title: a pool machine outlives the task that created it. */
export function taskWorkerName(taskId: string): string {
  return `task-${taskId.slice(0, 6)}`
}

/** The label of a recycled worker's reset — one recorded command per repository. */
export const WORKSPACE_RESET_LABEL = "Workspace reset"

/**
 * Put a **recycled** worker's checkout back where a fresh clone would have left it, before the
 * next task's session opens on it: on its starting branch, at the remote's tip, with what the
 * previous task left behind thrown away. Lite's own step, with no Cloud equivalent — a Cloud
 * task gets a sandbox of its own and never inherits one.
 *
 * Not a branch of the platform's (RFC 0056): the branch checked out is the one the clone would
 * have checked out — `start` is the task's base branch, else the repository's configured one —
 * and the agent creates its own from there, if it wants one. `checkout -B` re-points that local
 * branch at `origin/<start>`: a commit the previous agent made on it and never pushed is exactly
 * a leftover. Its own branches stay in the repository, unreachable from the checkout and harmless.
 *
 * Three details, each paid for by a real run:
 *  - what is discarded is **printed first**, so "What ran" says what was lost;
 *  - `clean -fd`, never `-x`: ignored files (`node_modules`, caches) are what recycling is for;
 *  - resolving "no start asked for" asks the remote when `refs/remotes/origin/HEAD` is absent (a
 *    --single-branch clone, a remote added by hand), and `|| true` is load-bearing — under
 *    `set -e -o pipefail` a failing pipeline in a command substitution ends the script in exactly
 *    the case each fallback is written for. Last resort: the branch already checked out.
 *
 * No repository at `cwd` (a project without one — a task needs none) is not a failure: there is
 * nothing to reset, and the step says so. The previous task's files in `/workspace` stay.
 */
export function workspaceResetScript(start: string | null): string {
  const base = start
    ? `base=${shellQuote(start)}`
    : `base=$(git symbolic-ref --short refs/remotes/origin/HEAD 2>/dev/null | sed 's|^origin/||' || true)
if [ -z "$base" ]; then
  base=$(git ls-remote --symref origin HEAD 2>/dev/null | awk '$1=="ref:"{sub("refs/heads/","",$2); print $2; exit}' || true)
fi
base=\${base:-$(git rev-parse --abbrev-ref HEAD)}`
  // An if/else rather than an early `exit 0`: the command runs under `bash -lc`, and `exit` in a
  // login shell runs `~/.bash_logout` — whose last test fails on Ubuntu images and turns the
  // step's exit status to 1 (found on a real run).
  return `set -euo pipefail
if ! git rev-parse --is-inside-work-tree >/dev/null 2>&1; then
  echo "No git repository in $PWD — nothing to reset; what the previous task left here stays."
else
${base}
dirty=$(git status --porcelain 2>/dev/null || true)
was=$(git rev-parse --abbrev-ref HEAD 2>/dev/null || true)
if [ -n "$dirty" ]; then
  echo "Recycled worker — discarding leftovers from the previous task (on $was):"
  printf '%s\\n' "$dirty"
fi
git reset --hard --quiet
git clean -fd --quiet
git fetch origin "$base" --quiet
git checkout --quiet -B "$base" "origin/$base"
echo "On $base at $(git rev-parse --short HEAD), as a fresh clone would be."
fi`
}

/** Why a recycled worker's checkout could not be reset, in terms of what the reader can do about it. */
export function workspaceResetError(start: string | null, cwd: string, gitOutput: string): string {
  const tail = gitOutput.slice(-500)
  if (/couldn't find remote ref|not found in upstream|no such ref|invalid reference/i.test(gitOutput)) {
    return `The base branch of this task${start ? ` ("${start}")` : ""} does not exist on the remote of ${cwd}. Pick an existing base branch. (git said: ${tail})`
  }
  if (/could not read from remote|permission denied|authentication failed/i.test(gitOutput)) {
    return `The repository in ${cwd} could not be reached to start this task from its remote — the worker has no credentials for it. Check the SSH key in Settings. (git said: ${tail})`
  }
  return `Could not reset the recycled worker's checkout in ${cwd} for this task: ${tail}`
}


/** `--model <id>`, unless the command already names one. */
export function applyModel(command: string, model?: string | null): string {
  if (!model?.trim() || /--model\b/.test(command)) return command
  return `${command} --model ${shellQuote(model.trim())}`
}

/**
 * The command that runs the session — the harness's (`taskHarness`): its agent app's runner. One-shot: the prompt goes through a heredoc whose
 * delimiter carries the task id. Interactive: nothing is piped — the turn is written into the live
 * stdin.
 */
export function sessionCommand(taskId: string, prompt: string, agentCommand: string, protocol: AgentProtocol = "none", model?: string | null): string {
  const bin = applyModel(agentCommand.trim(), model)
  if (isInteractive(protocol)) return bin
  const delimiter = `SPUNTO_TASK_${taskId.toUpperCase()}`
  return `cat <<'${delimiter}' | ${bin}\n${prompt}\n${delimiter}\n`
}

/**
 * The standing instruction every delegated agent gets (Lite has no org to write its own).
 *
 * A fact, not a git procedure (RFC 0056): Lite creates no branch and asks for none — whether the
 * work goes on a branch, and what it is called, is the agent's call. What the agent cannot know
 * from inside the container is what becomes of it: Cloud deletes the sandbox, Lite hands the
 * worker to the next task and resets its checkout (`workspaceResetScript`) — anything that never
 * left is gone either way.
 */
export const DEFAULT_AGENT_INSTRUCTIONS =
  "This worker goes to another task once this one is accepted or dropped, and its checkout is reset then: anything worth keeping has to leave it before then (for code: commit it on a branch you name, and push it)."

/**
 * The opening turn: the user's prompt, then the facts the agent cannot deduce from the container
 * (where the session runs, what the checkout started from — no branch among them: Lite creates
 * none), the standing instruction, the project's own, and where the attached files landed.
 * Follow-ups carry none of it — the session already has it.
 */
export function sessionPrompt(input: {
  prompt: string
  /** Where the session starts — the project's first repository, else `/workspace`. */
  cwd: string
  baseBranch: string | null
  projectInstructions?: string | null
  attachments?: string[]
}): string {
  return [
    input.prompt,
    "",
    "---",
    `Spunto context: you are running in a disposable worker, in \`${input.cwd}\`` +
      `${input.baseBranch ? `, starting from \`${input.baseBranch}\`` : ""}.`,
    DEFAULT_AGENT_INSTRUCTIONS,
    ...(input.projectInstructions?.trim() ? [input.projectInstructions.trim()] : []),
    attachments.attachmentPreamble(input.attachments ?? []),
  ]
    .join("\n")
    .trimEnd()
}

/**
 * The state machine, as a pure function of the session's status. There is deliberately no path
 * to `done`: that means "someone decided this is good", and no exit code carries that.
 */
export function deriveState(session: { status: string } | null): TaskState {
  if (!session) return "queued"
  if (session.status === "running") return "running"
  if (session.status !== "succeeded") return "failed"
  return "in-review"
}

export function isLive(state: string): boolean {
  return state === "queued" || state === "running" || state === "in-review"
}

// ─── Serialization ────────────────────────────────────────────────────────────

/**
 * The task's machine, a second axis next to its state (Cloud #391) — derived from the worker at
 * each read, never written: a parked task still has something to judge, so it stays `in-review`.
 *
 * | `machine`  | worker |
 * |---|---|
 * | `starting` | provisioning / building / starting |
 * | `awake`    | ready |
 * | `parked`   | stopped, or down on its own (a crash, the computer restarting): disk kept, woken by a reply, Accept, Drop or Wake |
 * | `lost`     | deleted, or its setup failed |
 * | `null`     | no worker yet, or the task is over |
 */
export type TaskMachine = "starting" | "awake" | "parked" | "lost"

export function deriveTaskMachine(task: Pick<Task, "state" | "workerId">, worker: Pick<Worker, "state" | "setupStatus"> | null | undefined): TaskMachine | null {
  if (!isLive(task.state)) return null
  if (!task.workerId) return task.state === "queued" ? null : "lost"
  if (!worker) return "lost"
  switch (worker.state) {
    case "ready":
      return "awake"
    case "provisioning":
    case "building":
    case "starting":
      return "starting"
    case "stopped":
      return "parked"
    case "error":
      return worker.setupStatus?.phase === "error" ? "lost" : "parked"
    default:
      return "lost"
  }
}

/** The row minus its bookkeeping (cursors, clocks) — what the API returns — plus its machine. */
export function serializeTask(row: Task) {
  const out: Partial<Task> = { ...row }
  delete out.lastRefreshedAt
  delete out.eventsOffset
  delete out.eventsSeq
  delete out.eventsCommandId
  const worker = row.workerId ? getWorkerRow(row.workerId) : null
  const machine = deriveTaskMachine(row, worker)
  return {
    ...(out as Omit<Task, "lastRefreshedAt" | "eventsOffset" | "eventsSeq" | "eventsCommandId">),
    machine,
    // A delayed park means something only while the task is in review with its machine up: a
    // deadline left on a row that moved on (an Accept landing, the container stopped by hand) is
    // never a countdown to show — and the floor would not act on it either (`parkDueTasks`).
    parkAt: row.state === "in-review" && machine === "awake" ? row.parkAt : null,
    // The question the agent waits on, if any — the first it asked (Cloud #856). Only a running
    // task's agent can be waiting: one in review has handed back.
    pendingQuestion: row.state === "running" ? events.waitingQuestions(row.id)[0] ?? null : null,
    subtaskCount: subtaskCount(row.id),
  }
}

/**
 * The detail view adds whether a follow-up can resume the session (a session id was captured) —
 * and, on a failed task, whether a reply can still pick it back up (`reopenBlocker`).
 */
export function serializeTaskDetail(row: Task) {
  const blocker = row.state === "failed" ? reopenBlocker(row, row.workerId ? getWorkerRow(row.workerId) : null, getProjectRow(row.projectId)) : null
  return {
    ...serializeTask(row),
    retryBlocker: row.state === "failed" ? retryBlocker(row) : null,
    canResume: events.latestSessionId(row.id) !== null,
    canReopen: row.state === "failed" && blocker === null,
    reopenBlocker: blocker,
    parent: parentSummary(row),
  }
}

/** A task as the API returns it (`serializeTask`, `serializeTaskDetail`). */
export type SerializedTask = ReturnType<typeof serializeTask>
export type SerializedTaskDetail = ReturnType<typeof serializeTaskDetail>

// ─── Create ───────────────────────────────────────────────────────────────────

export class TaskActionError extends Error {
  constructor(
    message: string,
    readonly status: 400 | 404 | 409,
  ) {
    super(message)
  }
}

export function createTask(projectId: string, input: CreateTaskInput): Task {
  const project = getProjectRow(projectId)
  if (!project) throw new TaskActionError("Project not found", 404)
  const parentTaskId = input.parentTaskId ? subtaskParent(input.parentTaskId).id : null
  // The harness, then what it runs: a model id and a parameter only mean something to their app.
  let agentAppId: string
  let model: string | null
  let agentOptions: Record<string, string>
  try {
    agentAppId = resolveTaskAgentApp(project, input.agentAppId)
    // The project's default model is per app: the one of the harness this task runs under.
    model = input.model?.trim() || project.taskAgentModels[agentAppId] || null
    agentOptions = resolveAgentOptions(agentAppId, model, input.agentOptions)
  } catch (err) {
    if (err instanceof AgentAppChoiceError) throw new TaskActionError(err.message, 400)
    throw err
  }
  const id = newId()
  const now = new Date()
  const given = input.title?.trim()
  const title = given || titleFromPrompt(input.prompt)
  const row: Task = {
    id,
    projectId,
    title,
    autoTitle: !given,
    prompt: input.prompt,
    // What the worker is cloned from — or, recycled, reset to. Not a branch of the task's own.
    // Without a repository nothing is cloned, so a base branch would be a promise nobody keeps.
    baseBranch: project.repositories.length > 0 ? input.baseBranch?.trim() || null : null,
    // RFC 0056: Lite creates no branch. Whether there is one, and its name, is the agent's call.
    branch: null,
    // Resolved once, here: a follow-up resumes the same session, and switching models — or
    // harnesses — mid-way because the project's default moved would be a surprise, not a setting.
    model,
    agentAppId,
    agentOptions: Object.keys(agentOptions).length ? agentOptions : null,
    workerId: null,
    commandId: null,
    sessionProtocol: null,
    state: "queued",
    error: null,
    pendingAction: null,
    pendingSince: null,
    parkAt: null,
    onHoldAt: null,
    lastRefreshedAt: null,
    lastActivityAt: now,
    eventsCommandId: null,
    eventsOffset: 0,
    eventsSeq: 0,
    createdAt: now,
    startedAt: null,
    completedAt: null,
    links: input.links ?? [],
    metadata: input.metadata ?? {},
    parentTaskId,
    parentSignalKey: null,
  }
  db.insert(tasks).values(row).run()
  emitTaskState(row, "queued")
  // Stored now so they travel with the job: the worker they go into does not exist yet.
  const files = attachments.storeFiles(id, null, "user", input.files ?? [])
  void runJob(id, "run", () => runTask(id, files.map((f) => f.id)), (error) => failTask(id, error))
  return row
}

// ─── Sub-tasks (docs/taches.md § « Sous-tâches », Cloud #810, #817) ────────────

/** How deep a family goes — a sub-task of a sub-task of a sub-task, and no further. */
export const MAX_SUBTASK_DEPTH = 3
/** How many sub-tasks one task may delegate. */
export const MAX_SUBTASKS_PER_TASK = 20

/**
 * The task a new one is attached under, or a 400 saying why it cannot be: it must exist, not be
 * too deep, and not already carry its share of sub-tasks. Any project: Lite is one organization.
 */
function subtaskParent(parentTaskId: string): Task {
  const parent = getRawTask(parentTaskId)
  if (!parent) throw new TaskActionError("Parent task not found", 400)
  // Its depth: how many parents it has above it. A family is shallow, so walking it is a few reads.
  let depth = 1
  for (let up = parent.parentTaskId; up && depth <= MAX_SUBTASK_DEPTH; depth++) {
    up = db.select({ parentTaskId: tasks.parentTaskId }).from(tasks).where(eq(tasks.id, up)).get()?.parentTaskId ?? null
  }
  if (depth > MAX_SUBTASK_DEPTH) throw new TaskActionError(`Sub-tasks go ${MAX_SUBTASK_DEPTH} levels deep at most`, 400)
  const n = Number(db.select({ n: sql<number>`count(*)` }).from(tasks).where(eq(tasks.parentTaskId, parentTaskId)).get()?.n ?? 0)
  if (n >= MAX_SUBTASKS_PER_TASK) throw new TaskActionError(`A task has ${MAX_SUBTASKS_PER_TASK} sub-tasks at most`, 400)
  return parent
}

/** How many sub-tasks a task delegated — drawn as a count on its row. */
function subtaskCount(taskId: string): number {
  return Number(db.select({ n: sql<number>`count(*)` }).from(tasks).where(eq(tasks.parentTaskId, taskId)).get()?.n ?? 0)
}

/** The parent of a task, as its detail links back up to it. */
function parentSummary(row: Task): { id: string; projectId: string; title: string; state: string } | null {
  if (!row.parentTaskId) return null
  return (
    db
      .select({ id: tasks.id, projectId: tasks.projectId, title: tasks.title, state: tasks.state })
      .from(tasks)
      .where(eq(tasks.id, row.parentTaskId))
      .get() ?? null
  )
}

/**
 * The last messages a task's agent wrote — what it has to say about its work, newest last. Its
 * own, not a subagent's (`parentCallId`): those are reports to the agent, not to whoever asks.
 */
export function lastAgentMessages(taskId: string, count: number): string[] {
  return db
    .select({ payload: taskEvents.payload })
    .from(taskEvents)
    .where(
      and(
        eq(taskEvents.taskId, taskId),
        eq(taskEvents.type, "message"),
        sql`json_extract(${taskEvents.payload}, '$.role') = 'assistant'`,
        sql`json_extract(${taskEvents.payload}, '$.parentCallId') IS NULL`,
      ),
    )
    .orderBy(desc(taskEvents.seq))
    .limit(count)
    .all()
    .map((r) => String(r.payload.text ?? ""))
    .filter(Boolean)
    .reverse()
}

/** What a parent hears about: a sub-task handing back (its report is in), or failing (nothing more is coming). */
export type HandBack = "in-review" | "failed"

/** Marks the turn on the parent's timeline as the platform's, not a human's. */
export const SUBTASK_SIGNAL_MARKER = "subtask-signal"

/** How much of the sub-task's report goes into the message — enough to triage, `get_subtask` for the rest. */
const SIGNAL_EXCERPT_CHARS = 800

/**
 * A sub-task just handed back or failed: tell its parent's session, rather than have it poll.
 * Called on the transition itself, so never for the parent's own moves — a task only ever tells
 * the one above it, and a family is a tree: no loop to close.
 *
 * **Once per passage.** The claim is a conditional write of `parent_signal_key`, keyed on the turn
 * the sub-task is answering (the seq of its last human — or parent — turn): two reads deriving the
 * same transition at once send one message, and the next round trip sends its own. Best effort, in
 * the background — a parent not told is a parent that polls, never a failed refresh.
 */
export function signalParent(child: Pick<Task, "id" | "parentTaskId" | "startedAt">, state: HandBack): void {
  if (!child.parentTaskId) return
  try {
    const turn = db
      .select({ seq: sql<number | null>`max(${taskEvents.seq})` })
      .from(taskEvents)
      .where(and(eq(taskEvents.taskId, child.id), eq(taskEvents.type, "message"), sql`json_extract(${taskEvents.payload}, '$.role') = 'user'`))
      .get()
    const key = `${state}:${turn?.seq ?? 0}:${child.startedAt?.getTime() ?? ""}`
    const { changes } = db
      .update(tasks)
      .set({ parentSignalKey: key })
      .where(and(eq(tasks.id, child.id), or(isNull(tasks.parentSignalKey), ne(tasks.parentSignalKey, key))))
      .run()
    if (changes === 0) return
    void tellParent(child.id, child.parentTaskId, state)
  } catch (err) {
    console.warn(`[task:${child.id}] could not signal parent ${child.parentTaskId}: ${(err as Error)?.message ?? err}`)
  }
}

/**
 * A task just changed state: tell Spunto Cloud through the Lite Connect tunnel — a push
 * notification on the member's phone for `in-review` / `failed`, and its Live Activity for every
 * state (docs/lite-connect.md § « Événements »). Called on the transition itself, after the
 * conditional write that made it — so once per passage, never on a mere refresh — and not for the
 * member's own moves that are not news (a Drop, a failed task picked back up). Dropped when the
 * tunnel is not online: a notification is not worth a queue. Best effort, never in the way of the
 * transition. Its progress and the machine's summary are services/lite-events.ts's.
 */
export function emitTaskState(task: Pick<Task, "id" | "projectId" | "title" | "error" | "startedAt">, state: TaskState): void {
  const tunnel = liteTunnel()
  if (!tunnel || tunnel.status().state !== "online") return
  try {
    // What the agent last said, for a task that stopped — or why it failed, if it said nothing.
    const stopped = state === "in-review" || state === "failed" || state === "done"
    const said = stopped ? (lastAgentMessages(task.id, 1)[0] ?? (state === "failed" ? task.error : null)) : null
    const lastMessage = eventText(said)
    tunnel.emit({
      type: "event",
      event: "task.state",
      taskId: task.id,
      projectId: task.projectId,
      state,
      title: task.title,
      ...(lastMessage ? { lastMessage } : {}),
      ...(task.startedAt ? { startedAt: task.startedAt.toISOString() } : {}),
      at: new Date().toISOString(),
    })
  } catch (err) {
    console.warn(`[task:${task.id}] could not emit task.state: ${(err as Error)?.message ?? err}`)
  }
}

/** The message a parent's session reads — said by the platform, with what to call next. */
export function subtaskSignalText(child: Pick<Task, "id" | "title" | "error">, state: HandBack, report: string | null): string {
  const clip = (text: string) => (text.length > SIGNAL_EXCERPT_CHARS ? `${text.slice(0, SIGNAL_EXCERPT_CHARS).trimEnd()}…` : text)
  const quote = (text: string) => clip(text.trim()).split("\n").map((l) => `> ${l}`).join("\n")
  const head = `[Spunto] Sub-task ${child.id} « ${child.title} » `
  if (state === "in-review") {
    return [
      `${head}is now in-review: its agent finished its turn and handed back.`,
      report ? `Its last message (excerpt):\n${quote(report)}` : "It wrote no message.",
      "Read its full report with `get_subtask`, then `validate_subtask` to accept it, `message_subtask` to answer it, or `cancel_subtask` to drop it.",
    ].join("\n\n")
  }
  return [
    `${head}failed${child.error ? `: ${clip(child.error)}` : "."}`,
    report ? `Its last message (excerpt):\n${quote(report)}` : null,
    "Nothing more will come from it on its own. `get_subtask` to read what it did, `retry_subtask` if it never got going, `message_subtask` to pick its conversation back up.",
  ]
    .filter(Boolean)
    .join("\n\n")
}

/** Lite's stand-in for Cloud's `task.signal-parent` job: a few tries while the parent is busy with another reply. */
const SIGNAL_ATTEMPTS = 5
const SIGNAL_RETRY_MS = 3_000

async function tellParent(childId: string, parentTaskId: string, state: HandBack): Promise<void> {
  for (let attempt = 1; attempt <= SIGNAL_ATTEMPTS; attempt++) {
    const [child, parent] = [getRawTask(childId), getRawTask(parentTaskId)]
    if (!child || !parent) return console.log(`[task:${childId}] signal to parent: parent or sub-task gone — skipping`)
    // A parent that is over is not woken by its children: answering it would reopen it, which is a
    // human's call. Still queued: no session yet.
    if (parent.state === "done" || parent.state === "failed" || parent.state === "queued") {
      return console.log(`[task:${childId}] signal to parent ${parent.id}: the parent is ${parent.state} — not sent`)
    }
    const report = lastAgentMessages(child.id, 1)[0] ?? null
    const marker = { auto: SUBTASK_SIGNAL_MARKER, subtask: { id: child.id, title: child.title, state } }
    try {
      await followUpTask(parent.id, subtaskSignalText(child, state, report), [], marker)
      return console.log(`[task:${childId}] parent ${parent.id} told: ${state}`)
    } catch (err) {
      // Another reply on its way to the parent (a sibling's signal, a human): try again once it is in.
      const busy = err instanceof TaskActionError && err.status === 409
      if (!busy || attempt === SIGNAL_ATTEMPTS) {
        return console.log(`[task:${childId}] signal to parent ${parent.id}: not sent — ${(err as Error)?.message ?? err}`)
      }
      await new Promise((r) => setTimeout(r, SIGNAL_RETRY_MS))
    }
  }
}

/**
 * Run one of a task's jobs in the background. Lite's stand-in for Cloud's durable jobs: the
 * request answers straight away, the work goes on in this process, and a failure lands on the
 * task instead of in a log nobody reads.
 */
async function runJob(taskId: string, kind: string, work: () => Promise<void>, onFailure: (error: string) => void): Promise<void> {
  try {
    await work()
  } catch (err) {
    const message = (err as Error)?.message ?? String(err)
    console.error(`[task:${taskId}] ${kind} failed: ${message}`)
    try {
      onFailure(message)
    } catch (e) {
      console.error(`[task:${taskId}] could not record the failure: ${e}`)
    }
  }
}

export function getRawTask(id: string): Task | undefined {
  return db.select().from(tasks).where(eq(tasks.id, id)).get()
}

function failTask(taskId: string, error: string, opts: { signalParent?: boolean; dropped?: boolean } = {}): void {
  const before = getRawTask(taskId)
  const now = new Date()
  db.update(tasks)
    .set({ state: "failed", error: error.slice(0, 2000), completedAt: now, lastActivityAt: now })
    .where(eq(tasks.id, taskId))
    .run()
  releaseWorker(taskId)
  // Dropped by its parent's own session (`cancel_subtask`): the parent knows, it is not told.
  if (before && before.state !== "failed" && opts.signalParent !== false) signalParent(before, "failed")
  // A Drop is someone's own move, not news for their phone.
  if (before && before.state !== "failed" && !opts.dropped) emitTaskState({ ...before, error }, "failed")
}

function projectOf(task: Task): Project {
  const project = getProjectRow(task.projectId)
  if (!project) throw new Error(`Project ${task.projectId} not found`)
  return project
}

function repoPaths(project: Project): string[] {
  const paths = project.repositories.map((r) => `/workspace/${r.workspacePath}`)
  return paths.length > 0 ? paths : ["/workspace"]
}

/** Each repository's checkout and the branch a fresh clone of it starts on (null = the remote's default). */
function repoCheckouts(project: Project, baseBranch: string | null): { cwd: string; start: string | null }[] {
  const repos = project.repositories.map((r) => ({ cwd: `/workspace/${r.workspacePath}`, start: baseBranch || r.branch?.trim() || null }))
  return repos.length > 0 ? repos : [{ cwd: "/workspace", start: null }]
}

// ─── The run: allocate, launch ────────────────────────────────────────────────

async function runTask(taskId: string, fileIds: string[]): Promise<void> {
  const task = getRawTask(taskId)
  if (!task || task.state !== "queued") return
  const project = projectOf(task)
  // Before a machine is allocated: the project may have dropped this task's harness since, and its
  // image may no longer carry the runner's SDK.
  const blocked = taskAgentAppBlocker(task, project)
  if (blocked) throw new Error(blocked)

  let workerId: string
  let recycled: boolean
  if (task.workerId) {
    // Restarted after Lite went down mid-run (`resumeInterruptedRuns`): the machine was already
    // chosen, and may have gone down with the computer. Recycled = it existed before the task.
    workerId = task.workerId
    const worker = getWorkerRow(workerId)
    if (!worker) throw new Error(`The worker this task was being prepared on (${workerId}) no longer exists — delegate it again.`)
    recycled = worker.createdAt.getTime() < task.createdAt.getTime()
    // The restart may have landed between the launch and the line that records it: the session
    // then runs already, and starting a second one in the same worker is the one thing not to do.
    const launched = commands.findTaskCommand(task.id, "Agent session")
    if (launched) {
      const { changes } = db
        .update(tasks)
        .set({ commandId: launched.id, state: "running", startedAt: launched.createdAt, lastActivityAt: new Date() })
        .where(and(eq(tasks.id, task.id), eq(tasks.state, "queued")))
        .run()
      if (changes > 0) emitTaskState({ ...task, startedAt: launched.createdAt }, "running")
      console.log(`[task:${task.id}] its session ${launched.id} was already launched — adopted`)
      return
    }
    console.log(`[task:${task.id}] resuming its run on worker ${workerId}`)
    await wakeWorker(workerId, "run resumed")
  } else {
    ;({ workerId, recycled } = await allocateWorker(task))
    console.log(`[task:${task.id}] worker ${workerId} allocated (${recycled ? "recycled" : "fresh"}) — waiting for ready`)
    await waitForWorkerReady(workerId)
  }
  // Dropped while its machine was being built: nothing more to do, and nothing to start.
  if (getRawTask(taskId)?.state !== "queued") return

  // No git for the task itself (RFC 0056): a fresh worker opens on the checkout as its setup
  // cloned it, and the agent branches if, and as, it sees fit. A project without a repository
  // simply works in `/workspace`. Only a *recycled* worker is touched — put back where a fresh
  // clone would be, so the next task never starts on the previous one's branch or leftovers.
  if (recycled) {
    const checkouts = repoCheckouts(project, task.baseBranch)
    for (const { cwd, start } of checkouts) {
      const result = await commands.runTaskCommand(task.id, workerId, {
        command: workspaceResetScript(start),
        cwd,
        timeoutMs: 120_000,
        label: checkouts.length > 1 ? `${WORKSPACE_RESET_LABEL} (${cwd})` : WORKSPACE_RESET_LABEL,
      })
      if (result.status !== "succeeded") {
        throw new Error(workspaceResetError(start, cwd, (result.stderr || result.stdout || "").trim()))
      }
    }
  }
  const cwd = repoPaths(project)[0]

  const harness = await taskHarness(task)
  const protocol = harness.protocol
  // The dialect is written before the launch, not with the command id: a restart between the two
  // adopts the session (`findTaskCommand` above) and must read it in the dialect it was started in.
  db.update(tasks).set({ sessionProtocol: protocol }).where(and(eq(tasks.id, task.id), eq(tasks.state, "queued"))).run()
  const files = attachments.attachmentsByIds(task.id, fileIds)
  const attachmentPaths = await attachments.materialize(workerId, task.id, files)
  const prompt = sessionPrompt({
    prompt: task.prompt,
    cwd,
    baseBranch: task.baseBranch,
    projectInstructions: project.taskAgentInstructions,
    attachments: attachmentPaths,
  })
  // The timeline records the human's bare request; the harness is fed the prompt + preamble.
  const session = await startAgentSession(
    task.id,
    workerId,
    protocol,
    prompt,
    task.prompt,
    {
      command: sessionCommand(task.id, prompt, harness.command, protocol, task.model),
      cwd,
      env: sessionEnv(task, harness),
      timeoutMs: SESSION_TIMEOUT_MS,
      label: "Agent session",
    },
    files.map(attachments.serializeFile),
  )

  const startedAt = new Date()
  // Guarded on `queued`: a Drop that landed during the launch wins, and its kill finds the row.
  const { changes } = db
    .update(tasks)
    .set({ commandId: session.id, state: "running", startedAt, lastActivityAt: startedAt })
    .where(and(eq(tasks.id, task.id), eq(tasks.state, "queued")))
    .run()
  if (changes === 0) await commands.cancelTaskCommand(session).catch(() => {})
  else {
    console.log(`[task:${task.id}] agent session ${session.id} started in ${cwd}`)
    emitTaskState({ ...task, startedAt }, "running")
    await askSessionTitle(task, session, protocol, task.prompt)
  }
}

/**
 * Ask a freshly started session to name its conversation, while the platform is still the one
 * naming this task. Claude Code stopped doing it unprompted on a stream-json session
 * (`sessionTitleRequestLine`), so the question is put right behind the turn it should be about;
 * the answer comes back on stdout and is ingested like any other line. Best effort: a task
 * without a name keeps its placeholder.
 */
async function askSessionTitle(task: Task, session: TaskCommand, protocol: AgentProtocol, description: string): Promise<void> {
  if (!task.autoTitle) return
  const line = sessionTitleRequestLine(protocol, session.id, description)
  if (!line) return
  await commands.writeTaskStdin(session, line).catch((err) => console.warn(`[task:${task.id}] session title request failed: ${err}`))
}

/**
 * Launch a harness and hand it the human's turn through whichever door its protocol reads: a
 * heredoc already baked into the command (one-shot), or the live stdin written right after.
 * `stdinText` is what the harness reads; `recordedText` is what the timeline shows.
 */
async function startAgentSession(
  taskId: string,
  workerId: string,
  protocol: AgentProtocol,
  stdinText: string,
  recordedText: string,
  input: Omit<commands.RunInput, "stdin">,
  recordedFiles: StoredFile[] = [],
  marker: Record<string, unknown> = {},
): Promise<TaskCommand> {
  const session = await commands.startTaskCommand(taskId, workerId, { ...input, stdin: isInteractive(protocol) })
  recordUserTurn(taskId, session.id, protocol, recordedText, recordedFiles, marker)
  if (isInteractive(protocol)) await commands.writeTaskStdin(session, userTurnLine(protocol, stdinText))
  return session
}

/** Put what the human said into the timeline — a harness does not echo its stdin. */
function recordUserTurn(
  taskId: string,
  commandId: string,
  protocol: AgentProtocol,
  text: string,
  files: StoredFile[] = [],
  marker: Record<string, unknown> = {},
): void {
  if (protocol === "none") return
  try {
    events.appendPlatformEvent(taskId, commandId, "message", { role: "user", text, ...marker, ...(files.length > 0 ? { files } : {}) })
  } catch (err) {
    console.warn(`[task:${taskId}] could not record the user's turn: ${err}`)
  }
}

/**
 * A worker for the task: a free one from the project's pool if there is one (started if it was
 * parked — seconds, against an image build and a clone), else a fresh one, tagged into the pool.
 * Either way `tasks.workerId` is written here, under the pool lock (see `withPoolLock`).
 */
async function allocateWorker(task: Task): Promise<{ workerId: string; recycled: boolean }> {
  const free = await findFreePoolWorker(task.projectId, task.id)
  if (free) return { workerId: free, recycled: true }
  const worker = spawnWorker(task.projectId, taskWorkerName(task.id), task.baseBranch ?? undefined)
  setWorkerTags(worker.id, [TASK_POOL_TAG])
  db.update(tasks).set({ workerId: worker.id }).where(eq(tasks.id, task.id)).run()
  return { workerId: worker.id, recycled: false }
}

/** Live tasks holding a worker — the one thing that makes a pool machine busy. */
function heldByLiveTask(workerId: string, except?: string): boolean {
  return db
    .select({ id: tasks.id })
    .from(tasks)
    .where(and(eq(tasks.workerId, workerId), inArray(tasks.state, ["queued", "running", "in-review"])))
    .all()
    .some((t) => t.id !== except)
}

/**
 * Another task at work in this machine right now — running, starting, or about to wake it (an
 * action in flight). What a park must not stop under its feet: a failed task picked back up keeps
 * the machine it ran on even if the pool gave it to another task meanwhile (`reopenBlocker`), so
 * two conversations can share one.
 */
function workedOnByAnother(workerId: string, taskId: string): boolean {
  return db
    .select({ id: tasks.id, state: tasks.state, pendingAction: tasks.pendingAction })
    .from(tasks)
    .where(and(eq(tasks.workerId, workerId), inArray(tasks.state, ["queued", "running", "in-review"])))
    .all()
    .some((t) => t.id !== taskId && (t.state !== "in-review" || t.pendingAction !== null))
}

/** Built from an older project config than the current one (what the worker card's Rebuild says). */
function isOutdated(worker: Pick<Worker, "projectVersion">, project: Pick<Project, "currentVersion"> | undefined): boolean {
  return !!project && worker.projectVersion < project.currentVersion
}

/**
 * "Free" = tagged `task`, and held by no task that is queued, running **or in review**: a task
 * owns its machine until it is terminal, or the next task's reset (`workspaceResetScript`) would
 * wipe what is being reviewed. The holders are refreshed first — allocation needs the truth, not the last read.
 *
 * Up to date first, then awake before parked: each step down costs more before the session can
 * start (nothing, a restart, a rebuild). A machine built from an older config is rebuilt before
 * anything runs on it — the task was delegated against the project *as it is now* — which still
 * beats a spawn: the workspace volume, and the dependencies in it, survive a rebuild.
 *
 * The pick is claimed for `taskId` under the pool lock, so the release of the previous task
 * cannot park it under the new one's feet.
 */
export async function findFreePoolWorker(projectId: string, taskId: string): Promise<string | null> {
  const pool = db
    .select()
    .from(workers)
    .where(and(eq(workers.projectId, projectId), inArray(workers.state, ["ready", "stopped"])))
    .all()
    .filter((w) => (w.tags ?? []).includes(TASK_POOL_TAG))
  if (pool.length === 0) return null
  const poolIds = new Set(pool.map((w) => w.id))
  const holders = db
    .select()
    .from(tasks)
    .where(and(inArray(tasks.state, ["queued", "running", "in-review"]), isNotNull(tasks.workerId)))
    .all()
    .filter((t) => t.id !== taskId)
  const refreshed = await Promise.all(holders.map((t) => (poolIds.has(t.workerId!) ? refreshTask(t).catch(() => t) : Promise.resolve(t))))
  const busy = new Set(refreshed.filter((t) => isLive(t.state)).map((t) => t.workerId))
  const project = getProjectRow(projectId)
  const rank = (w: Worker) => (isOutdated(w, project) ? 2 : 0) + (w.state === "stopped" ? 1 : 0)
  const candidates = pool.filter((w) => !busy.has(w.id)).sort((a, b) => rank(a) - rank(b))

  for (const candidate of candidates) {
    const claimed = await withPoolLock(candidate.id, async () => {
      const worker = getWorkerRow(candidate.id)
      if (!worker || (worker.state !== "ready" && worker.state !== "stopped") || heldByLiveTask(worker.id, taskId)) return null
      db.update(tasks).set({ workerId: worker.id }).where(eq(tasks.id, taskId)).run()
      return worker
    })
    if (!claimed) continue
    if (isOutdated(claimed, project)) {
      console.log(`[tasks] pool worker ${claimed.id} was on an older project config — rebuilding before reuse`)
      await rebuildWorker(claimed.id)
    } else if (claimed.state === "stopped") {
      console.log(`[tasks] waking parked pool worker ${claimed.id} instead of spawning a new one`)
      await wakeWorker(claimed.id, "allocated")
    }
    return claimed.id
  }
  return null
}

/** Lite derives a worker's state on read, so waiting means reading. */
async function waitForWorkerReady(workerId: string): Promise<void> {
  const deadline = Date.now() + WORKER_READY_TIMEOUT_MS
  while (Date.now() < deadline) {
    const worker = await getWorkerLive(workerId)
    if (!worker) throw new Error(`Worker ${workerId} disappeared while starting`)
    if (worker.state === "ready") return
    if (worker.state === "error") {
      throw new Error(`Worker ${workerId} failed to start${worker.setupStatus?.error ? `: ${worker.setupStatus.error}` : worker.error ? `: ${worker.error}` : ""}`)
    }
    await new Promise((r) => setTimeout(r, WORKER_READY_POLL_MS))
  }
  throw new Error(`Worker ${workerId} did not become ready in time`)
}

/**
 * Serialise what moves a pool machine: a task taking it, the pool parking it once its task is
 * over, a Park or a wake. The decisions read different rows (`tasks.workerId` vs `workers.state`)
 * — Cloud takes an advisory lock in Postgres; Lite is one process, so a promise chain per worker
 * does it. It is also what keeps a wake from starting a container still on its way down.
 */
const poolLocks = new Map<string, Promise<unknown>>()

async function withPoolLock<T>(workerId: string, fn: () => Promise<T>): Promise<T> {
  const previous = poolLocks.get(workerId) ?? Promise.resolve()
  const run = previous.then(fn, fn)
  const tail = run.catch(() => {})
  poolLocks.set(workerId, tail)
  try {
    return await run
  } finally {
    if (poolLocks.get(workerId) === tail) poolLocks.delete(workerId)
  }
}

/**
 * Make sure a task's machine is up before running something in it — whoever, or whatever, put it
 * down: review mode `stop`, Park, a click on Stop, the computer restarting under it. The disk is
 * kept in every one of those cases, so it is started again; a container that is gone altogether
 * (pruned by hand) is rebuilt on the same volume. Only a worker whose *setup* failed is refused:
 * starting it again would fail the same way.
 */
async function wakeWorker(workerId: string, why: string): Promise<void> {
  await startParkedWorker(workerId, why)
  await waitForWorkerReady(workerId)
}

/** The first half of `wakeWorker`: start it if it is down, without waiting for it. */
async function startParkedWorker(workerId: string, why: string): Promise<void> {
  await withPoolLock(workerId, async () => {
    const worker = await getWorkerLive(workerId)
    if (!worker) throw new Error(`Worker ${workerId} no longer exists`)
    if (worker.state === "error" && worker.setupStatus?.phase === "error") {
      throw new Error(`Worker ${workerId} failed to set up${worker.setupStatus.error ? `: ${worker.setupStatus.error}` : ""} — rebuild it from its page, then try again`)
    }
    if (worker.state !== "stopped" && worker.state !== "error") return
    if (!worker.containerId) {
      console.log(`[worker ${workerId}] ${why}: its container is gone — rebuilding it on the same workspace`)
      await rebuildWorker(workerId)
      return
    }
    console.log(`[worker ${workerId}] ${why}: waking it`)
    await startWorker(workerId)
  })
}

/** `SPUNTO_TASK_*` + the project's secrets as they are *now* — the container's own env dates from its spawn. */
function taskCommandEnv(row: Task, sessionStatus?: string): Record<string, string> {
  let secrets: Record<string, string> = {}
  try {
    secrets = resolveSecretsForSpawn(row.projectId)
  } catch (err) {
    console.warn(`[task:${row.id}] could not resolve secrets: ${err}`)
  }
  return {
    ...secrets,
    // Last: the platform's variables are part of the contract, a same-named secret must not lie.
    SPUNTO_TASK_ID: row.id,
    SPUNTO_TASK_TITLE: row.title,
    // Only for a task Lite still branched (before RFC 0056); the agent names its own now —
    // a command reads it with `git branch --show-current`.
    ...(row.branch ? { SPUNTO_TASK_BRANCH: row.branch } : {}),
    SPUNTO_TASK_BASE_BRANCH: row.baseBranch ?? "",
    ...(row.model ? { SPUNTO_TASK_MODEL: row.model } : {}),
    SPUNTO_TASK_STATE: row.state,
    ...(sessionStatus ? { SPUNTO_TASK_SESSION_STATUS: sessionStatus } : {}),
    // What the caller attached (docs/taches.md § « Liens et métadonnées »), as JSON — only when
    // there is some, so a task without any reads exactly as before.
    ...(Object.keys(row.metadata ?? {}).length ? { SPUNTO_TASK_METADATA: JSON.stringify(row.metadata) } : {}),
    ...(row.links?.length ? { SPUNTO_TASK_LINKS: JSON.stringify(row.links) } : {}),
  }
}

/**
 * What a session's process gets on top of `taskCommandEnv`: its harness's (the runner's text and
 * the task's parameters), the token streaming switch, and its MCP servers (RFC 0049): the project's
 * through Lite's gateway, plus Lite's own `spunto-tasks` (sub-tasks, `task-subtasks-mcp.ts`).
 * The runner resolves each server's `path` on `SPUNTO_API_URL` and calls it with
 * `SPUNTO_WORKER_TOKEN` — here a token minted for this task, which only Lite accepts: the machine
 * never holds a vendor's token. Resolved at every session start, so a server connected since the
 * last turn is there at the next one. Best effort, like the secrets.
 */
function sessionEnv(row: Task, harness: Harness): Record<string, string> {
  let servers: AgentMcpServer[] = [SUBTASKS_MCP_SERVER]
  try {
    servers = [...taskMcpServers(row.projectId).filter((s) => s.name !== SUBTASKS_MCP_SERVER.name), SUBTASKS_MCP_SERVER]
  } catch (err) {
    console.warn(`[task:${row.id}] could not resolve MCP servers: ${err}`)
  }
  const mcp = { [MCP_ENV]: JSON.stringify(servers), SPUNTO_API_URL: internalUrl(), SPUNTO_WORKER_TOKEN: mintMcpGatewayToken(row.id, row.projectId) }
  // Every session streams the tokens of its messages (Cloud 0b31082b, no flag any more): a runner
  // then prints `message.delta` lines, folded into the draft the timeline shows while the agent
  // writes (`taskDraft`).
  return { ...taskCommandEnv(row), ...harness.env, ...mcp, [STREAM_ENV]: "1" }
}

/** Lite's own MCP server, in every session: delegating sub-tasks and following them (Cloud's `SUBTASKS_MCP_SERVER`). */
export const SUBTASKS_MCP_SERVER: AgentMcpServer = { name: "spunto-tasks", path: "/api/task-mcp" }

// ─── Read paths: derive, don't poll ───────────────────────────────────────────

export type TaskQuery = {
  states?: TaskState[]
  query?: string
  projectId?: string
  /** Only the tasks carrying every one of these pairs — an integration finding the task it created. */
  metadata?: Record<string, string>
  /**
   * Which side of « On hold » to list: false (the default) leaves the tasks set aside out, true
   * lists only them. A lookup by `metadata` keeps both sides unless it says.
   */
  onHold?: boolean
  /** Only the sub-tasks of this task — its family, on hold or not. */
  parentTaskId?: string
  limit?: number
  offset?: number
}

/**
 * `metadata` holds every pair — Cloud's `metadata @> {…}` (a GIN index there), one `json_extract`
 * per pair here. Keys were checked against `TASK_METADATA_KEY` by the route; the path still quotes
 * the key, since `.` and `-` are legal in one.
 */
function metadataContains(pairs: Record<string, string>) {
  return and(...Object.entries(pairs).map(([key, value]) => sql`json_extract(${tasks.metadata}, ${`$."${key}"`}) = ${value}`))
}

/**
 * Every task of the install, filtered and paged — what the agent cockpit reads. Only the returned
 * page's live rows are refreshed; the counts ignore the state filter on purpose (a filter you
 * cannot see out of is a trap).
 *
 * Ordered by state first, in the order the cockpit groups them (queued → running → in-review,
 * then failed and done), then most recently active first inside a state, like Cloud's
 * `listOrgTasks`. The state comes first because the page is a prefix of that order: sorted on
 * recency alone, a page of 40 full of finished tasks left older ones in review behind « Show more ».
 */
export async function listAllTasks(q: TaskQuery = {}) {
  const limit = Math.min(100, Math.max(1, q.limit ?? 40))
  const offset = Math.max(0, q.offset ?? 0)
  const filters = []
  if (q.projectId) filters.push(eq(tasks.projectId, q.projectId))
  if (q.metadata && Object.keys(q.metadata).length > 0) filters.push(metadataContains(q.metadata))
  if (q.parentTaskId) filters.push(eq(tasks.parentTaskId, q.parentTaskId))
  // `LIKE` is case-insensitive for ASCII in SQLite — what a search box needs. `%`/`_` are escaped.
  if (q.query?.trim()) {
    const pattern = `%${q.query.trim().replace(/[\\%_]/g, (c) => `\\${c}`)}%`
    filters.push(sql`${tasks.title} LIKE ${pattern} ESCAPE '\\'`)
  }
  // Counted under the same filters, whichever side is listed: what the « On hold » switch shows.
  const onHoldScope = and(...filters, ON_HOLD)
  const byMetadata = (!!q.metadata && Object.keys(q.metadata).length > 0) || !!q.parentTaskId
  const onHold = q.onHold ?? (byMetadata ? undefined : false)
  if (onHold !== undefined) filters.push(onHold ? ON_HOLD : NOT_ON_HOLD)
  const scoped = filters.length > 0 ? and(...filters) : undefined

  const counts = Object.fromEntries(TASK_STATES.map((s) => [s, 0])) as Record<TaskState, number>
  const countRows = db
    .select({ state: tasks.state, n: sql<number>`count(*)` })
    .from(tasks)
    .where(scoped)
    .groupBy(tasks.state)
    .all()
  for (const r of countRows) counts[r.state as TaskState] = Number(r.n)
  const total = q.states?.length ? q.states.reduce((sum, s) => sum + counts[s], 0) : Object.values(counts).reduce((a, b) => a + b, 0)
  const onHoldCount = Number(db.select({ n: sql<number>`count(*)` }).from(tasks).where(onHoldScope).get()?.n ?? 0)

  const where = q.states?.length ? (scoped ? and(scoped, inArray(tasks.state, q.states)) : inArray(tasks.state, q.states)) : scoped
  const rows = db
    .select({ task: tasks, projectName: projects.name })
    .from(tasks)
    .innerJoin(projects, eq(tasks.projectId, projects.id))
    .where(where)
    .orderBy(STATE_RANK, desc(tasks.lastActivityAt), desc(tasks.createdAt), tasks.id)
    .limit(limit)
    .offset(offset)
    .all()
  const page = await Promise.all(
    rows.map(async (r) => ({
      ...serializeTask(isLive(r.task.state) ? await refreshTask(r.task).catch(() => r.task) : r.task),
      projectName: r.projectName,
    })),
  )
  return { tasks: page, total, counts, onHoldCount }
}

/** A page of `listAllTasks`: the tasks (with their project's name), the total and the counts per state. */
export type TaskListPage = Awaited<ReturnType<typeof listAllTasks>>

/** A task's place in the cockpit's lifecycle order — the design system's `TASK_STATE_ORDER`. */
const STATE_RANK = sql`case ${tasks.state}
  when 'queued' then 0 when 'running' then 1 when 'in-review' then 2 when 'failed' then 3 else 4 end`

/**
 * On hold, as the lists read it: the flag *and* still in review. Everything that moves a task on
 * clears the flag, so the state is a belt to those braces — a task that left review somehow still
 * carrying it shows up where its state puts it, never hidden.
 */
const ON_HOLD = and(isNotNull(tasks.onHoldAt), eq(tasks.state, "in-review"))!
const NOT_ON_HOLD = or(isNull(tasks.onHoldAt), ne(tasks.state, "in-review"))!

export async function listProjectTasks(projectId: string, limit = 100, metadata?: Record<string, string>, onHold?: boolean): Promise<Task[]> {
  const byMetadata = !!metadata && Object.keys(metadata).length > 0
  const filters = [eq(tasks.projectId, projectId)]
  if (byMetadata) filters.push(metadataContains(metadata!)!)
  // A project's list leaves the tasks on hold out, like the cockpit's default view (they are found
  // again from there); a lookup by metadata keeps both sides unless it says.
  const side = onHold ?? (byMetadata ? undefined : false)
  if (side !== undefined) filters.push(side ? ON_HOLD : NOT_ON_HOLD)
  const rows = db
    .select()
    .from(tasks)
    .where(and(...filters))
    .orderBy(desc(tasks.lastActivityAt), desc(tasks.createdAt))
    .limit(Math.min(200, Math.max(1, limit)))
    .all()
  return Promise.all(rows.map((row) => (isLive(row.state) ? refreshTask(row).catch(() => row) : Promise.resolve(row))))
}

export async function getTask(taskId: string): Promise<Task | undefined> {
  const row = getRawTask(taskId)
  if (!row) return undefined
  return refreshTask(row).catch(() => row)
}

/**
 * Bring a task up to date from the one thing that knows: its agent session. `queued` belongs to
 * the run job, `done`/`failed` are terminal, and `in-review` only moves on a click — so only a
 * `running` task has anything to derive.
 */
async function refreshTask(row: Task): Promise<Task> {
  if (row.state !== "running") return row
  if (!row.workerId || !row.commandId) return row

  const protocol = protocolOf(row)

  // The machine before the session. A session is a process in that container, and its command is
  // only reconciled against a `ready` worker — so a container that went down under a running agent
  // left the task `running` for ever (Cloud #391). Cloud fails the task there; Lite runs on
  // computers that restart, and a reboot mid-turn is not a failure of the work: see `machineDown`.
  const worker = await getWorkerLive(row.workerId)
  const down = machineDown(row, worker ?? null)
  if (down) {
    const now = new Date()
    const patch: Partial<Task> =
      down.state === "in-review"
        ? { state: "in-review", error: down.note, lastRefreshedAt: now, lastActivityAt: now }
        : { state: "failed", error: down.note, completedAt: now, lastRefreshedAt: now, lastActivityAt: now }
    const { changes } = db
      .update(tasks)
      .set(patch)
      .where(and(eq(tasks.id, row.id), eq(tasks.state, "running")))
      .run()
    if (changes === 0) return getRawTask(row.id) ?? row
    lastLiveIngest.delete(row.id)
    console.warn(`[task:${row.id}] ${down.note ?? "machine down after the turn ended"} (worker ${row.workerId}: ${worker?.state ?? "gone"}) → ${down.state}`)
    if (down.state === "failed") releaseWorker(row.id)
    signalParent({ ...row, ...patch }, down.state)
    emitTaskState({ ...row, ...patch }, down.state)
    return { ...row, ...patch }
  }

  const cmd = commands.getTaskCommandRow(row.commandId)
  const session = cmd ? await commands.refreshTaskCommand(cmd).catch(() => cmd) : null
  const patch: Partial<Task> = {}

  // An interactive session does not exit between turns, so only its stream says it handed back —
  // and only if someone reads it. Throttled: a read path, and each pass is a `docker exec`.
  if (isInteractive(protocol) && session?.status === "running") {
    const since = Date.now() - (lastLiveIngest.get(row.id) ?? 0)
    if (since >= LIVE_INGEST_MIN_INTERVAL_MS) {
      lastLiveIngest.set(row.id, Date.now())
      await events.ingestTaskEvents(row, protocol).catch((err) => console.warn(`[task:${row.id}] live ingestion failed: ${err}`))
    }
  }

  // The session just stopped: pull whatever it wrote since the last read — the one ingestion
  // nobody has to be watching for, and the last chance before the worker is parked. *Before* the
  // state is derived: an interactive session is judged on how its stream ends (`sessionState`).
  if (session && session.status !== "running") {
    await events.ingestTaskEvents(row, protocol).catch((err) => console.warn(`[task:${row.id}] final event ingestion failed: ${err}`))
  }
  patch.lastRefreshedAt = new Date()

  const verdict = session ? sessionState(row, protocol, session) : { state: row.state as TaskState }
  const state = verdict.state
  if (state !== row.state) {
    lastLiveIngest.delete(row.id)
    patch.state = state
    patch.lastActivityAt = patch.lastRefreshedAt
  }
  if (verdict.note) patch.error = verdict.note
  if (state === "failed" && !row.error && session) {
    const output = (session.stderr || session.stdout || "").trim().slice(-500)
    patch.error = `Agent session ${session.status}${session.exitCode != null ? ` (exit ${session.exitCode})` : ""}${output ? `: ${output}` : ""}`
  }
  if (state === "failed" && !row.completedAt) patch.completedAt = new Date()

  // Guarded on the state we read: an Accept or a Drop that landed meanwhile must not be undone.
  const { changes } = db
    .update(tasks)
    .set(patch)
    .where(and(eq(tasks.id, row.id), eq(tasks.state, row.state)))
    .run()
  if (changes === 0) return getRawTask(row.id) ?? row

  // Entering review settles the machine — stopped, or left running. Never awaited by the read.
  if (patch.state === "in-review") void settleTask(row.id)
  // A session that died lands straight in `failed`: its machine goes back to the pool, parked.
  if (patch.state === "failed") releaseWorker(row.id)
  // A sub-task handing back, or dying, is news its parent is waiting on: its session gets a message.
  if (patch.state === "in-review" || patch.state === "failed") {
    signalParent({ ...row, ...patch }, patch.state)
    emitTaskState({ ...row, ...patch }, patch.state)
  }
  const fresh = { ...row, ...patch }
  // The ingestion above may have renamed the task (the session named itself).
  const now = getRawTask(row.id)
  return now ? { ...fresh, title: now.title, autoTitle: now.autoTitle, eventsSeq: now.eventsSeq } : fresh
}

/**
 * Can a reply pick this conversation up again — is there a session id?
 */
function canResumeSession(task: Task): boolean {
  return events.latestSessionId(task.id) !== null
}

/**
 * A `running` task whose machine went down under it. `null` while the machine is up or on its
 * way up (`starting`, a rebuild): nothing is concluded then.
 *
 * Gone for good (deleted) or broken (its setup failed): `failed`, as in Cloud. Merely *stopped* —
 * the computer restarted, Docker did, someone clicked Stop — the disk is all there, and so is the
 * work. If a reply can resume the session, the task goes to review with a note saying so: replying
 * wakes the machine and continues the conversation (`followUpTask`). Only a conversation nobody
 * can resume is a failure.
 */
function machineDown(row: Task, worker: Worker | null): { state: "in-review" | "failed"; note: string | null } | null {
  if (!worker) return { state: "failed", note: "The task's machine was deleted while the agent was working." }
  const brokenSetup = worker.state === "error" && worker.setupStatus?.phase === "error"
  if (worker.state !== "stopped" && worker.state !== "error") return null
  if (brokenSetup) return { state: "failed", note: `The task's machine failed while the agent was working${worker.setupStatus?.error ? ` (${worker.setupStatus.error})` : ""}.` }
  const why = worker.state === "error" ? `stopped on its own${worker.error ? ` (${worker.error})` : ""}` : "was stopped (the computer or Docker restarted, or it was stopped by hand)"
  // The turn had already ended: there was nothing left to interrupt — it is plainly in review.
  if (isInteractive(protocolOf(row)) && events.hasEndedTurn(row.id)) return { state: "in-review", note: null }
  if (!canResumeSession(row)) {
    return { state: "failed", note: `The task's machine ${why} while the agent was working, and this session cannot be resumed.` }
  }
  return {
    state: "in-review",
    note: `The task's machine ${why} while the agent was working. Its disk is kept — reply to wake it and pick the session up where it stopped.`,
  }
}

/**
 * What the agent session says about the task's state.
 *
 * One-shot harness: the process exiting *is* the end of the turn. Interactive: a live process
 * means nothing on its own — the stream is the hand-back signal (`session.ended` with no
 * background work left behind it, `hasHandedBack`).
 *
 * And an interactive process that **exits** is judged on its stream, not its exit code (Cloud
 * #423): nothing ends one but the 6 h timeout, a kill or a crash, and a session that finished its
 * turn and sat waiting for a human has done its work, whatever code `timeout` exits with. It goes
 * (or stays) in review, and a reply resumes it with `--resume`.
 *
 * `lost` — the process vanished without an exit code — is Lite's other common case: the container
 * restarted under it (the computer did). The transcript is still in the container, so a
 * resumable conversation goes to review with a note rather than to `failed`. Dying mid-turn of
 * its own (a real exit code) is still a failure.
 */
function sessionState(
  row: Task,
  protocol: AgentProtocol,
  session: { status: string },
): { state: TaskState; note?: string } {
  if (session.status !== "running") {
    if (isInteractive(protocol) && events.hasEndedTurn(row.id)) {
      if (session.status !== "succeeded") console.log(`[task:${row.id}] session ${session.status} between turns — the last one ended, in review`)
      return { state: "in-review" }
    }
    if (session.status === "lost" && canResumeSession(row)) {
      return {
        state: "in-review",
        note: "The agent session was interrupted (its machine restarted) before it handed back. Reply to pick it up where it stopped.",
      }
    }
    return { state: deriveState(session) }
  }
  if (!isInteractive(protocol)) return { state: "running" }
  return { state: events.hasHandedBack(row.id) ? "in-review" : "running" }
}

/**
 * Review mode `stop` parks the machine as the task enters review — at once, or
 * `taskReviewParkAfterMinutes` from now (« Garer plus tard », Cloud 275d6fed); `keep` leaves it up.
 * Idempotent.
 *
 * A delayed park is a deadline on the task (`parkAt`), not a timer: Cloud queues a `task.settle`
 * job with a later `run_at`, Lite has no job table and its process restarts with the computer, so
 * the row carries it and the background floor parks what came due (`parkDueTasks`). Entering
 * review again — after a reply — writes a fresh one over whatever was left.
 */
async function settleTask(taskId: string): Promise<void> {
  try {
    const task = getRawTask(taskId)
    if (!task?.workerId || task.state !== "in-review") return
    const project = getProjectRow(task.projectId)
    if (project?.taskReviewMode !== "stop") return
    const minutes = project.taskReviewParkAfterMinutes ?? 0
    if (minutes > 0) {
      const parkAt = new Date(Date.now() + minutes * 60_000)
      db.update(tasks).set({ parkAt }).where(and(eq(tasks.id, taskId), eq(tasks.state, "in-review"))).run()
      console.log(`[task:${taskId}] entering review — parking worker ${task.workerId} at ${parkAt.toISOString()} unless someone keeps it awake`)
      return
    }
    await withPoolLock(task.workerId, async () => {
      const worker = await getWorkerLive(task.workerId!)
      if (!worker || worker.state !== "ready" || getRawTask(taskId)?.state !== "in-review") return
      if (workedOnByAnother(task.workerId!, taskId)) {
        console.log(`[task:${taskId}] entering review — worker ${task.workerId} left up: another task is at work in it`)
        return
      }
      console.log(`[task:${taskId}] entering review — stopping worker ${task.workerId} (state kept on disk)`)
      await stopWorker(task.workerId!)
    })
  } catch (err) {
    console.warn(`[task:${taskId}] could not settle its worker: ${err}`)
  }
}

// ─── Handing the machine back ─────────────────────────────────────────────────

/**
 * The task is over (accepted, dropped, failed): its machine goes back to the pool, **parked**
 * (Cloud #413). A machine nobody holds has nothing to do, and it used to stay up until the next
 * task came along — which may be never. The next task restarts it in seconds, disk and
 * dependencies included (`findFreePoolWorker`).
 *
 * And the one moment to tidy it without anyone waiting (Cloud #398): if the project's config
 * moved while the task ran, it is rebuilt now, so the next task finds it current.
 *
 * Only a pool machine (a worker a human tagged out of the pool meanwhile is theirs again), only
 * one no live task holds — decided under the pool lock, because a task delegated right after an
 * Accept may be taking this very machine. Best-effort, in the background: never touches the task.
 */
function releaseWorker(taskId: string): void {
  void releaseTaskWorker(taskId).catch((err) => console.warn(`[task:${taskId}] could not hand its worker back: ${err}`))
}

async function releaseTaskWorker(taskId: string): Promise<void> {
  const task = getRawTask(taskId)
  if (!task?.workerId || isLive(task.state)) return
  const workerId = task.workerId
  const inPool = () => {
    const w = getWorkerRow(workerId)
    return w && (w.tags ?? []).includes(TASK_POOL_TAG) ? w : null
  }
  if (!inPool() || heldByLiveTask(workerId)) return

  const rebuilt = await withPoolLock(workerId, async () => {
    const w = inPool()
    if (!w || heldByLiveTask(workerId) || !isOutdated(w, getProjectRow(w.projectId))) return false
    if (w.state !== "ready" && w.state !== "stopped") return false
    console.log(`[task:${taskId}] handed back worker ${workerId} on an older config — rebuilding it for the next task`)
    await rebuildWorker(workerId)
    return true
  })
  if (rebuilt) await waitForWorkerReady(workerId)

  await withPoolLock(workerId, async () => {
    if (!inPool() || heldByLiveTask(workerId)) return
    const w = await getWorkerLive(workerId)
    if (w?.state !== "ready") return
    console.log(`[task:${taskId}] over — parking worker ${workerId} until the next task`)
    await stopWorker(workerId)
  })
}

// ─── The background floor ─────────────────────────────────────────────────────

const REFRESH_FLOOR_MS = 30_000
/** Relayed to Spunto, a task's `task.progress` may move every 20 s (services/lite-events.ts): the floor follows. */
const REFRESH_FLOOR_ONLINE_MS = 20_000
const SCHEDULER_TICK_MS = 10_000
const MAX_REFRESH_PER_TICK = 25
let schedulerTimer: ReturnType<typeof setInterval> | null = null

/**
 * Re-derive every `running` task nobody has looked at for 30 s — 20 s while relayed to Spunto,
 * whose Live Activities read what this ingests. With the dashboard open, reads keep them fresh
 * and nothing comes due; closed, this is what still parks a `stop` worker when its session ends,
 * and what frees a pool machine for the next task.
 */
export async function refreshDueTasks(now = Date.now()): Promise<number> {
  const floor = liteTunnel()?.status().state === "online" ? REFRESH_FLOOR_ONLINE_MS : REFRESH_FLOOR_MS
  const due = db
    .select()
    .from(tasks)
    .where(eq(tasks.state, "running"))
    .all()
    .filter((t) => !t.lastRefreshedAt || now - t.lastRefreshedAt.getTime() >= floor)
    .slice(0, MAX_REFRESH_PER_TICK)
  await Promise.all(due.map((t) => refreshTask(t).catch((err) => console.warn(`[task:${t.id}] background refresh failed: ${err}`))))
  return due.length
}

/**
 * Park the machines whose delayed park came due (`parkAt`, see `settleTask`). Called by the floor's
 * tick, every 10 s, so a deadline is honoured to within a tick — and at boot, a deadline that
 * passed while Lite was down is honoured on the first one.
 *
 * The deadline is taken (cleared, compare-and-swap on its value) before the machine is stopped, so
 * two ticks never park twice; a task that moved on meanwhile is left alone, like Cloud's job finding
 * the task back at work. One difference: while an Accept or a Drop is in flight the deadline is
 * **kept** for a later tick — each is about to wake the machine, and an Accept that fails leaves the
 * task in review, where the park still has to happen. (A reply clears it: it is a new turn.)
 */
export async function parkDueTasks(now = Date.now()): Promise<number> {
  const due = db
    .select()
    .from(tasks)
    .where(and(eq(tasks.state, "in-review"), isNotNull(tasks.parkAt)))
    .all()
    .filter((t) => t.parkAt!.getTime() <= now && !t.pendingAction)
  let parked = 0
  for (const t of due) {
    const { changes } = db
      .update(tasks)
      .set({ parkAt: null })
      .where(and(eq(tasks.id, t.id), eq(tasks.state, "in-review"), eq(tasks.parkAt, t.parkAt!), sql`${tasks.pendingAction} IS NULL`))
      .run()
    if (changes === 0 || !t.workerId) continue
    try {
      await withPoolLock(t.workerId, async () => {
        const worker = await getWorkerLive(t.workerId!)
        const fresh = getRawTask(t.id)
        if (!worker || worker.state !== "ready" || fresh?.state !== "in-review" || fresh.pendingAction) return
        if (workedOnByAnother(t.workerId!, t.id)) {
          console.log(`[task:${t.id}] scheduled park skipped — another task is at work in worker ${t.workerId}`)
          return
        }
        console.log(`[task:${t.id}] scheduled park — stopping worker ${t.workerId} (state kept on disk)`)
        await stopWorker(t.workerId!)
        parked++
      })
    } catch (err) {
      console.warn(`[task:${t.id}] scheduled park failed: ${err}`)
    }
  }
  return parked
}

/**
 * What a restart interrupted. Lite's jobs live in this process, so one that was mid-flight when
 * it stopped will never finish — and its task would say "Accepting…" or "queued" for ever. Since
 * Lite runs on computers that restart all the time, what can simply go on does:
 *
 *  - a task still `queued` lost its run (allocation, reset, launch) → **run again**
 *    (`resumeInterruptedRuns`): every step is safe to replay, and the machine it already had is
 *    woken rather than another one taken;
 *  - a Drop in flight is finished (the reader asked for it to be over);
 *  - an Accept or a reply in flight is cleared, with a note — the task stays where it was, and
 *    the click is one to make again.
 *
 * The agent session itself is **not** affected by a Lite restart: it is a process in the worker.
 * A restart of the whole computer does stop it — that is `machineDown` / `sessionState`.
 */
export function recoverInterruptedTasks(): string[] {
  const now = new Date()
  const cleared = { pendingAction: null, pendingSince: null }
  const dropping = db
    .update(tasks)
    .set({ state: "failed", error: "Cancelled", completedAt: now, lastActivityAt: now, ...cleared })
    .where(and(eq(tasks.pendingAction, "dropping"), inArray(tasks.state, ["queued", "running", "in-review"])))
    .returning({ id: tasks.id })
    .all()
  for (const t of dropping) releaseWorker(t.id)
  const other = db
    .update(tasks)
    .set({ error: "Spunto Lite restarted while this action was in flight — try again.", ...cleared })
    .where(isNotNull(tasks.pendingAction))
    .run()
  const queued = db.select({ id: tasks.id }).from(tasks).where(eq(tasks.state, "queued")).all().map((t) => t.id)
  const n = dropping.length + other.changes + queued.length
  if (n > 0) console.log(`[tasks] recovered ${n} task(s) interrupted by the restart (${queued.length} run(s) to resume)`)
  return queued
}

/** Start again the runs a restart cut short — see `recoverInterruptedTasks`. */
function resumeInterruptedRuns(taskIds: string[]): void {
  for (const id of taskIds) {
    void runJob(id, "run (resumed)", () => runTask(id, attachments.openingFileIds(id)), (error) => failTask(id, error))
  }
}

/** Called once at boot (server.ts). */
export function startTaskScheduler(intervalMs = SCHEDULER_TICK_MS): void {
  if (schedulerTimer) return
  resumeInterruptedRuns(recoverInterruptedTasks())
  const tick = () => {
    void refreshDueTasks().catch((err) => console.error("[tasks] background refresh tick failed:", err))
    void parkDueTasks().catch((err) => console.error("[tasks] scheduled parks tick failed:", err))
  }
  schedulerTimer = setInterval(tick, intervalMs)
  schedulerTimer.unref?.()
  tick()
}

// ─── Actions ──────────────────────────────────────────────────────────────────

async function requireTask(taskId: string, allowed: TaskState[]): Promise<Task> {
  const task = await getTask(taskId)
  if (!task) throw new TaskActionError("Not found", 404)
  if (!allowed.includes(task.state as TaskState)) {
    throw new TaskActionError(`Task is ${task.state} — expected ${allowed.join(" or ")}`, 409)
  }
  return task
}

/**
 * Mark an action in flight, refusing a second copy of the same one (two clicks, two tabs). Only
 * the *same* action is refused: dropping a task whose accept is stuck is a legitimate way out.
 */
function claimPending(taskId: string, action: TaskPendingAction): Task {
  const { changes } = db
    .update(tasks)
    .set({ pendingAction: action, pendingSince: new Date() })
    .where(and(eq(tasks.id, taskId), sql`${tasks.pendingAction} IS NOT ${action}`))
    .run()
  const row = getRawTask(taskId)!
  if (changes === 0) throw new TaskActionError(`Already ${action} this task — asked for at ${row.pendingSince?.toISOString()}`, 409)
  return row
}

function clearPending(taskId: string, action: TaskPendingAction): void {
  db.update(tasks)
    .set({ pendingAction: null, pendingSince: null })
    .where(and(eq(tasks.id, taskId), eq(tasks.pendingAction, action)))
    .run()
}

/**
 * Run one of the project's commands in the task's own worker, woken first if it was parked.
 * Running it *there* is what lets it read the checkout — `git branch --show-current` names the
 * branch the agent made, now that Lite makes none (`SPUNTO_TASK_BRANCH` only on older tasks).
 */
async function runTaskAction(task: Task, command: string, kind: "validate" | "cancel"): Promise<{ exitCode: number | null; output: string }> {
  if (!task.workerId) throw new Error(`Task ${task.id} has no worker to run its ${kind} command in`)
  await wakeWorker(task.workerId, kind === "validate" ? "accept" : "drop")
  const project = projectOf(task)
  const result = await commands.runTaskCommand(task.id, task.workerId, {
    command,
    cwd: repoPaths(project)[0],
    env: taskCommandEnv(task),
    timeoutMs: 15 * 60 * 1000,
    label: kind === "validate" ? "Accept command" : "Drop command",
  })
  return { exitCode: result.exitCode, output: `${result.stdout ?? ""}${result.stderr ?? ""}` }
}

/**
 * Accept — the only way a task reaches `done`. What accepting *does* is the project's
 * (`taskValidateCommand`: a merge, a deploy); without one, the decision is the whole thing.
 */
export async function validateTask(taskId: string): Promise<Task> {
  await requireTask(taskId, ["in-review"])
  const claimed = claimPending(taskId, "accepting")
  clearHold(taskId)
  void runJob(
    taskId,
    "accept",
    async () => {
      try {
        const task = getRawTask(taskId)
        if (!task || task.state !== "in-review") return
        const command = getProjectRow(task.projectId)?.taskValidateCommand?.trim()
        const result = command ? await runTaskAction(task, command, "validate") : { exitCode: 0, output: "" }
        const now = new Date()
        if (result.exitCode === 0) {
          const { changes } = db
            .update(tasks)
            .set({ state: "done", completedAt: now, lastActivityAt: now, error: null })
            .where(and(eq(tasks.id, taskId), eq(tasks.state, "in-review")))
            .run()
          releaseWorker(taskId)
          if (changes > 0) emitTaskState(task, "done")
        } else {
          db.update(tasks).set({ error: `Accept failed (exit ${result.exitCode}): ${result.output.slice(-500)}`, lastActivityAt: now }).where(eq(tasks.id, taskId)).run()
        }
      } finally {
        clearPending(taskId, "accepting")
      }
    },
    (error) => {
      db.update(tasks).set({ error: `Accept failed: ${error}`.slice(0, 2000), lastActivityAt: new Date() }).where(and(eq(tasks.id, taskId), eq(tasks.state, "in-review"))).run()
    },
  )
  return claimed
}

/**
 * Drop: kill the session first (cleanup must not race an agent still committing), run the
 * project's cleanup if any, and fail the task with the reason — "cancelled" is not a sixth state.
 */
export async function cancelTask(
  taskId: string,
  /** Dropped by its parent's own session (`cancel_subtask`): the parent knows, it is not told. */
  opts: { byParent?: boolean } = {},
): Promise<Task> {
  await requireTask(taskId, ["queued", "running", "in-review"])
  const claimed = claimPending(taskId, "dropping")
  clearHold(taskId)
  void runJob(
    taskId,
    "drop",
    async () => {
      try {
        const task = getRawTask(taskId)
        if (!task || !isLive(task.state)) return
        const session = task.commandId ? commands.getTaskCommandRow(task.commandId) : undefined
        if (session) await commands.cancelTaskCommand(session).catch((err) => console.warn(`[task:${taskId}] could not cancel the session: ${err}`))
        const command = getProjectRow(task.projectId)?.taskCancelCommand?.trim()
        let note = "Cancelled"
        if (command && task.workerId) {
          try {
            const result = await runTaskAction(task, command, "cancel")
            if (result.exitCode !== 0) note = `Cancelled — cleanup failed (exit ${result.exitCode}): ${result.output.slice(-300)}`
          } catch (err) {
            note = `Cancelled — cleanup could not run: ${(err as Error).message}`
          }
        }
        failTask(taskId, note, { signalParent: !opts.byParent, dropped: true })
      } finally {
        clearPending(taskId, "dropping")
      }
    },
    // The reader asked for it to be over; a live task with a silent error would block the pool.
    (error) => failTask(taskId, `Cancelled — the drop failed: ${error}`, { signalParent: !opts.byParent, dropped: true }),
  )
  return claimed
}

/**
 * Park a task's machine: stop the container, keep its disk, keep holding it — what review mode
 * `stop` does on its own, offered by hand (a review that will take till tomorrow). Only in review:
 * a running session lives in that container. Refused while an Accept, Drop or reply is in flight,
 * each of which is about to wake the very machine this would stop.
 */
export async function parkTask(taskId: string): Promise<Task> {
  const task = await requireTask(taskId, ["in-review"])
  if (task.pendingAction) throw new TaskActionError(`Cannot park while ${task.pendingAction} this task`, 409)
  const worker = task.workerId ? await getWorkerLive(task.workerId) : null
  const machine = deriveTaskMachine(task, worker)
  if (machine !== "awake") throw new TaskActionError(`The task's machine is ${machine ?? "gone"}, not awake`, 409)
  if (workedOnByAnother(task.workerId!, taskId)) throw new TaskActionError("Another task is at work in this machine — it cannot be parked under it", 409)
  // Parked now: the countdown to parking it later has nothing left to do.
  clearScheduledPark(taskId)
  await withPoolLock(task.workerId!, async () => {
    console.log(`[task:${taskId}] parked by hand — stopping worker ${task.workerId}`)
    await stopWorker(task.workerId!)
  })
  return getRawTask(taskId) ?? task
}

/** Drop the delayed park still waiting on this task, if any. Returns whether there was one. */
function clearScheduledPark(taskId: string): boolean {
  return db.update(tasks).set({ parkAt: null }).where(and(eq(tasks.id, taskId), isNotNull(tasks.parkAt))).run().changes > 0
}

/**
 * Keep awake: cancel the park review mode `stop` scheduled for this task (Cloud 275d6fed) — its
 * machine stays up for the rest of this review, as with `keep`. Parking it is then the Park
 * button's job; a reply that takes it back to work schedules a fresh park at the next review.
 */
export async function keepTaskAwake(taskId: string): Promise<Task> {
  const task = await requireTask(taskId, ["in-review"])
  if (!clearScheduledPark(taskId)) throw new TaskActionError("No park is scheduled for this task", 409)
  console.log(`[task:${taskId}] scheduled park cancelled — keeping worker ${task.workerId} awake`)
  return getRawTask(taskId) ?? task
}

/**
 * Wake a parked machine without doing anything else in it — to open its editor, a terminal, the
 * app it serves, before deciding. Replying, accepting and dropping wake it on their own.
 */
export async function wakeTask(taskId: string): Promise<Task> {
  const task = await requireTask(taskId, ["in-review"])
  const worker = task.workerId ? await getWorkerLive(task.workerId) : null
  const machine = deriveTaskMachine(task, worker)
  if (machine !== "parked") throw new TaskActionError(`The task's machine is ${machine ?? "gone"}, not parked`, 409)
  try {
    await startParkedWorker(task.workerId!, "woken by hand")
  } catch (err) {
    throw new TaskActionError((err as Error)?.message ?? String(err), 409)
  }
  // Waking it is coming back to it: it returns to « In review ».
  clearHold(taskId)
  return getRawTask(taskId) ?? task
}

// ─── On hold: setting a task in review aside for later ───────────────────────

/**
 * Set a task in review aside (Cloud 1f00c6b8, docs/taches.md § « On hold : pour plus tard »): its
 * machine is parked and it leaves the default lists for the « On hold » view, until someone comes
 * back to it.
 *
 * Not a state — it is still `in-review`, and Accept, Drop, a reply or Wake work on it as on any
 * other (each one also takes it off hold). Park is part of the gesture, not a precondition: a
 * machine already parked is left alone, and one that is starting, gone, or shared with a task at
 * work does not block filing the task. Refused while an accept, drop or reply is in flight: each is
 * about to move the task on. Idempotent.
 */
export async function holdTask(taskId: string): Promise<Task> {
  const task = await requireTask(taskId, ["in-review"])
  if (task.pendingAction) throw new TaskActionError(`Cannot put on hold while ${task.pendingAction} this task`, 409)
  const worker = task.workerId ? await getWorkerLive(task.workerId) : null
  if (deriveTaskMachine(task, worker) === "awake" && !workedOnByAnother(task.workerId!, taskId)) {
    clearScheduledPark(taskId)
    await withPoolLock(task.workerId!, async () => {
      console.log(`[task:${taskId}] put on hold — stopping worker ${task.workerId}`)
      await stopWorker(task.workerId!)
    })
  }
  if (task.onHoldAt) return getRawTask(taskId) ?? task
  const changed = db.update(tasks).set({ onHoldAt: new Date() }).where(and(eq(tasks.id, taskId), eq(tasks.state, "in-review"))).run().changes
  if (changed === 0) throw new TaskActionError("The task moved meanwhile — reload it and try again", 409)
  return getRawTask(taskId)!
}

/** Back to « In review », without waking the machine (Wake does that). Any state, idempotent. */
export async function unholdTask(taskId: string): Promise<Task> {
  const task = getRawTask(taskId)
  if (!task) throw new TaskActionError("Not found", 404)
  clearHold(taskId)
  return getRawTask(taskId)!
}

/** Take a task off hold — what every move that comes back to it does. */
function clearHold(taskId: string): void {
  db.update(tasks).set({ onHoldAt: null }).where(and(eq(tasks.id, taskId), isNotNull(tasks.onHoldAt))).run()
}

/**
 * Name a task by hand, in any state. Final: the session no longer renames it. Nothing else
 * follows: a task has no branch of its own (RFC 0056), and an older one keeps the one it had.
 */
export async function renameTask(taskId: string, title: string): Promise<Task | undefined> {
  return updateTask(taskId, { title })
}

/**
 * `PATCH` a task: its name (see `renameTask`), and what its caller says about it — links replaced
 * as a whole, metadata merged key by key (a null or empty value removes the key). Any state, like a
 * rename: a card pointing at a finished task is still worth pointing at. Merged here rather than
 * in SQL so the key ceiling is checked on the result, before anything is written.
 */
export async function updateTask(taskId: string, input: UpdateTaskInput): Promise<Task | undefined> {
  const current = getRawTask(taskId)
  if (!current) return undefined
  const set: Partial<Task> = {}
  if (input.title !== undefined) Object.assign(set, { title: input.title, autoTitle: false })
  if (input.links !== undefined) set.links = input.links
  if (input.metadata !== undefined) {
    const merged = mergeTaskMetadata(current.metadata ?? {}, input.metadata)
    if (Object.keys(merged).length > MAX_TASK_METADATA_KEYS) {
      throw new TaskActionError(`A task carries at most ${MAX_TASK_METADATA_KEYS} metadata keys`, 400)
    }
    set.metadata = merged
  }
  db.update(tasks).set(set).where(eq(tasks.id, taskId)).run()
  return getTask(taskId)
}

/** A metadata patch applied to what a task carries: a string sets, null or "" removes. Pure. */
export function mergeTaskMetadata(current: Record<string, string>, patch: Record<string, string | null>): Record<string, string> {
  const next = { ...current }
  for (const [key, value] of Object.entries(patch)) {
    if (value === null || value === "") delete next[key]
    else next[key] = value
  }
  return next
}

async function isSessionAlive(task: Task): Promise<TaskCommand | null> {
  if (!task.workerId || !task.commandId) return null
  // A parked machine (review mode `stop`) cannot be asked, so its command row still says what it
  // said before the stop — but nothing is running in a stopped container, whatever the row says.
  const worker = await getWorkerLive(task.workerId)
  if (worker?.state !== "ready") return null
  const row = commands.getTaskCommandRow(task.commandId)
  if (!row) return null
  const fresh = await commands.refreshTaskCommand(row).catch(() => row)
  return fresh.status === "running" && fresh.mode === "background" ? fresh : null
}

/**
 * Answer the agent. Interactive and still alive: one write into its stdin, no job, no resume —
 * the session holding the context gets it, even mid-turn. Otherwise a new turn resumes the
 * session in the same worker (woken first if parked), on whatever the checkout holds.
 */
export async function followUpTask(
  taskId: string,
  prompt: string,
  files: InlineFile[] = [],
  /**
   * Written on the turn's timeline event, next to `role: "user"`: who other than a human spoke —
   * `{ auto: "subtask-signal", subtask }` for the platform telling a parent (`signalParent`).
   */
  marker: Record<string, unknown> = {},
): Promise<Task> {
  const current = getRawTask(taskId)
  if (!current) throw new TaskActionError("Not found", 404)
  const project = getProjectRow(current.projectId)
  const protocol = protocolOf(current)
  // A failed task is answered too, as long as its conversation can be resumed: it is put back in
  // review first (`reopenTask`), then the turn goes the way any other does.
  const allowed: TaskState[] = isInteractive(protocol) ? ["running", "in-review", "failed"] : ["in-review", "failed"]
  let task = await requireTask(taskId, allowed)
  if (task.state === "failed") task = reopenTask(task, project)
  if (!task.workerId) throw new TaskActionError("This task has no worker to continue in", 409)
  const live = isInteractive(protocol) ? await isSessionAlive(task) : null
  // Somebody answered: the task is back on someone's desk, so no longer on hold.
  clearHold(taskId)
  if (live) {
    const stored = attachments.storeFiles(task.id, live.id, "user", files)
    const paths = await attachments.materialize(task.workerId, task.id, attachments.attachmentsByIds(task.id, stored.map((f) => f.id)))
    recordUserTurn(task.id, live.id, protocol, prompt, stored, marker)
    await commands.writeTaskStdin(live, userTurnLine(protocol, `${prompt}${attachments.attachmentPreamble(paths)}`))
    // Somebody answered: the countdown to a park is off. The next review starts its own.
    clearScheduledPark(taskId)
    if (task.state !== "running") {
      const { changes } = db
        .update(tasks)
        .set({ state: "running", error: null, completedAt: null, lastActivityAt: new Date() })
        .where(and(eq(tasks.id, taskId), ne(tasks.state, "running")))
        .run()
      if (changes > 0) emitTaskState(task, "running")
    }
    return { ...getRawTask(taskId)!, state: "running" }
  }

  if (task.state !== "in-review") throw new TaskActionError("The session is not listening right now — wait for it to hand back", 409)
  if (!canResumeSession(task)) {
    throw new TaskActionError("Nothing to resume: this task's session never said its id, so there is no conversation to pick up again.", 400)
  }
  // Same check as a first run: a harness the project dropped may no longer be in the image.
  const blocked = project ? taskAgentAppBlocker(task, project) : null
  if (blocked) throw new TaskActionError(blocked, 409)
  const claimed = claimPending(taskId, "replying")
  clearScheduledPark(taskId)
  const stored = attachments.storeFiles(taskId, null, "user", files)
  void runJob(
    taskId,
    "follow-up",
    async () => {
      try {
        const row = getRawTask(taskId)
        if (!row?.workerId || row.state !== "in-review") return
        const proj = projectOf(row)
        await wakeWorker(row.workerId, "follow-up")
        // Drain the finished turn before the cursor moves to the next command's file.
        await events.ingestTaskEvents(row, protocol).catch(() => 0)
        const paths = await attachments.materialize(row.workerId, taskId, attachments.attachmentsByIds(taskId, stored.map((f) => f.id)))
        // The checkout is not touched: the conversation resumes wherever the agent left the
        // repository (Cloud #557 — the Branch check only ever refused agents that had switched
        // branches themselves, in a machine they held alone).
        const sessionId = events.latestSessionId(taskId) ?? ""
        const turn = `${prompt}${attachments.attachmentPreamble(paths)}`
        const harness = await taskHarness(row)
        // The new session's dialect, written with it: the finished one's may predate the contract.
        const sessionProtocol = harness.protocol
        const session = await startAgentSession(
          taskId,
          row.workerId,
          sessionProtocol,
          turn,
          prompt,
          {
            command: sessionCommand(taskId, turn, harness.followUpCommand, sessionProtocol, row.model),
            cwd: repoPaths(proj)[0],
            env: { ...sessionEnv(row, harness), SPUNTO_TASK_SESSION_ID: sessionId },
            timeoutMs: SESSION_TIMEOUT_MS,
            label: "Follow-up",
          },
          stored,
          marker,
        )
        const { changes } = db
          .update(tasks)
          .set({ commandId: session.id, sessionProtocol, state: "running", error: null, completedAt: null, lastActivityAt: new Date() })
          .where(and(eq(tasks.id, taskId), eq(tasks.state, "in-review")))
          .run()
        if (changes > 0) emitTaskState(row, "running")
        // A task whose earlier session never got a name is asked again; once named, a no-op.
        await askSessionTitle(getRawTask(taskId) ?? row, session, sessionProtocol, row.prompt)
      } finally {
        clearPending(taskId, "replying")
      }
    },
    // Left in review: the work to judge is still there, only the extra turn broke.
    (error) => {
      db.update(tasks).set({ error: `Follow-up failed: ${error}`.slice(0, 2000), lastActivityAt: new Date() }).where(eq(tasks.id, taskId)).run()
    },
  )
  return claimed
}

// ─── Picking a failed task back up ────────────────────────────────────────────

/**
 * Why a failed task cannot be answered any more — or null when it can (Cloud 22c7b0fd, docs/taches.md
 * § « Reprendre une tâche en échec »).
 *
 * Failed used to mean final, and the reply box disappeared with it. But the worker it ran on is
 * only parked, with its disk, its checkout and the harness's transcript: the conversation is as
 * resumable as it was in review. What it takes is a worker that still exists and can start, a
 * session that actually ran, and a captured session id.
 *
 * Unlike Cloud, where a sandbox belongs to one task, the worker went back to the pool and another
 * task may hold it now. That is let through: the two conversations share the machine, and a park
 * never stops it under the one that is working (`workedOnByAnother`).
 */
export function reopenBlocker(
  task: Task,
  worker: Pick<Worker, "state" | "setupStatus"> | null | undefined,
  project: Project | undefined,
): string | null {
  if (task.state !== "failed") return null
  if (!task.agentAppId) return NO_AGENT_APP
  if (!task.workerId || !worker) return "its machine no longer exists."
  if (worker.state === "error" && worker.setupStatus?.phase === "error") return "its machine failed to set up — rebuild it from its page, then reply."
  if (!task.commandId) return "its agent session never started, so there is no conversation to resume."
  if (!canResumeSession(task)) return "no session id was captured, so there is no conversation to resume."
  return project ? taskAgentAppBlocker(task, project) : null
}

/**
 * Put a failed task back in review, holding its worker again — what `followUpTask` does before
 * answering one. `in-review` and not straight to `running`: that is the state a turn starts from,
 * so every reply goes down one path; if that turn then fails to start, the task sits in review with
 * the reason, Accept and Drop on offer. The moment is written into the timeline (`session.reopened`).
 */
function reopenTask(task: Task, project: Project | undefined): Task {
  const worker = task.workerId ? getWorkerRow(task.workerId) : null
  const blocked = reopenBlocker(task, worker, project)
  if (blocked) throw new TaskActionError(`This task can no longer be picked up: ${blocked}`, 409)
  const { changes } = db
    .update(tasks)
    .set({ state: "in-review", error: null, completedAt: null, parkAt: null, lastActivityAt: new Date() })
    .where(and(eq(tasks.id, task.id), eq(tasks.state, "failed")))
    .run()
  if (changes === 0) throw new TaskActionError("The task moved meanwhile — reload it and try again", 409)
  events.appendPlatformEvent(task.id, task.commandId, "session.reopened", { from: "failed" })
  const shared = heldByLiveTask(task.workerId!, task.id)
  console.log(`[task:${task.id}] failed → picked back up on worker ${task.workerId}${shared ? " (shared with another live task)" : ""}`)
  return getRawTask(task.id)!
}

/**
 * Stop the current turn without killing the session — a `control_request/interrupt` on its stdin.
 * The harness ends the turn and keeps listening; Drop is the one that kills.
 */
export async function interruptTask(taskId: string): Promise<Task> {
  // The state first: a task with no session yet has no dialect either, and is simply not running.
  const task = await requireTask(taskId, ["running"])
  const line = interruptLine(protocolOf(task), `spunto-${Date.now()}`)
  if (!line) {
    throw new TaskActionError(
      "This session cannot be interrupted: it started before the agent contract. Use Drop to stop the task entirely.",
      400,
    )
  }
  const live = await isSessionAlive(task)
  if (!live) throw new TaskActionError("The session is not running", 409)
  await commands.writeTaskStdin(live, line)
  return task
}

/**
 * The member's choice, for a question the agent asked and its turn is waiting on (`question`
 * event, `pendingQuestion` on the task). Written into the live session as the contract's `answer`
 * verb; the runner hands it to its harness and restates the question `answered`, which is what the
 * timeline shows — nothing is recorded here. A plain reply (`followUpTask`) answers too, in words.
 */
export async function answerTask(taskId: string, callId: string, answers: QuestionAnswer[]): Promise<Task> {
  const task = await requireTask(taskId, ["running"])
  const line = answerLine(protocolOf(task), callId, answers)
  if (!line) throw new TaskActionError("This session cannot be answered this way: reply in the conversation instead.", 400)
  if (!events.waitingQuestions(taskId).some((q) => q.callId === callId)) {
    throw new TaskActionError("The agent is not waiting on this question (answered already, or its turn ended)", 409)
  }
  const live = await isSessionAlive(task)
  if (!live) throw new TaskActionError("The session is not running", 409)
  await commands.writeTaskStdin(live, line)
  db.update(tasks).set({ lastActivityAt: new Date() }).where(eq(tasks.id, taskId)).run()
  console.log(`[task:${taskId}] answer to ${callId} sent to the live session`)
  return task
}

/**
 * Why a failed task cannot be started over — or null when it can (Cloud's `retryBlocker`).
 * Retrying is for the task that **never got a conversation going**: its worker did not come up, the
 * harness died before saying who it was. One whose session started is answered instead
 * (`reopenBlocker`): starting it over would throw away a conversation.
 */
export function retryBlocker(task: Task): string | null {
  if (task.state !== "failed") return "only a failed task can be retried."
  if (!task.agentAppId) return NO_AGENT_APP
  if (events.latestSessionId(task.id)) return "its agent session started — answer it to pick the conversation back up."
  return null
}

/**
 * Start a failed task over, from the top: same row, same prompt, same harness, the opening
 * prompt's files — a worker from the pool and a fresh session, through the same run a new task
 * goes through. Moved `failed` → `queued` by a guarded update, so two clicks start one run.
 */
export async function retryTask(taskId: string): Promise<Task> {
  const task = await requireTask(taskId, ["failed"])
  const blocked = retryBlocker(task)
  if (blocked) throw new TaskActionError(`This task cannot be retried: ${blocked}`, 409)
  if (task.pendingAction) throw new TaskActionError(`Cannot retry while ${task.pendingAction} this task`, 409)
  const now = new Date()
  const { changes } = db
    .update(tasks)
    .set({
      state: "queued",
      workerId: null,
      commandId: null,
      sessionProtocol: null,
      error: null,
      startedAt: null,
      completedAt: null,
      lastRefreshedAt: null,
      lastActivityAt: now,
      // The next session writes a new stdout from byte 0; `seq` keeps counting.
      eventsOffset: 0,
      eventsCommandId: null,
      // A new attempt: how it ends is news to a parent again, even with no new turn in between.
      parentSignalKey: null,
    })
    .where(and(eq(tasks.id, taskId), eq(tasks.state, "failed")))
    .run()
  if (changes === 0) throw new TaskActionError("The task moved meanwhile — reload it and try again", 409)
  emitTaskState({ ...task, startedAt: null }, "queued")
  const fileIds = attachments.openingFileIds(taskId)
  void runJob(taskId, "run", () => runTask(taskId, fileIds), (error) => failTask(taskId, error))
  console.log(`[task:${taskId}] failed → retried from the top`)
  return getRawTask(taskId)!
}

/** Delete a task and its history. The worker stays — it belongs to the pool. */
export function deleteTask(taskId: string): boolean {
  const task = getRawTask(taskId)
  if (!task) return false
  if (isLive(task.state)) throw new TaskActionError("Drop the task before deleting it", 409)
  db.delete(tasks).where(eq(tasks.id, taskId)).run()
  return true
}

/** Which tasks hold which workers — for the worker cards' "task" chip. Live tasks only. */
export function liveTasksByWorker(projectId: string): { id: string; title: string; state: string; workerId: string }[] {
  return db
    .select({ id: tasks.id, title: tasks.title, state: tasks.state, workerId: tasks.workerId })
    .from(tasks)
    .where(and(eq(tasks.projectId, projectId), inArray(tasks.state, ["queued", "running", "in-review"]), isNotNull(tasks.workerId)))
    .all() as { id: string; title: string; state: string; workerId: string }[]
}
