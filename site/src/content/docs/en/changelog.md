---
title: Changelog
description: What changed in Spunto Lite, week by week — what you can now do, see, or no longer put up with.
group: operate
order: 4
---

Newest first. Everything listed here is in the `latest` image from the day
it is dated: to get it, [upgrade](/docs/installation#upgrade) — same volumes, same key, nothing to
migrate by hand.

## 2026-12-09

**See and prune Lite's Docker networks**

### New

- **Resources → Docker networks.** Each network with its subnet, its kind (worker, shared, Docker,
  other), the worker, task and project it belongs to, and the containers on it. A tile counts them,
  in orange when Docker's address pools get close to full — the cause of the
  `all predefined address pools have been fully subnetted` error when a worker starts.
- **Prune unused networks.** One button, with a confirmation, removes the networks no running
  container uses, including those of stopped workers, which a manual `docker network prune` could
  not free. Docker's own networks, the shared network and Lite's own are never touched. Also on the
  API: `POST /api/resources/networks/prune`.

### Fixed

- **Restarting a worker whose network was deleted works.** It used to fail with
  `network … not found`, even after a network of the same name was recreated; the worker is now
  attached to a fresh one. That holds after a manual `docker network prune` too.

## 2026-12-01

**Lite tells you when a new version is out, and its API has a published spec**

### New

- **New version available.** Lite now checks, at start and every six hours, which image is the
  latest, and the bottom of the sidebar says **New version available** when yours is behind, with
  a link to the upgrade steps. The version you run (its short commit) shows there too.
  `SPUNTO_LITE_UPDATE_CHECK=off` turns the check off. [Details](/docs/installation#upgrade)
- **An OpenAPI spec for Lite's API.** The API the dashboard calls is described in an OpenAPI 3.1
  spec: your Lite serves it at `/openapi.json`, with an interactive reference at `/api/docs`, and
  this site publishes the latest version's at [`/openapi.json`](https://lite.spunto.net/openapi.json)
  and [`/api`](https://lite.spunto.net/api/). [Details](/docs/api)

### Improved

- **Resources links to who owns what.** In the **Volumes** list, a volume's owner now links to
  its worker, the task that worker carries, and its project; under **Containers**, each worker's
  task shows under its name and opens it.

## 2026-11-27

**GitHub and GitLab integrations, and your Lite's tasks on your phone**

### New

- **GitHub and GitLab integrations.** In **Settings → Integrations**, connect GitHub (github.com or
  Enterprise) or GitLab (gitlab.com or self-hosted) with a personal token, checked with the forge
  and stored encrypted. In a project's **Repositories**, **Add repository** then searches your
  repositories, and workspaces clone and push them over HTTPS with that token, which never enters
  a workspace. A task's **Pull requests** tile says where each PR or MR stands: open, draft,
  merged or closed, checks, review, conflicts. [Details](/docs/ssh-and-git#integrations-your-repositories-your-pull-requests)
- **Connect to Spunto.** In **Settings → Connect to Spunto**, pair Lite with your Spunto account:
  your devices signed in to Spunto — the Spunto Lite iPhone app first — reach its agent tasks
  through a tunnel Lite opens, without opening a port. Read only at first; *Reply* and *Create
  tasks* are yours to tick. A task that hands back or fails is announced to Spunto, for your
  phone's notifications. Off until you connect it. [Details](/docs/connect-to-spunto)

### Improved

- **Your tasks, live on your phone.** Connected to Spunto, Lite now also tells it each task's state
  as it changes, what its agent is doing, and a summary of the machine — for the Spunto Lite app's
  Live Activities on your Lock Screen and in the Dynamic Island. Only while connected; nothing is
  stored. [Details](/docs/connect-to-spunto#live-activities)
- **Disconnect removes the machine from Spunto too.** Lite gives its credentials back to Spunto
  before forgetting them: the machine leaves your list there, no trip to Account Settings needed.
  If Spunto can't be reached, Lite still disconnects and tells you where to remove it.
  [Details](/docs/connect-to-spunto#disconnecting)

### Fixed

- **No more empty space under the last message.** In a long conversation, scrolling back up to
  load older messages and then down again no longer leaves one or two blank screens below the end,
  in a zoomed-in or zoomed-out browser.

## 2026-11-25

**The agent can ask you, delegate sub-tasks, and its subagents get their own block**

### New

- **Sub-tasks.** An agent can delegate parts of its work to sub-tasks, each with its own worker and
  agent, and follow them: it is told when one hands back, reads its report and diff, then accepts,
  answers or drops it. The parent lists them in a **Sub-tasks** block, and each links back to it.
  [Details](/docs/agents#sub-tasks)
- **A default project for Agents.** Pick one in **Settings → Agents**: **New** on the Agents page
  opens straight on it, as on Spunto Cloud. [Details](/docs/configuration)
- **Settings → Statistics.** How long your workers take to be usable, and where that time goes:
  one chart per kind of start and per phase of the setup, over 24 h to 90 days.
  [Details](/docs/workers#watching-a-worker)
- **Retry.** A task that failed before its agent got going (its worker never came up) can be
  started over: `POST /api/tasks/:id/retry`.

- **Questions from the agent.** When Claude Code asks a multiple-choice question, it appears in the
  conversation as options to click, and the task shows **Asks you** in the lists. Answer in a
  click, write your own answer, or simply reply. [Details](/docs/agents#when-the-agent-asks-you)

### Improved

- **Subagents** started by Claude are grouped under their call, one row each, and open on a click.
  Their messages no longer look like the agent's, and the context shown is the session's own.
- **Context compaction** is a discreet marker instead of a long message, and a loaded **skill**
  sits under the call that loaded it.
- **Images in a conversation** keep their place while they load: the timeline no longer jumps.

### Removed

- **Tasks delegated before agent apps** (from before 2026-11, on Claude Code's CLI) can still be
  read, but no longer be resumed: delegate them again.

## 2026-11-21

**On hold, project tags, and Lite without the IDE**

### New

- **On hold.** A review that can wait goes **On hold**, from the task's header or its row: its
  machine is parked and the task leaves the default list for the **On hold** view, with its count.
  Reply, **Wake**, Accept or Drop bring it back; **Back to review** returns it without waking the
  machine. [Details](/docs/agents#on-hold-for-later)
- **Project tags.** Add tags next to a project's name; the Projects table shows them under each
  name, filters on them (every chosen tag must be there), and the search reads them. Setting a tag
  makes no version and rebuilds nothing. By the API: `PUT /api/projects/:id/tags`.
  [Details](/docs/projects#tags)
- **A project without Spunto IDE.** Switch **Spunto IDE** off under the project's extensions: its
  image is built without the editor, **Open IDE** disappears everywhere, and the terminal stays.
  It is part of the image, so changing it makes a new version. [Details](/docs/workers#the-ide)

### Improved

- **Opening a port of a stopped worker** now shows **Workspace is stopped** with a **Start
  workspace** button, then reloads the page you asked for once it is up — instead of “Not
  reachable”. Pages also say when a workspace is still starting, when nothing listens on the port
  (with **Retry**), or when there is no such workspace.

### Fixed

- **Usage no longer freezes Lite.** On a long history, opening **Usage** used to block the whole
  dashboard for seconds. The report is now computed in the background: the page says *Computing
  usage…*, you can leave it, and everything else keeps answering.

## 2026-11-12

**A page for what your agents consumed, and failed tasks that pick up again**

### New

- **Usage** in the sidebar: cost, turns, context sent (and how much was read from cache), tokens
  generated and tool calls over 1, 7, 30 or 90 days or all time; per day, per task (each row leads
  to its conversation), per project, agent and model, and per tool with its errors. Agents that
  report no cost (Codex) show their tokens, and “—” rather than a guessed price.
- **Claude Fable 5.2** in Claude Code's models. It replaces Fable 5.1: a project whose default
  model is Fable 5.1 must pick another before it can be saved; tasks already created keep theirs.
- **Opt-in telemetry**, off by default and with no destination by default: point
  `TELEMETRY_OTLP_ENDPOINT` at your own OTLP collector to receive starts, heartbeats, page views
  and actions — never names, query strings, request bodies or IPs. [Details](/docs/security#telemetry)

### Improved

- **Reply to a failed task** and it picks up again, back in review, with its conversation resumed
  — even if its worker has since gone to another task (both share it). When it can't (worker
  deleted, setup failed, no session), the task says why.
- **Docker inside the workspace comes from the feature.** There is no Docker-in-Docker switch any
  more: listing the `docker-in-docker` feature gives the workspace what it needs, as the
  devcontainer spec says. Projects that had the switch on received the feature on upgrade, with no
  new version and no rebuild. [Details](/docs/projects#docker-inside-the-workspace)

### Fixed

- **Stop then start a worker** and its `postStartCommand` runs again; it used to be skipped.
- **Resources loads in a moment**, even with large Docker volumes: lists are live, CPU and memory
  are refreshed every 15 s, and volume sizes every 10 minutes or on **Measure now**, kept across a
  restart.

## 2026-11-07

**Everything Spunto Cloud shipped in early November, locally**

### New

- **Mistral Vibe**, a third agent next to Claude Code and Codex (`MISTRAL_API_KEY`).
- **The agent's message appears as it writes it.**
- **Tasks without git.** Lite no longer creates a branch, and a task no longer needs a repository:
  the agent makes a branch if it wants one. [Details](/docs/agents#no-git-imposed)
- **In a task's details**: a **Monitoring** block (live CPU and memory, history from 1 hour to 7
  days), the links and files of the conversation with the pull requests among them, the Claude Code
  session (quota, MCP servers, skills, cost per model), and links and metadata set by whoever
  delegated it (`?metadata[k]=v` to filter tasks).
- **Named ports** (a label and a path) in the project form, green on the Machine panel when they
  listen.
- **The dashboard's colour** in **Settings → Appearance**. [Details](/docs/configuration#in-the-dashboard)

### Improved

- **Projects** is a sortable table, favourites first, with a search and shortcuts to a workspace or
  a task.
- **Park after N minutes** and **Keep awake** during a review; the countdown survives a restart of
  Lite. [Details](/docs/agents#during-review-keep-or-park)
