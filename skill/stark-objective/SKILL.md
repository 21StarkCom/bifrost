---
name: stark-objective
runtimes:
  - claude
  - codex
description: >-
  Use when about to write, rewrite or review an EI Objective (the Jira issue
  type Objective): before a frigg create or update of one, or when asked to
  set, reshape or check the Objectives or Key Results of EI.
argument-hint: "[EI-<n> | <intent>] [--review]"
---

## Help

If `$ARGUMENTS` contains a standalone `--help`, `-h`, or `help`,
follow [standard help](../../standards/help.md), then stop.

## Arguments

- `EI-<n>`: an open Objective to review or rewrite.
- `<intent>`: the change that a new Objective names, in your words.
- `--review`: read only. Report the traps, the test and a draft. Write
  nothing to Jira.

# stark-objective

Decision 0049 holds the rules: the levels, the rule list, the 6-question
test, the 17 traps and the 7 parts of the ticket. Decisions 0050 and 0052
change the parts of the ticket. Read the three in full before step 1. When
this skill and a decision disagree, the decision wins.

Read each decision that this skill names from `main` of
21StarkCom/atlassian-management, because a local checkout can be behind:
`ghx api repos/21StarkCom/atlassian-management/contents/decisions/<file> -H 'Accept: application/vnd.github.raw'`.
List the files with `ghx api repos/21StarkCom/atlassian-management/contents/decisions --jq '.[].name'`.
Decision 0049 is `0049-ei-objective-framework.md`.

Name each trap with its words in 0049, so that a reader finds it there.
Write the ticket in plain words, for a reader who is new to the work
(decision 0045).

## Steps

1. **Read.** For `EI-<n>`, read the Objective, its children, its history
   and its comments:
   - `frigg atlassian issue get EI-<n> --json`
   - `frigg atlassian search jql 'parent = EI-<n>' --fields summary,status,assignee --json`
   - `frigg atlassian issue changelog EI-<n> --all`
   - `frigg atlassian issue comments EI-<n>`

   The changelog shows a target that moved, and a Key Result that passed
   while the work sat still. Count the open Objectives of EI:
   `frigg atlassian search jql 'project = EI AND issuetype = Objective AND statusCategory != Done' --fields summary --json`.
2. **Define it in 5 steps.** For a review, find each step in the ticket,
   and write "none" where the ticket has nothing.
   1. Name the change: one outcome, as if it is true, in 45 characters or
      fewer, with no "and".
   2. Prove it: 2 to 4 Key Results, each with a measure, a baseline with
      its period, a target and the days it counts.
   3. Guard it: one pair, a measure that must not get worse.
   4. Pin it down: one owner, an end date 1 to 3 months after the start,
      and Committed or Aspirational.
   5. Bet on it: the Epics, each with the Key Result that it moves. An
      Objective with no Epic is allowed.
3. **Check the 17 traps.** Look for the sign of each trap of 0049 in the
   ticket, its children, its changelog and its comments. For each trap
   that you find, keep its evidence: a quote, a field value, a changelog
   line or a number.
4. **Run the 6-question test.** Answer each question yes or no, with one
   line of evidence. For each "no", split the Objective, move the part to
   the Area as a health metric, or make the part an Epic.
5. **Draft the ticket** from [template.md](template.md). The visible part
   holds the facts that the owner needs to act; the commands go in "How
   to check", which becomes an expand. Put the history and the old text in
   `agent-context-EI-<n>.md`, not in the description.
   - Each number in the draft comes from a command in "How to check", with
     the same window for the baseline and for each result.
   - The pair and "Left out of the count" name items, not kinds.
   - Name no person: write "the assignee". Bets names Epics; list no Task.
   - "Done when" says the condition (each KR with ≤ or ≥, and the pair),
     who checks it, on which date, from which numbers, where the result
     goes, and what Met and Missed mean.
   - Apply the 14 rules of decision 0054: the count as a formula, "average
     per day", one check day, the Jira end state, who is told, the formula
     decides, the pair check by name, a Bets decider, amounts for absolute
     claims, the rounding, date-fixed commands, and no Owner column.
   - Apply the 12 rules of decision 0055: a "Counted" title and the full
     bill line, a check that waits for each source, credits in the count,
     no moves into left-out items, the formula's marker, target cents that
     agree, a spare day, provisional Status, the pair for each window, the
     health metric after the end, who moves a ticket, and Epic titles.
6. **Run the lawyer gate** (decisions 0053, 0054 and 0055). Give the draft path to a
   zero-context subagent with this prompt, and nothing else:

   > You are a cynical, vicious, righteous, smart-ass and brilliant team
   > leader who could have a better career as an attorney for corrupt
   > politicians. Read <path>, the proposed description of the Jira
   > Objective EI-<n>. You have no other context. Run each command in its
   > "How to check" (read-only) and recompute each number. Read each named
   > ticket with `frigg atlassian issue get <KEY> --json` (read-only) and
   > check each claim. Report DEFECTS ONLY, numbered, each with the line
   > quoted, what is wrong, and the evidence: a wrong or irreproducible
   > number; a claim Jira contradicts; a word or rule with two readings; a
   > step with no role, date or place; a person's name; two parts that
   > disagree; a "Done when" a lawyer can argue. Severity: blocker, defect
   > or note. Zero findings is a valid answer.

   Fix each finding, then run the gate once more. Write only at zero
   blockers and zero defects.
7. **Report.** Give one table of the traps (trap, evidence, fix), then the
   test, the gate's findings, then the draft. With `--review`, stop here.
8. **Write it.** Put `TYR_JIRA_ISSUE_WRITES_ENABLE=1` on each frigg write.
   Run each write with `--dry-run` first, then with `--confirm`.
   - Do not change the target of an Objective that has started. A new
     target is a new Objective: close the old one as decision 0033 says.
   - A new Objective: `frigg atlassian issue create --project EI --type Objective --summary "<title>" --markdown-file <draft> --field 'parent={"key":"EI-<Area>"}' --json`.
   - Make the description pretty, as decision 0052 says. frigg's Markdown
     has no panel, status lozenge or expand:
     1. Make the ADF: `frigg atlassian issue update EI-<n> --markdown-file <draft> --dry-run`.
        Save the JSON after the `PUT` line, and keep its `fields` map.
     2. Edit that JSON by hand, by the table "The ADF parts" in
        [template.md](template.md). Do not write a script that builds ADF.
     3. Check it with `jq`: it parses, and its top-level nodes are the
        parts that you meant.
     4. Write it: `frigg atlassian issue update EI-<n> --fields-json <map> --no-notify`.
        The map holds `description`, and `summary` for a new title.
   - A plain rewrite with no ADF parts: `frigg atlassian issue update EI-<n> --markdown-file <draft> --no-notify`.
   - Set the fields with `frigg atlassian issue update EI-<n> --field '<id>=<json>'`.
     The assignee is the owner. Do not set the Owner field
     (`customfield_11156`): it is not on the edit screen of an Objective,
     so the write fails. The Start date (`customfield_10015`) is the start.
     The End date (`customfield_10114`) and `duedate` are the end date.
   - Give a new Objective its option in the field "Objective": follow
     "Upkeep" in decision 0048.
   - Attach `agent-context-EI-<n>.md` as decision 0045 says. frigg has no
     verb that attaches a file.
9. **Read it back.** Run `frigg atlassian issue get EI-<n> --json`. Check
   the title length, each of the 7 parts, the parent, the assignee, the
   three dates and the attachment. Check that each panel, each
   status lozenge and the expand are in the ADF. Repair a missing field with
   `frigg atlassian issue update`, then read it back again.
10. **Look at it.** Open `https://evinced.atlassian.net/browse/EI-<n>` in
   the browser, and check that the panels, the lozenges and the expand
   show.
