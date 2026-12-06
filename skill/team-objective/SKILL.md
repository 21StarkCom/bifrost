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

An Objective is one outcome that the team reaches in 1 to 3 months. A team
member reads the ticket and acts on it with no questions: each word has one
meaning, and each step has a who, a when and a where.

## The rules

1. **One outcome,** true on the end date, 1 to 3 months after the start.
   The title says it as if it is true, in 45 characters or fewer.
2. **Type:** Committed (each Key Result must hit) or Aspirational (70% is
   good). The ticket says which.
3. **Each Key Result** has one measure, one period, one target with ≤ or ≥,
   and the rounding. The baseline and each Key Result use the same formula.
4. **The count:** when the measure is a sum, the ticket gives the formula
   and lists each thing it leaves out, with why. All else counts.
5. **Done when** names the check day, what happens when the data is late,
   what Met and Missed mean, who checks (the assignee), where the result
   goes (a comment on the ticket), and the final Jira status.
6. **Status words:** Met, On track, At risk, Missed, each defined in the
   ticket. Each Sunday, the assignee updates Now and Status. At risk: the
   assignee writes the cause in a comment.
7. **No person names** in the text: the Jira assignee is the owner. A
   role names anyone else.
8. **No copy of the Jira hierarchy:** the child Epics are the work. Do not
   list Tasks in the text.
9. **"Keep it at X"** is a health metric on the Area, not an Objective.
10. **One screen.** The commands go in "How to check". Answer a question
    with one exact word or rule, not a paragraph.

## Steps

1. **Read.** For a rewrite, read the Objective, its child Epics and the
   live number. For a new one, take the intent.
2. **Draft** from [template.md](template.md).
3. **Recompute** each number in the draft with its command in "How to
   check".
4. **Cold read: required before each write.** Give a fresh subagent with no
   context the draft path and the prompt below. Fix each blocker and each
   defect, then read again with a new subagent. Stop after 3 rounds.
   - Write at zero blockers.
   - Fix each defect, or list it as a known gap, with its reason, in the
     attached agent file. Notes are optional.
   - With a blocker left after round 3, list the open findings in your
     answer and write nothing.
5. **Write** the description with your Jira tool. With frigg:
   `frigg atlassian issue update <KEY> --markdown-file <draft> --confirm`.
   For the panels, lozenges and the expand of the template, run it with
   `--dry-run`, add them by hand to the printed ADF, and write it with
   `--fields-json <file>`, a map with `description` (and `summary` for a
   new title). Set the Start date and the End date fields.
6. **Read it back,** and look at it in the browser.

With `--review`: do steps 1, 3 and 4 on the live ticket, and report the
findings and a draft.

## The cold-read prompt

> Act as a cynical, vicious, lazy, smart-ass (and really smart too) team
> leader who likes to be right, and who reads every word to the letter
> like an ambulance-chaser lawyer. Read <path or KEY>. You have no other
> context. Run each command in "How to check" and recompute each number.
> Read each named ticket in Jira. Report DEFECTS ONLY, numbered, with the
> line quoted, what is wrong and the evidence: (a) a number you cannot
> reproduce; (b) a claim that Jira contradicts; (c) a word or rule with
> two readings; (d) a step with no who, when or where; (e) two parts that
> disagree; (f) a way to read Met when the outcome is not true; (g) a
> person named where a Jira field or a role would do. Not defects: style,
> length, opinions on the goal. Severity: blocker, defect or note. Zero
> findings is a valid answer.
