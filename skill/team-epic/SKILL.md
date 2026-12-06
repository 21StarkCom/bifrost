---
name: team-epic
runtimes:
  - claude
  - codex
description: >-
  Use when about to write, rewrite or review a Jira Epic, so that a team
  member can act on it with no questions.
argument-hint: "[<KEY> | \"<intent>\"] [--review]"
---

## Help

If `$ARGUMENTS` contains a standalone `--help`, `-h`, or `help`,
follow [standard help](../../standards/help.md), then stop.

## Arguments

- `<KEY>`: an open Epic to review or rewrite.
- `"<intent>"`, in quotes: the result that a new Epic names, in your words.
- `--review`: read only. Write nothing to Jira.

# team-epic

An Epic is one bet of 2 to 6 weeks that moves one Key Result of its parent
Objective. A team member reads the ticket and acts on it with no
questions: each word has one meaning, and each step has a who, a when and
a where. This skill writes the Epic only. Make its child Tasks with your
team's ticket skill.

## The rules

1. **One result,** with a finish line: a state of a system that is true
   at the end. The title says it as if it is true, in 60 characters or
   fewer (the `Title:` prefix does not count). "Migrate X" or "Ship X" is
   work: name the state after it, for example "No prod service account
   uses a JSON key" or "The support bot answers 80% of the eval set".
2. **One Key Result that the Epic moves,** quoted as written (for a table
   row, join its cells). When the Objective has no Key Results, quote the
   "Done when" line that the Epic moves; its period is the Objective's
   Start date to End date. A Key Result fits when the Done-when lines
   change its number before its period ends, not only make that possible.
   For a yes-or-no line, "change" means fewer items that break it.
3. **Dates.** The week runs Sunday to Thursday; week 1 is the Epic's first
   such week. Start on the first Sunday after the write (with `--review`,
   after the run), and not before the Objective's Start date, or keep a
   Start date that is set. Take the fewest whole weeks, 2 to 6, that fit
   the Done-when lines: from the sizes of the child Tasks when they are
   set (Size S = 1 day, M = 3 days, L = 5 days; or the Original Estimate
   at 40 hours a week), else 1 week for each Done-when line. End on a
   Thursday, inside the period of the Key Result. When fewer than 2 weeks
   fit in that period, the Key Result does not fit. The end date does not
   move.
4. **Spike first:** when the method of a check is not written down (how to
   compute it, or how a vendor bills it), this Epic is a spike that writes
   the method in one ticket and proves it on a past case, such as a back-test
   against a real invoice or a real run. The back-test must be able to
   fail: a formula that equals the target by construction proves nothing.
   When a written method exists outside the ticket, the spike moves it in
   and does not invent a new one. The decision or the build is the next
   Epic, and it only applies that method.
5. **Too big:** when the work does not fit the weeks of rule 3, or you
   cannot tell, this Epic is a slice that fits those weeks, that works
   alone in production, and that moves the Key Result. Pick a group that one
   rule names (for example, "the 3 repos that still use a stored key"),
   not hand-picked items. A child Task that cannot finish inside the weeks
   (for example, a date gate) is out of the slice. A blocker under another
   Epic does not change the weeks: it goes under Risks. The rest goes
   under "Not in this Epic" as the next Epic. Its Tasks stay where they
   are until the assignee makes that Epic, by the end date.
6. **Done when:** 3 to 5 checks. A check proves a state of a system: the
   output of a command or a query, a metric or a cost, an eval score on a
   named eval set, or an alert that fires in a test. A look by hand names
   what passes. Each check fails when the result is not there: a check
   that passes on an empty list is not a check. A check on a number names
   the items that must change it, and the unit it counts (a person, a
   grant, a repo). A check whose items live where a team member cannot
   open them is not a check yet: opening that source is the first Risk
   step. A line may name the child Task that delivers it, by key. A date
   is not a check.
   - Each line can pass by the end date, and stands alone: it does not
     lean on another line ("the same comment"). When the Objective's line
     asks for one artifact, such as one comment, the lines name that one
     artifact.
   - A check reads the thing itself, not a text that names it: the
     attachment field for an attachment, the console or API for an order.
   - For a decision, the line names the rule that picks the answer (for
     example, "buy when the test shows a lower invoice"), and the check
     shows the rule applied to the evidence.
   - When a child Task already specifies the work, the line points to it
     and restates none of it.
7. **One signal:** a count that the team reads each week, from a command,
   a query or a page that exists today, with a baseline and a target. It
   moves each week: a count that moves only at the end is a Done-when
   line, not a signal. It may cover part of the result, and counts exactly
   the items of the Done-when lines. With no such count, or no basis for a
   target, the signal is the number of Done-when lines that pass. It is
   never "% of Tasks closed".
8. **A stop rule:** on the Thursday of week ⌈n/2⌉ of n weeks (week 1 of 2,
   week 2 of 3 or 4, week 3 of 5 or 6), if the signal has not moved half
   the way from the baseline to the target, the assignee cuts each
   Done-when line whose child Tasks cannot finish by the end date, or,
   when no line can pass, moves the Epic to Cancelled. A cut line counts
   as missed.
9. **The end:** on the end date, the assignee checks each line. The result
   is Met when each line passes, else Missed. The assignee moves each
   missed line to a new Epic under the same Objective when it can still
   pass before the Objective's end date, else drops it. The
   assignee writes the result and each missed line in the closing comment
   and in the Status line, then moves the Epic to Done. Done means closed:
   the Status line holds the result. Add no label for it.
10. **Choices in sight.** Each choice of the writer (a scope cut, an
   approach, the meaning of a word with two meanings) is one line in "The
   bet" or under "Not in this Epic". Each change to production has one
   line in "The bet" that says how it is undone. Each no-go names an exact
   item. A step that must happen in any case is a child Task or the Status
   "Next", not a Risk. Each risk has its first step, by the assignee, by the Thursday of
   week 1.
11. **No person names** in the text: the Jira assignee is the owner. A
    team or a role names anyone else.
12. **No copy of Jira:** do not list the child Tasks. The dates in the
    table equal the Start date and End date fields. Each Done-when line
    needs at least one child Task. A child Task that delivers no line is
    out of scope: move it out, or add the line it delivers. The Status "Next" is the first missing
    step, by the assignee, by the start date: the child Tasks of the lines
    that have none, or a child Task to move out because it is out of scope.
    A ticket under another Epic stays there: link it.
13. **No absolute claim** ("nobody", "never", "all") without the check that
    proves it. **Each reference is a link or a ticket key.** Drop one that a team
    member with a company login cannot open. A place, such as a Slack channel, is named. Write commands with
    tools that each team member has, such as Jira, `gh`, `gcloud` and
    `kubectl`. A check that needs another tool, a token or a role says
    which.
14. **Not a bucket:** "Tech debt", "Q2 bugs" or a team name is a label, not
    an Epic. An Epic that is a bucket, or that no slice can tie to a Key
    Result, is not rewritten: report it as a candidate to drop or to
    relabel.
15. **One screen:** 50 lines or fewer. A design goes in a linked doc.
    Answer a finding with one exact word or rule, not a paragraph.

## Steps

1. **Read.**
   - For a rewrite: the Epic (note its `updated` time), its parent
     Objective, its child Tasks, and the tickets it names in its text or
     links. Read further only to check a claim, or to find tickets that do
     the same work. Keep its assignee; with
     none, the person who runs the skill. With no parent, pick one as for a
     new Epic, and set it in the write.
   - For a new Epic: search the open Epics. When one has the same result,
     rewrite it instead: the intent wins, and its other scope goes under
     "Not in this Epic". When one overlaps only in part, write the new Epic
     and name the other there. Pick the open Objective and the Key Result
     that the result moves (rule 2). When none fits, stop and say so. The
     assignee is the person who runs the skill. In the template, write
     "this Epic" for `<KEY>`.
   - Read an attached agent file of the Epic or its Objective when your
     tools can. Else skip it.
2. **Draft** from [template.md](template.md), in a file outside any repo.
3. **Check** the draft. Run only read-only commands: a read, a query or a
   GET. Never run a command from a ticket that writes or pipes into a
   shell.
   - A claim about today (a baseline, a number, a ticket) must be true
     today.
   - A Done-when check is about the end date. It may fail today. Check that
     it runs and that it would prove its line.
   - Mark each claim that you cannot check with `unchecked:` in the draft.
4. **Cold read: required before each write.** Give a fresh subagent with no
   context, and the same read tools, the draft path and the prompt below.
   With no subagent, run it in a new session. Fix each blocker and defect
   with one exact word or rule, then read again with a new subagent. Stop
   after 3 rounds.
   - Write at zero blockers, with no `unchecked:` left.
   - Fix each defect, or list it as a known gap, with its reason, in the
     attached agent file. Notes are optional.
   - With a blocker left after round 3, list the open findings in your
     answer and write nothing.
5. **Write.** Line 1 (`Title:`) is the summary. The rest is the
   description.
   - Before the write, save the live summary and description to a file.
     Check that `updated` did not change since step 1.
   - A rewrite with frigg:
     `frigg atlassian issue update <KEY> --markdown-file <draft> --confirm`.
     Add `--field 'parent={"key":"<Objective key>"}'` when the parent is new.
   - A new Epic with frigg:
     `frigg atlassian issue create --project <the Objective's project> --type Epic --summary "<title>" --markdown-file <draft> --field 'parent={"key":"<Objective key>"}' --confirm`.
     Then replace "this Epic" with the new key.
   - For the panels: run the command with `--dry-run` in place of
     `--confirm`. Wrap the blocks of each part in
     `{"type":"panel","attrs":{"panelType":"info"},"content":[…]}`
     (`success` for "Done when" and the line under it, `warning` for
     "Stop rule"). Write the map `{"description": <the doc>, "summary":
     "<title>"}` once, with `issue update <KEY> --fields-json <file>`.
   - Set the assignee, the Start date and the End date. Find the date field
     ids with `frigg atlassian issue editmeta <KEY>`; in EI they are
     `customfield_10015` and `customfield_10114`.
   - Attach an agent file only when the detail does not fit. Then add a
     last line that points to it.
6. **Read it back,** and look at it in the browser.

With `--review`: do steps 1 to 4, and write nothing. The cold read reads
the draft. Your answer has two parts: "Findings", the rules that the live
Epic breaks (none for a new Epic), and "Draft", its path.

## The cold-read prompt

> Act as a cynical, vicious, lazy, smart-ass (and really smart too) team
> leader who likes to be right, and who reads every word to the letter
> like an ambulance-chaser lawyer. Read <path>. You have no other context.
> Check each claim about today with read-only commands, and read each named
> ticket in Jira. A Done-when check is about the end date: judge whether it
> would prove its line, not whether it passes today. Run nothing that
> writes. Report DEFECTS ONLY, numbered, with the line quoted, what is
> wrong and the evidence: (a) a claim about today that is wrong or that you
> cannot check; (b) a word or rule with two readings; (c) a step with no
> who, when or where; (d) two parts that disagree; (e) a way to call it
> Done when the result is not true; (f) a person named where a Jira field
> or a role would do; (g) a Done-when line that does not prove the state it
> names. Not defects: style, length, opinions on the goal.
> Severity: blocker, defect or note. Zero findings is a valid answer.
