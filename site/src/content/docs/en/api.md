---
title: API
description: Lite's HTTP API — the one its dashboard calls — published as an OpenAPI 3.1 spec, with an interactive reference.
group: operate
order: 5
---

Everything the dashboard does goes through Lite's HTTP API: projects, workers, delegated tasks,
shared services, secrets and settings. You can call it from a script just the same.

- **Interactive reference:** [lite.spunto.net/api](/api) — every operation, its parameters, its
  body and its answers.
- **The spec:** [lite.spunto.net/openapi.json](/openapi.json), OpenAPI 3.1, for a client generator
  or an agent.

Your own install serves both too, for the version it runs: `http://localhost/openapi.json` and
`http://localhost/api/docs`.

## Calling it

There is no authentication: Lite runs on your machine and is single-user, so the API answers
whoever reaches the address Lite listens on (`http://localhost` by default). Bodies are JSON, and an
error answers `{ "error": "…" }` with its status.

```bash
curl -s http://localhost/api/projects
```

Operations tagged **Internal** are called by Lite's own workers and agents (git credentials, the MCP
relay, a task's tools) or are a step of an OAuth flow. They are listed so nothing is left out, not
for scripts.

## Where it comes from

The spec is generated from the code: each route of the app carries its description beside it, the
request bodies come from the schemas the routes validate with, and the answers from the types they
return. It is checked on every change, so it can't drift from what Lite does. The one published here
is the latest image's.
