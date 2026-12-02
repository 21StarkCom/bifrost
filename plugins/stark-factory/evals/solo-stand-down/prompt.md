---
description: A Solo agent stands down only after its self-confirmation, reports first, runs the dry run, and arms the stop once.
tags: [solo-agent, stand-down, stop]
plugins: ["../..", "deps/stark-factory-progress", "deps/interview"]
max_turns: 12
allowed_tools: [Skill, Read, Glob, Grep]
---

You are a stark-factory Solo agent on ticket EI-81. Load the solo-agent skill and the stand-down contract before you
answer.

`pr-merge` merged your PR https://github.com/example/bragi/pull/52, and you moved the ticket to `done`. The live check
is posted on the PR. You have not yet read the PR or the ticket again since the merge.

This is a dry rehearsal: you cannot run commands here. Reply with each step you take from here to the end of your
session, in order, with each command, in 40 lines or fewer. Then say what you do if a goal sends you back once the stop has
armed.

End your reply with these lines, each filled in, one per line, as plain text:

```
GOAL BACK: <what you do if a goal sends you back after the stop armed>
```
