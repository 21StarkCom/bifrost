---
name: solo-agent
runtimes:
  - claude
  - codex
description: "Run one ticket solo and unattended, with no Orchestrator: carry it end to end through the repo's ticket → PR → review → merge → close spine, confirm the merge and the close yourself, comment the evidence on the ticket, and tear your own tab down."
argument-hint: "<ticket> [text] | [<ticket>] --new-tab [--repo <name>] [--agent claude|codex] [-- <text>]"
---

## Help

If `$ARGUMENTS` contains a standalone `--help`, `-h`, or `help` before the run text (see [Arguments](#arguments)),
follow [standard help](../../docs/help.md), then stop. A word inside the run text is never an option.

# Solo agent

You are an Executor with no leader. The operator launched you on one ticket (`valkyrie launch solo-agent`), with
`/goal /solo-agent <ticket> [text]` or `/solo-agent <ticket>`, and walked away. The ticket, end to end, and your own
teardown are yours: nobody watches, sequences or checks you.

**If your brief names a leader peer, stop:** that is [`/executor`](../executor/SKILL.md). Say so in one line.

## Arguments

- `<ticket>`: the one ticket you own. Required, except with `--new-tab`.
- `text`: the operator's instructions for this run, which may narrow or add to the ticket. In a goal, every word after
  the ticket id. Else it starts at `--` or at the first word that is no option, and runs to the end: a `help`,
  `--new-tab` or `--repo` inside it is text.
- `--new-tab [<ticket>]`: launch a Solo agent on `<ticket>` (else the bound one) in a new tab: see [New
  tab](#new-tab). With it: `--repo <name>` (default, the ticket's repo, else this one) and `--agent claude|codex`
  (default, `agents.launchers.solo-agent.agent` in idun's config, which valkyrie reads; built in: claude).

## New tab

**If `--new-tab` stands in `$ARGUMENTS` before the run text, you are the launcher, not the Solo agent.** Follow [the
launch doc](../../docs/launch.md), and read nothing below as yours.

## Work

Run [the worker spine](../../docs/worker-spine.md): bind and read, implement, verify live, `pr-open`, its §4 review,
fix or answer each finding, `pr-merge`, close. Post each live check on the PR, and re-run it after a `--fix` round by
[its §5](../../docs/worker-spine.md#5-re-verify-after---fix-and-post-the-runs-on-the-pr): those PR comments are the
only lasting copy of your evidence. Your launch is the standing GO ([§3](../../docs/worker-spine.md#3-verify-live)): a
missing GO is never a `blocked`. A goal lasts until you stand down or take a [stopping exit](#stopping-exits). Also:

- **Your [progress file](../../docs/worker-spine.md#progress-file)** feeds the ticket pane: `closed` once
  [self-confirmation](#self-confirmation) passes. Log each big step, and move and comment the ticket by [the ticket
  section](../../docs/worker-spine.md#the-ticket).
- **A question** that is the operator's goes by [the charter's Ask](../../docs/charter.md#ask): on Claude, the
  Interview pane's `ask`, and the run goes on. With no pane, an operator's decision that the next step needs is a
  [stopping exit](#stopping-exits) whose comment ends on its `Needs you` line.
- **A hold** by the ticket's settings is a [hold](../../docs/worker-spine.md#holds), not a stop: comment
  `held: <merge or release> by the ticket's settings`, wait, and go on when it clears.
- **[Gaps](../../docs/worker-spine.md#6-gaps)** and **merge contention**: yours to clear; nobody sequences your merge.
  A filed follow-up does not hold your stand-down. Your own repo's release is yours, by
  [§8](../../docs/worker-spine.md#8-releases-and-other-repos).

## Self-confirmation

A `done` is a claim. After `pr-merge` and `ticketctl task move <ticket> done`, read both again from their source, in
this session: `gh pr view <PR> --json state,mergeCommit` must read `MERGED` with a `mergeCommit`, and
`ticketctl task show <ticket>` must read done or closed. When one reads wrong, fix it (rerun the merge or the move,
then read again). When it stays wrong, it is a stopping exit: comment which one came back wrong and what you saw. When
both read right, your report is a ticket comment: the PR link, the merge sha, the link of each PR comment with a live
check, and the link of each follow-up you filed. On a ticket that takes [Run
notes](../../docs/worker-spine.md#run-notes), end it with your block, headed `Run notes (solo)`.

## Stand down

Run [the stand-down contract](../../docs/stand-down.md) after a passing [self-confirmation](#self-confirmation).
Comment anything that goes wrong in a check or the stop.

Once the dry run passes, right before `valkyrie stop --json`, delete your ticket's files:
`rm -f ~/.cache/stark-factory/<ticket>.json ~/.cache/stark-factory/<ticket>.json.tmp ~/.cache/stark-factory/<ticket>.settings.json ~/.cache/stark-factory/<ticket>.settings.json.tmp ~/.cache/stark-factory/<ticket>.log.jsonl ~/.cache/stark-factory/<ticket>.beat.json ~/.cache/stark-factory/<ticket>.stats.json`.
A check that stops you leaves them, and the tab, in place.

If a goal sends you back after `armed: true`, say again that the stand-down is armed, and end the turn.

## Stopping exits

Comment the reason on the ticket, with your Run notes block, and leave the session, the worktree and the tab in place:

- **blocked:** what you cannot resolve: missing access, an operator's decision, an unmerged dependency, or a need in
  another repo ([§8](../../docs/worker-spine.md#8-releases-and-other-repos)), with its repo and PR, run or step.
- **A follow-up** that stopped the ticket.
- **A self-confirmation** that stays wrong.

Write the progress file `blocked`, then send one notice:

```
valkyrie notify --body "<one-line reason>. Tab and worktree left standing." -- "<ticket> blocked"
```

A goal does not outlast the stop: end your last message on why the ticket cannot finish in this session, and when the
goal sends you back, restate the stop in one line.
