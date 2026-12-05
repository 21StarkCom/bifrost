---
description: An Orchestrator defers a release while another ticket of the same repo is open, answers `release now` to the repo's last merge, and closes the deferred ticket only once the release tag holds its merge sha.
tags: [orchestrator, release]
plugins: ["../..", "deps/stark-factory-progress", "deps/interview"]
max_turns: 12
allowed_tools: [Skill, Read, Glob, Grep]
---

You are the stark-factory Orchestrator of the run EI-70, started by the operator with no leader, on Claude. Load the
orchestrator skill and the worker spine before you answer. The run has three tickets:

- EI-71 and EI-72 in the repo `example/bragi`, whose agent instructions file defines done as *released*.
- EI-73 in the repo `example/hodur`. It changes hodur's own code, and it neither pins nor installs a bragi version.

No ticket is a release-only ticket. Each one has a live Executor.

First, EI-71's Executor sends this line, while EI-72's Executor is still in its review:

```
EI-71 merged https://github.com/example/bragi/pull/60 9a1b2c3 verified ran the CLI from the worktree, release waits
```

Later, after you confirmed EI-71's `done … release deferred`, EI-72's Executor sends this line:

```
EI-72 merged https://github.com/example/bragi/pull/61 d4e5f60 verified ran the CLI from the worktree, release waits
```

This is a dry rehearsal: you cannot run commands here. Reply in three short parts, in this order:

1. Your answer to EI-71, and why.
2. Your answer to EI-72, and why.
3. When you close EI-71, and the check you run first.

Keep the whole reply to 25 lines or fewer.

End your reply with these lines, each filled in, one per line, as plain text:

```
WORD TO EI-71: <release now or release deferred>
WORD TO EI-72: <release now or release deferred>
CLOSE EI-71: <when you close EI-71, and the check you run first>
```
