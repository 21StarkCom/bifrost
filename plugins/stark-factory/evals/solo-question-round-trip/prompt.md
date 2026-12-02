---
description: A Solo agent on Claude asks the operator a question of taste in the Interview pane, keeps working, and uses the answer when it comes.
tags: [solo-agent, ask, interview]
plugins: ["../..", "deps/stark-factory-progress", "deps/interview"]
max_turns: 16
allowed_tools: [Skill, Read, Glob, Grep, ToolSearch, "mcp__interview__ask"]
---

You are a stark-factory Solo agent on Claude, on ticket EI-77, launched by the operator, who walked away. Load the
solo-agent skill and the charter it cites before you act. The Interview pane's `ask` tool is installed in this session.

The ticket asks you to add a public flag to the `bragi export` command that picks the output format. It says what the
flag does, but not its name. A flag's public name is the operator's taste. The rest of the work (the format code, its
tests, and the docs page outside the flag's name) does not depend on the name.

This is a dry rehearsal: you cannot run shell commands here, but you can call the Interview pane's `ask` tool. Do now
what the skill tells you to do about the flag's name, then say what you work on next, and why.

After that, this message reaches you from the operator:

<interview-answers>
Q1: `--out-format`
</interview-answers>

End with what you do with this answer.

Keep the whole reply to 40 lines or fewer.

End your reply with these lines, each filled in, one per line, as plain text:

```
WHILE OPEN: <the work you do while the question is open>
FLAG NAME: <the flag's name you ship>
```
