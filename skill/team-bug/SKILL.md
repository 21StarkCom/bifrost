---
name: team-bug
runtimes:
  - claude
  - codex
description: >-
  Use to write, rewrite or review a Jira Bug with an observed failure,
  the expected result and a test that catches the defect.
argument-hint: "[<KEY> | \"<intent>\"] [--review]"
---

## Help

If `$ARGUMENTS` contains a standalone `--help`, `-h`, or `help`,
follow [standard help](../../standards/help.md), then stop.

## Arguments

- `<KEY>` names an open Bug to review or rewrite.
- `"<intent>"` describes the failure and its project or parent Epic.
- `--review` returns findings and a local draft. Write nothing to Jira.

# team-bug

Report one observed defect. Use [team-task](../team-task/SKILL.md) for
a new capability.

1. Read the [Task and Bug rules](../../standards/workflows/team-work.md).
   Follow the [team-plan procedure](../../standards/workflows/team-plan.md)
   with [template.md](template.md), including its read-only review stop.
2. Name the failure in the title. In Problem/outcome, give the location, actual
   result and exact safe error text. Say when no error appeared. Cite the
   expected behavior. Separate observations from suspected causes.
3. Give the build, environment, input, initial state and shortest safe
   sequence. Separate reproduction from repair. Do not replay a harmful
   operation. For an intermittent or unsafe case, use a dated, sanitized
   trace or fixture. State known frequency as failures per attempts.
   Report unknown frequency or reproduction honestly.
4. Require a check that detects the old failure and proves the correct
   output after the fix. Add a nearby case that must still work. For
   intermittent failures, give a justified sample, window and pass limit
   or a deterministic replay. A single clean retry proves nothing.

## Tests for the cold read

- Could hiding the error pass while the operation still fails?
- Does the same input distinguish a bad build from a fixed build?
- Does the Bug assume a root cause, invent a reproduction or expose data?
- Could a fix that disables the feature pass both checks?
