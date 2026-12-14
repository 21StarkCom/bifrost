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

An Epic is one bet that moves one Key Result of its parent Objective
inside the period of that Key Result. This skill writes the Epic only.
Use [team-task](../team-task/SKILL.md) for a child Task.

## The rules

1. **One result,** with a finish line: a state of a system that is true
   at the end. The title says it as if it is true, in 60 characters or
   fewer (the `Title:` prefix does not count). "Migrate X" or "Ship X" is
   work: name the state after it, for example "No prod service account
   uses a JSON key" or "The support bot answers 80% of the eval set".
2. **One Key Result that the Epic moves,** named by its id in
   Problem/outcome ("KR1 of the parent Objective"). Do not quote its text:
   the Objective holds it, frozen from its Start. When the Objective has
   no Key Results, name the "Done when" line that the Epic moves by its
   number; its period runs
   from the Objective's Start date to the Objective's End date. A Key Result fits when the Done-when lines
   change its number before its period ends, not only make that possible.
   For a yes-or-no line, "change" means fewer items that break it.
3. **No planned dates.** Set no planned dates on the Epic. The
   Done-when lines must be able to pass inside the period of the Key
   Result; when they cannot, the Key Result does not fit. A Size (S, M, L)
   is the complexity of a Task, never a count of days. The weekly read:
   each Sunday, the owner reads the signal (rule 7), posts it in the
   Sunday read and sets Result status.
4. **Spike first:** when the method of a check is not written down (how to
   compute it, or how a vendor bills it), this Epic is a spike that writes
   the method in one ticket and proves it on a past case, such as a back-test
   against a real invoice or a real run. The back-test must be able to
   fail: a formula that equals the target by construction proves nothing.
   When a written method exists outside the ticket, the spike moves it in
   and does not invent a new one. The decision or the build is the next
   Epic, and it only applies that method.
5. **Too big:** when the Done-when lines cannot pass inside the period of
   the Key Result, or you cannot tell, this Epic is a slice that can pass
   inside that period, that works alone in production, and that moves the
   Key Result. Pick a group that one rule names (for example, "the 3 repos
   that still use a stored key"), not hand-picked items. A child Task that
   cannot finish inside the period (for example, a date gate) is out of the
   slice. A blocker under another Epic is a "Blocks" link. The rest goes
   under "Not in this Epic" as the next Epic, and gets a "Work item split"
   link when the owner makes that Epic, by the first weekly read. Its
   Tasks stay where they are until then.
6. **Done when:** 3 to 5 checks, in Acceptance criteria. A check proves a state of a system: the
   output of a command or a query, a metric or a cost, an eval score on a
   named eval set, or an alert that fires in a test. A look by hand names
   what passes. Each check fails when the result is not there: a check
   that passes on an empty list is not a check. A check on a number names
   the items that must change it, and the unit it counts (a person, a
   grant, a repo). A check whose items live where a team member cannot
   open them is not a check yet: opening that source is the first Risk
   step. The child Task names the line it delivers, by number; the line
   names no Task. A date is not a check.
   - Each line can pass inside the period of the Key Result, and stands alone: it does not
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
7. **One signal:** a count that the owner reads at each weekly read, from a command,
   a query or a page that exists today, with a baseline and a target. It
   moves each week: a count that moves only at the end is a Done-when
   line, not a signal. It may cover part of the result, and counts exactly
   the items of the Done-when lines. With no such count, or no basis for a
   target, the signal is the number of Done-when lines that pass. It is
   never "% of Tasks closed".
8. **A stop rule:** compare each Sunday value with the previous one.
   After two consecutive readings without progress toward the target,
   the owner comments on the decision. If no line has passed and none
   can pass, cancel the Epic and stop. Otherwise cut only lines that
   cannot pass. Each cut counts as missed. A date alone never stops it.
9. **The end:** for an active Epic, when each line passes or is cut,
   the owner checks each line. Only evidence from the Key Result period
   counts. Cut lines that first pass later. All pass means Met. Any cut
   means Missed.
   Move a missed line to a new Epic under the same Objective only if
   it fits an open Key Result and can pass within both periods (rule 2).
   Otherwise drop it.
   The owner writes the result and each missed line in the closing comment,
   sets Result status to Met or Missed, then moves the Epic to Done. Add
   no label for it.
10. **Choices in sight.** Each choice of the writer (a scope cut, an
   approach, the meaning of a word with two meanings) is one line in "The
   bet" or under "Not in this Epic". Each change to production has one
   line in "The bet" that says how it is undone. Each no-go names an exact
   item. A step that must happen in any case is a child Task or the "Next"
   of the Sunday read, not a Risk. Each risk has its first step, by the owner, by the
   first weekly read.
11. **The ticket contract** of the team-plan procedure holds the owner
    rule, the three fields, the links and the frozen text. Follow it.
12. **No copy of Jira:** do not list the child Tasks. Each Done-when line
    needs at least one child Task. A child Task that delivers no line is
    out of scope. Propose a move or add the line it delivers. The "Next"
    of the first Sunday read is the first missing step, by the owner: the
    child Tasks of the lines that have none, or a child Task to move out
    because it is out of scope. A ticket under another Epic stays there:
    link it.
13. **No absolute claim** ("nobody", "never", "all") without the check that
    proves it. **Each reference is a link;** a ticket is a Jira link, not
    a key in text. Drop one that a team member with a company login cannot
    open. A place, such as a Slack channel, is named. Write commands with
    tools that each team member has, such as Jira, `gh`, `gcloud` and
    `kubectl`. A check that needs another tool, a token or a role says
    which.
14. **Not a bucket:** "Tech debt", "Q2 bugs" or a team name is a label, not
    an Epic. An Epic that is a bucket, or that no slice can tie to a Key
    Result, is not rewritten: report it as a candidate to drop or to
    relabel.
15. **One screen:** 50 lines or fewer, for the three fields together. A
    design goes in a linked doc.
    Answer a finding with one exact word or rule, not a paragraph.

## Steps

Follow the [team-plan procedure](../../standards/workflows/team-plan.md)
with [template.md](template.md), including its read-only review stop.

- Read the parent Objective, the child Tasks, linked issues and available
  agent files. Check the Key Result and its period. For a missing parent,
  find an open Objective whose Key Result fits. Stop if none fits.
- For a new Epic, keep any partial overlap out: a “Relates” link for an
  overlap that has a ticket, a “Not in this Epic” line for one that has
  none. Use “this Epic” in place of the new key. Keep the current owner, or
  use the person who runs the skill if the field is empty.
- Set the parent Objective and Owner in Jira. Leave planned dates empty.
  Attach an agent file only for detail that does not fit. Add its pointer
  last. Keep the result, proof and stop rule visible.

## Tests for the cold read

- Read every named ticket. Check today's baseline against the source.
  Mark any unsupported claim `unchecked:` in the draft.
- Could every line pass while the Key Result stays the same?
- Could a missing item, a hand-picked sample or a forced answer pass?
- Does the owner know what to do after two flat readings and at closure?
