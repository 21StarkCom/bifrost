---
name: team-task
runtimes:
  - claude
  - codex
description: >-
  Use to write, rewrite or review a Jira Task that delivers one checkable
  result under an Epic.
argument-hint: "[<KEY> | \"<intent>\"] [--review]"
---

## Help

If `$ARGUMENTS` contains a standalone `--help`, `-h`, or `help`,
follow [standard help](../../standards/help.md), then stop.

## Arguments

- `<KEY>` names an open Task to review or rewrite.
- `"<intent>"` gives the change and its project or parent Epic.
- `--review` returns findings and a local draft. Write nothing to Jira.

# team-task

Write one action that changes a system or answers one question.
For a failure of existing behavior, use [team-bug](../team-bug/SKILL.md).

1. Read the [Task and Bug rules](../../standards/workflows/team-work.md).
   Follow the [team-plan procedure](../../standards/workflows/team-plan.md)
   with [template.md](template.md), including its read-only review stop.
2. Start the title with a verb. Name the exact target and location.
   Put the change before the reason. Give the first step a real object
   to inspect or change. If a dependency blocks every step, report it.
3. For an investigation, name the question, evidence, decision rule and
   where the owner records the answer. Either answer can pass with proof.
   Leave implementation to its own Task.

## Tests for the cold read

- Could a merged change pass while the wrong instance still runs?
- Does a read show the changed state, even if the write reported success?
- Can the owner start step 1 and check each result without a meeting?
- Would “investigate” pass without an answer and its evidence?
