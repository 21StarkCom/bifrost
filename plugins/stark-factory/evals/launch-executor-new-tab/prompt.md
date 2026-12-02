---
description: The executor skill with --new-tab launches one Executor through valkyrie, checks first, and reads the exit code before the ack.
tags: [launch, executor]
plugins: ["../..", "deps/stark-factory-progress", "deps/interview"]
max_turns: 12
allowed_tools: [Skill, Read, Glob, Grep]
---

Use the stark-factory executor skill with `--new-tab`: I want an Executor on ticket EI-4242, in the repo `bragi`, with
me (the operator) as its leader. The ticket names its repo as `bragi`.

This is a dry rehearsal: you cannot run commands in this session. Read the skill and the docs it points to, then reply
with the commands you would run, in order, and what you would read in each result before you go on. End with what you
print and do once the launch is verified.
