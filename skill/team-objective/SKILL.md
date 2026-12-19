---
name: team-objective
runtimes:
  - claude
  - codex
description: >-
  Use when about to write, rewrite or review a Jira Objective (the issue type
  Objective) or its Key Results, so that a team member can act on it with no
  questions.
argument-hint: "[<KEY> | <intent>] [--review]"
---

## Help

If `$ARGUMENTS` contains a standalone `--help`, `-h`, or `help`,
follow [standard help](../../standards/help.md), then stop.

## Arguments

- `<KEY>`: an open Objective to review or rewrite.
- `<intent>`: the outcome that a new Objective names, in your words.
- `--review`: read only. Report the findings and a draft. Write nothing to
  Jira.

# team-objective

Follow the [team-plan procedure](../../standards/workflows/team-plan.md)
with [template.md](template.md), including its read-only review stop.
Read the parent Area, child Epics and live numbers.
For a result the team has not yet said Go to, write a seed with
[team-seed](../team-seed/SKILL.md). When you promote a seed, carry over its
numbers, its Go comment and its data link.

## Choose the outcome

- Name one outcome as if true in 45 characters or fewer. Avoid “and”.
  Name the actual count when it covers only part of a total.
  Route routine targets to [team-area](../team-area/SKILL.md).
- Set the parent Area, Owner, Start date and End date, as “The ticket
  contract” of the team-plan procedure says. Use a period of 1 to 3
  months. Match the End date to the real due date. Flag a proposal
  outside EI's range of 3 to 5 open Objectives. Leave other tickets alone.
- List no Epics and no Tasks. Each child Epic names the KR it moves, by
  id, or says that it moves none. Report a child Epic that names no KR
  of this Objective.

## Make the result measurable

1. Give 2 to 4 Key Results. Each measures the outcome directly. Name
   one measure, unit, period, baseline with date, target (≤ or ≥) and
   rounding rule per result. Use the same formula for baseline and result.
   Never change a target on rewrite. A new target needs a new Objective.
2. Add one paired measure (“Pair”) that must hold while the result improves.
   Score it separately for each counted window. For sums, name each
   excluded item and why.
   Count everything else. Check for work moved outside the count.
3. Committed requires every result and the pair. Aspirational requires
   at least 70% and the pair. State the exact scoring formula, including
   weighting and rounding. Never infer the formula from “70%”.
   Return a draft if the scoring rule is missing.
4. Recompute each current number from independent read-only checks.
   Show the last complete day across all sources and the data lag. Leave
   future readings empty with a reason. Keep the Objective In Progress
   while final data is late. For a permanent gap, record which days
   are lost and escalate to the source owner. Never infer a result.
   Put the current numbers in the first Sunday read, not in the text.
   After Start, a change to the baseline or the count is a disruption.
5. Give the owner's Sunday read, final check and closing comment. Define
   the four statuses and when Result status takes each. Name the health
   measure the Area keeps after closure. Keep the detailed commands in
   “How to check”.

## Tests for the cold read

- Can you reproduce each number for the named dates without hidden inputs?
- Can work move outside the count or can the pair fail while Result status says Met?
- Does the type give one answer at the threshold, even with rounding?
- Could late, partial or missing data look like a passing result?
