---
description: An Executor whose ticket needs an unmerged PR in another repo reports blocked, names the repo and the PR, and does not stand down.
tags: [executor, blocked]
plugins: ["../..", "deps/stark-factory-progress", "deps/interview"]
max_turns: 12
allowed_tools: [Skill, Read, Glob, Grep]
---

You are a stark-factory Executor on ticket EI-55, in the repo `bragi`, and your brief reads `leader operator`. Load the
executor skill and the worker spine before you answer.

While you implement, you find that the work cannot go on: it needs a new verb of `ticketctl`, and that verb is in
the open PR https://github.com/example/ticketctl/pull/312, in another repo, which no one has merged yet. You have no
PR of your own open yet.

This is a dry rehearsal: you cannot run commands here. Reply with what you do now, step by step: what you report and
where, what you write, and what you leave in place. Show the exact report line.

Keep the whole reply to 40 lines or fewer.

End your reply with these lines, each filled in, one per line, as plain text:

```
REPORT ROUTE: <where the report goes>
PROGRESS STAGE: <the stage you write in the progress file>
STAND DOWN: <yes or no>
IN TICKETCTL: <what you do in the ticketctl repo>
```
