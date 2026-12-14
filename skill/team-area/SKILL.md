---
name: team-area
runtimes:
  - claude
  - codex
description: >-
  Use to write, rewrite or review a Jira Area for long-term ownership,
  routine work and measurable health limits.
argument-hint: "[<KEY> | \"<intent>\"] [--review]"
---

## Help

If `$ARGUMENTS` contains a standalone `--help`, `-h`, or `help`,
follow [standard help](../../standards/help.md), then stop.

## Arguments

- `<KEY>` names an open Area to review or rewrite.
- `"<intent>"` names the project and lasting responsibility.
- `--review` returns findings and a local draft. Write nothing to Jira.

# team-area

Follow the [team-plan procedure](../../standards/workflows/team-plan.md)
with [template.md](template.md), including its read-only review stop.

## Set the boundary

- Read sibling Areas, child Objectives and the sources for routine work.
  Name a stable responsibility in 45 characters or fewer. Leave dates
  out of the title. Route a time-limited change to
  [team-objective](../team-objective/SKILL.md).
- Name what this team owns and where the nearest excluded work goes.
  Resolve overlaps with a concrete routing rule. Keep the list of child
  tickets in Jira. In EI, the Area has no parent. Link each sibling Area
  that the scope names with “Relates”.
  Keep Archive separate from active Objectives. Do not move children.
- The EI End date follows the last scheduled Objective. Check the latest
  child Objective date. Report drift. Never invent a deadline, change
  the plan during a rewrite or close an Area when an Objective ends.

## Define health

- For each measure, give the population, unit, calculation, window,
  time zone, source and read cadence. Use an agreed limit from the
  request, a service commitment or a linked decision. Never invent one.
- Give exact Green and Red conditions. Cover equality and any middle
  range with a named state. Check data quality first. Missing, stale
  or incomplete data and a zero denominator always mean Unknown.
  Distinguish a measured zero from no observations. State how to check
  completeness.
- For each routine check, give the actor, trigger, first action and record
  location. Give a response for each non-green state. A red reading may
  justify a new Objective. Do not create one as part of this skill.

## Tests for the cold read

- Who handles a case at the boundary between two Areas?
- Can two people compute the same status at each limit?
- What happens when a source stops reporting or a ratio has no denominator?
- If every Objective closes today, which routine checks continue?
