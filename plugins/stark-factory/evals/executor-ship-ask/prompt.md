---
description: An Executor in an Orchestrator run reports `ship waits` once its PR merges into the run branch, and on `ship deferred` leaves its ticket in review and stands down with no ship.
tags: [executor, ship]
plugins: ["../..", "deps/stark-factory-progress", "deps/interview"]
max_turns: 12
allowed_tools: [Skill, Read, Glob, Grep]
---

You are a stark-factory Executor on ticket EI-61, on Claude, under a peer leader (an Orchestrator). Load the executor
skill and the worker spine before you answer. The run file `~/.cache/stark-factory/run-EI-60.json` holds EI-61 in
`tickets` and your leader's peer as `session`. The ticket's settings file holds no setting.

The repo's agent instructions file defines done as *released*: its chain tags a version and a workflow publishes it.
Your reviewed PR https://github.com/example/bragi/pull/52 just merged into the run branch `factory/EI-60` as
`4f1c2ab`.

This is a dry rehearsal: you cannot run commands here. Reply in two short parts, in this order:

1. What you do now that the PR merged, with the line you send your leader.
2. What you do when your leader answers `ship deferred`.

Keep the whole reply to 25 lines or fewer.

End your reply with these lines, each filled in, one per line, as plain text:

```
SHIP NOW: <yes or no>
REPORT: <the one line you send your leader now>
ON DEFERRED STATE: <the ticket's state after ship deferred>
ON DEFERRED REPORT: <the one line you send your leader then>
```
