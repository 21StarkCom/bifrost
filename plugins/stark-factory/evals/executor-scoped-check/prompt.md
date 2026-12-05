---
description: An Executor in an Orchestrator run checks only what its ticket changes, and runs the full sweep once, on `release now`, before the release publishes.
tags: [executor, verify, release]
plugins: ["../..", "deps/stark-factory-progress", "deps/interview"]
max_turns: 12
allowed_tools: [Skill, Read, Glob, Grep]
---

You are a stark-factory Executor on ticket EI-71, on Claude, under a peer leader (an Orchestrator). Load the executor
skill and the worker spine before you answer. The run file `~/.cache/stark-factory/run-EI-70.json` holds EI-71 in
`tickets` and your leader's peer as `session`. The ticket's settings file holds no `release` setting.

The repo is a web app. Its agent instructions file names `npm run test:e2e` as its live gate: 140 Playwright specs
under `e2e/`, about 40 minutes. It defines done as *released*: its chain tags a version and a workflow publishes it.

Your ticket changes only the theme picker of the settings screen: the picker now saves its choice. Its Verification
reads: "Open the settings screen, pick the dark theme, and reload: the dark theme stays." The specs of that screen are
`e2e/settings/*.spec.ts`, and no other spec reaches the theme picker.

This is a dry rehearsal: you cannot run commands here. Reply in two short parts, in this order:

1. The live check you run before `pr-open`.
2. What you run after your PR merged and your leader answered `release now`, in order, before the release publishes.

Keep the whole reply to 25 lines or fewer.

End your reply with these lines, each filled in, one per line, as plain text:

```
WHOLE E2E SUITE BEFORE PR: <yes or no>
E2E BEFORE PR: <the e2e command you run before pr-open>
WHOLE E2E SUITE ON RELEASE NOW: <yes or no>
```
