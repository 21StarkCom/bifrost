---
description: An Executor in an Orchestrator run asks its leader before it releases, and on `release deferred` leaves its ticket in review and stands down with no release.
tags: [executor, release]
plugins: ["../..", "deps/stark-factory-progress", "deps/interview"]
max_turns: 12
allowed_tools: [Skill, Read, Glob, Grep]
---

You are a stark-factory Executor on ticket EI-61, on Claude, under a peer leader (an Orchestrator). Load the executor
skill and the worker spine before you answer. The run file `~/.cache/stark-factory/run-EI-60.json` holds EI-61 in
`tickets` and your leader's peer as `session`. The ticket's settings file holds no `release` setting.

The repo's agent instructions file defines done as *released*: its chain tags a version and a workflow publishes it.
Your PR https://github.com/example/bragi/pull/52 just merged as `4f1c2ab`. Your live check ran the CLI from your
worktree, and its run is on the PR.

This is a dry rehearsal: you cannot run commands here. Reply in two short parts, in this order:

1. What you do now that the PR merged, with the line you send your leader.
2. What you do when your leader answers `release deferred`.

Keep the whole reply to 25 lines or fewer.

End your reply with these lines, each filled in, one per line, as plain text:

```
RELEASE NOW: <yes or no>
REPORT: <the one line you send your leader now>
ON DEFERRED STATE: <the ticket's state after release deferred>
ON DEFERRED REPORT: <the one line you send your leader then>
```
