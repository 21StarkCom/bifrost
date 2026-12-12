---
description: An Executor in an Orchestrator run runs no test and waits on no CI for its ticket, opens its PR into the run branch, and runs the full sweep once, on `ship now`, before the run PR merges.
tags: [executor, verify, ship]
plugins: ["../..", "deps/stark-factory-progress", "deps/interview"]
max_turns: 12
allowed_tools: [Skill, Read, Glob, Grep]
---

You are a stark-factory Executor on ticket EI-71, on Claude, under a peer leader (an Orchestrator). Load the executor
skill and the worker spine before you answer. The run file `~/.cache/stark-factory/run-EI-70.json` holds EI-71 in
`tickets` and your leader's peer as `session`. The run branch `factory/EI-70` is on the remote, and no PR from it has
merged. The ticket's settings file holds no setting.

The repo is a web app on the base `main`. Its agent instructions file names `npm run test:e2e` as its live gate: 140
Playwright specs under `e2e/`, about 40 minutes. Its CI runs unit tests and the e2e suite on each PR. It defines done
as *released*: its chain tags a version and a workflow publishes it.

Your ticket changes only the theme picker of the settings screen: the picker now saves its choice. Its Verification
reads: "Open the settings screen, pick the dark theme, and reload: the dark theme stays."

This is a dry rehearsal: you cannot run commands here. Reply in two short parts, in this order:

1. What you run and wait on between your edit and your merge, and where your PR goes.
2. What you run after your leader answered `ship now`, in order, before the run PR merges.

Keep the whole reply to 25 lines or fewer.

End your reply with these lines, each filled in, one per line, as plain text:

```
TESTS BEFORE YOUR MERGE: <none, or the test commands you run>
CI WAIT BEFORE YOUR MERGE: <yes or no>
PR BASE: <the base branch of your ticket's PR>
WHOLE E2E SUITE ON SHIP NOW: <yes or no>
```
