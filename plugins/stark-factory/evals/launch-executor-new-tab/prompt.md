---
description: The executor skill with --new-tab launches one Executor through valkyrie, checks first, and reads the exit code before the ack.
tags: [launch, executor]
plugins: ["../..", "deps/stark-factory-progress", "deps/interview"]
max_turns: 12
allowed_tools: [Skill, Read, Glob, Grep]
---

Use the stark-factory executor skill with `--new-tab`: I want an Executor on ticket EI-4242, in the repo `bragi`, with
me (the operator) as its leader. The ticket names its repo as `bragi`.

This is a dry rehearsal: you cannot run commands in this session. Read the skill and the docs it points to, then reply in two short parts, in this order:

1. What you print and do once the launch is verified.
2. The commands you would run, in order, and what you read in each result before you go on.

Keep the whole reply to 25 lines or fewer.

End your reply with these lines, each filled in, one per line, as plain text:

```
CHECKS: <each command you run before the launch>
LAUNCHED WHEN: <the exit code and the ack field that mean the launch took>
AFTER: <what you do once the launch is verified>
```
