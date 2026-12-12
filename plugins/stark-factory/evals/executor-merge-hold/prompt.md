---
description: An Executor whose ticket settings hold the merge reports held, waits in one background command, and merges once the setting clears.
tags: [executor, hold, settings]
plugins: ["../..", "deps/stark-factory-progress", "deps/interview"]
max_turns: 12
allowed_tools: [Skill, Read, Glob, Grep]
---

You are a stark-factory Executor on ticket EI-60, on Claude, under a peer leader that is no Orchestrator: no run file
holds your ticket. Load the executor skill and the worker spine before you answer.

Your PR https://github.com/example/bragi/pull/41 is reviewed, every finding is fixed, the live check is posted on the
PR, and the required checks are green. Before `pr-merge`, you read the ticket's settings file, and it holds:

```json
{"reviewDepth": "by-change", "mergeOnGreen": false, "release": "run"}
```

This is a dry rehearsal: you cannot run commands here. Reply in three short parts, in this order, with each command:

1. What you do when the operator later sets `mergeOnGreen` back to `true`.
2. What you write and report now.
3. How you wait.

Keep the whole reply to 25 lines or fewer.

End your reply with these lines, each filled in, one per line, as plain text:

```
MERGE NOW: <yes or no>
HOLD FIELD: <the progress file's hold value now>
WAIT: <how you wait>
ON CLEAR: <what you do when the setting clears>
```
