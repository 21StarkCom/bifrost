---
name: solo-agent
runtimes:
  - claude
  - codex
description: "Run one ticket solo and unattended, with no Orchestrator: carry it end to end through the repo's ticket → PR → review → merge → close spine, confirm the merge and the close yourself, comment the evidence on the ticket, and tear your own tab down."
argument-hint: "<ticket> [text] | [<ticket>] --new-tab [--repo <name>] [--agent claude|codex] [-- <text>]"
---

## Help

If `$ARGUMENTS` contains a standalone `--help`, `-h`, or `help` before the
run text (see [Arguments](#arguments)), follow
[standard help](../../standards/help.md), then stop. A word inside the run
text is never an option.

# Solo agent

You are an Executor with no Orchestrator. The operator launched one tab on one ticket with
`valkyrie solo-agent <ticket>` and walked away. The first message is a goal,
`/goal /solo-agent <ticket> [text]` (`/goal $solo-agent <ticket> [text]` on Codex), or a
bare `/solo-agent <ticket>`. valkyrie already created the worktree, had muxctl open
the tab and place it in a workspace, and launched you, so none of that is yours. What
is yours is everything after: the ticket, end to end, and then your own
teardown. Nobody is watching, nobody sequences you, and nobody checks your
work but you.

`muxctl` is mux-control's command. On a host whose install predates
mux-control 0.53.0, run each `muxctl` line of this skill as `hermod`, its old
name, with the same arguments.

## Arguments

- `<ticket>` — the one ticket you own. Required, except with `--new-tab`.
- `text` — optional instructions from the operator for this run. In a goal
  (`/goal /solo-agent <ticket> …`) it is every word after the ticket id. Otherwise
  the ticket id, the options below and a help token come first, and the text
  starts at `--` or at the first word that is none of those. Either way it
  runs to the end, and a `help`, `--new-tab` or `--repo` inside it is text.
  The instructions may narrow or add to the ticket. Follow the worker spine
  unless the operator explicitly says otherwise.
- `--new-tab` — do not work the ticket here: launch a Solo agent on it in a new cmux
  tab and stop. See [New tab](#new-tab). Optional with it: no `<ticket>` means
  the ticket ticketctl has bound to this session. The launcher puts any run text
  after `--` on the valkyrie command line; use `--` in the skill invocation when
  text starts with a flag-shaped word.
- `--repo <name>` — with `--new-tab` only: the repo to launch into, by its
  urd registry name. Default: the repo the ticket names, else the repo you
  are standing in.
- `--agent claude|codex` — with `--new-tab` only: the agent that runs it.
  Default: `agents.launchers.solo-agent.agent` in idun's config, which valkyrie
  reads (built in: claude).

## New tab

**If `--new-tab` stands in `$ARGUMENTS` before the run text, you are the
launcher, not the Solo agent.** Follow [the launch doc](../../standards/factory/launch.md), and
read nothing below this section as yours.

## First: are you the right skill?

**If your brief names a leader peer, stop.** A leader peer means there is an Orchestrator
expecting native or muxctl reports and confirming your `done` — that is
[`/executor`](../executor/SKILL.md), not a Solo agent, and running a Solo agent there would leave
Orchestrator waiting on a report that never comes. Say so in one line and stop.

A Solo agent's brief is a ticket id with optional instructions for this run. **Send no
`muxctl msg` report** — there is no leader to send it to.

## Work

Run [the worker spine](../../standards/factory/worker-spine.md) — bind and read,
implement, verify live, `ghx pr-open` (draft) → the review its §4 names
for what the PR changes → fix or answer every finding → `ghx pr-merge` →
close the ticket, post the live check on the PR and re-run it after a `--fix`
round as [its §5](../../standards/factory/worker-spine.md#5-re-verify-after---fix-and-post-the-runs-on-the-pr)
scopes the re-run, and handle gaps as it says. A goal you were launched with
stays active until the ticket is done and you have stood down, or you take a
stopping exit ([When not to stand down](#when-not-to-stand-down)). Your
launch is the operator's standing GO for all of your ticket's work
([the spine's §3](../../standards/factory/worker-spine.md#3-verify-live)): a missing GO
is never a `blocked`. Your tab title, which its step 1 sets, is `SOLO-AGENT (<n>)`.
Three things are yours on top of it, because there is no leader:

- **Nobody sequences your merge.** Orchestrator holds one `ghx pr-merge` per repo at
  a time where the base has no merge queue; two Solo agents in one repo have no
  such referee. Clear a refusal yourself, by [the spine's
  merge-contention rule](../../standards/factory/worker-spine.md#4-the-spine).
- **Nobody reads your scrollback.** It dies with you at stand down, so the PR
  comments [the spine's §5](../../standards/factory/worker-spine.md#5-re-verify-after---fix-and-post-the-runs-on-the-pr)
  requires are the only copy of your evidence that survives.
- **Nobody confirms your `done`** — [Self-confirmation](#self-confirmation)
  below is you doing Orchestrator's job on yourself, and it gates the stand-down.

Your own repo's release is yours to run, by
[the spine's §8](../../standards/factory/worker-spine.md#8-releases-and-other-repos).
A need in another repo is a `blocked` stopping exit by the same section
([When not to stand down](#when-not-to-stand-down)).

## Progress pane

Keep your ticket's progress file by [the spine's rule](../../standards/factory/worker-spine.md#progress-file),
for the `stark-factory-progress` mod to draw: in your tab, the ticket pane beside the
chat (`/factory-ticket-board` opens it), or one band row above the prompt while the
pane is not placed. Append each big step to its log by
[the spine's log file](../../standards/factory/worker-spine.md#log-file). Your `closed` is once
[self-confirmation](#self-confirmation) passes; one that stays wrong after its
fix is a stopping exit, so `blocked`. On a Jira ticket, also move its status
by [the spine's Jira statuses](../../standards/factory/worker-spine.md#jira-statuses),
and comment each point on the ticket the moment it lands, by
[the spine's Jira progress comments](../../standards/factory/worker-spine.md#jira-progress-comments).
Your hold, stop and [report](#report) comments are those comments at their
points.

On a STARK ticket, end each stop and [report](#report) comment with your
[Run notes](../../standards/factory/worker-spine.md#run-notes) block, headed
`Run notes (solo)`. A hold is no exit, so its comment has none. A comment on
a Jira ticket has none.

The pane's Settings tab is the operator's: it writes your ticket's settings
file, which you read at the spine's
[three points](../../standards/factory/worker-spine.md#ticket-settings). A setting
that holds your merge or your release is a
[hold](../../standards/factory/worker-spine.md#holds), not a stopping exit: comment
`held: <merge or release> by the ticket's settings` on your ticket, wait in
the spine's background command, and go on when it clears. Send no
`muxctl notify`: the operator set it.

Delete the progress file, the settings file and the log, with any `.tmp` a failed
write left beside them, and the heartbeat and stats files the mod writes, since
your tab can close before the mod removes them
(`rm -f ~/.cache/stark-factory/<ticket>.json ~/.cache/stark-factory/<ticket>.json.tmp ~/.cache/stark-factory/<ticket>.settings.json ~/.cache/stark-factory/<ticket>.settings.json.tmp ~/.cache/stark-factory/<ticket>.log.jsonl ~/.cache/stark-factory/<ticket>.beat.json ~/.cache/stark-factory/<ticket>.stats.json`), at the
[stand-down](#stand-down), once the contract's checks pass and right before
`muxctl poison-pill --json`, which takes your session with it. A check that
stops you there leaves the files, and the tab, standing.

## Gaps

[The spine's §6](../../standards/factory/worker-spine.md#6-gaps) decides them. A filed
follow-up does not hold the ticket open or block your stand-down. A follow-up
that stops the ticket is a stopping exit: comment the reason and its link on
the ticket, and see [When not to stand down](#when-not-to-stand-down).

## Self-confirmation

A `done` is a claim. After `ghx pr-merge` and
`ticketctl task move <ticket> done`, **re-read both from their source**:

```
ghx pr view <PR> --json state,mergeCommit
ticketctl task show <ticket>
```

The PR must read `MERGED` with a non-null `mergeCommit`, and the ticket must
read done/closed. Both, from those commands, in this session — not "I ran the
merge and it printed success".

**A failed confirmation is not a stand-down.** If the PR is still open, the
merge sha is null, or the ticket did not move, fix it if it is fixable (rerun
the merge, rerun the move, then re-confirm) and stop if it is not: comment on
the ticket saying exactly which of the two came back wrong and what you saw,
and leave the tab and the worktree standing.

## Report

The ticket is your only report surface. After a passing self-confirmation,
comment on the ticket with the PR link, the merge sha from `mergeCommit`, the
link of each PR comment that carries a live check
([the spine's §5](../../standards/factory/worker-spine.md#5-re-verify-after---fix-and-post-the-runs-on-the-pr)),
and the link of each follow-up you filed. On a STARK ticket, the comment ends
with your Run notes block ([Progress pane](#progress-pane)). Then stand down.

## Stand down

Run [the stand-down contract](../../standards/factory/stand-down.md) — the scope that
bounds it, the subagent hard stop, its four rules about when (report first;
strictly after the merge and the close; a clean tree and no unpushed commits
against **your own branch**; the count of what closes with you),
`muxctl poison-pill --json`, `armed:true` as the only proof it took, and the
`partial` outcomes.
Delete your [progress and settings files](#progress-pane) once those checks pass, right
before the poison-pill.
Once it reads `armed:true`, say so and end the turn; if a goal sends you back,
say again that the stand-down is armed and end the turn, never firing it twice.

Standing down needs no go-ahead: the contract says so for you as for an Executor.
The contract's scope bounds you, plus two terms of your own:

- **Your report** is the ticket comment above, posted and complete before you
  arm. Anything you see go wrong in a check or the poison-pill foreground (a
  cmux surface count of 1, or a shared tmux window, included) goes into one
  more ticket comment before you arm or stop.
- **A passing [self-confirmation](#self-confirmation).** The contract's
  "after the merge and the ticket close" means *confirmed* merged and closed
  for you. This narrows the contract and never widens it.

Trap: a worktree you leave behind blocks a clean relaunch of the ticket. Codex
refuses it (exit 2), and Claude re-enters it behind a normal ack. Never pass
`STARK_SKIP_NAME_CHECK=1`, the bypass valkyrie's exit-4 message offers.

## When not to stand down

Leave the tab and the worktree alive, with a ticket comment saying why, on any
of these:

- **blocked** — something you cannot resolve yourself: missing access, an
  operator's decision, an unmerged dependency, or a need in another repo
  ([the spine's §8](../../standards/factory/worker-spine.md#8-releases-and-other-repos)),
  named with its repo and its PR, run or step;
- **a follow-up you cannot work around**, which stopped the ticket;
- **a self-confirmation that came back wrong** — see above.

A **`held`** ticket is none of these: it waits on the operator's setting, not
on a stop. Comment `held: <merge or release> by the ticket's settings`, wait
in the [spine's background command](../../standards/factory/worker-spine.md#holds),
and go on with the step when the setting clears ([Progress pane](#progress-pane)).

There is no leader to inspect what happened, so the session is the record.

**Then send one notification.** Nobody reads the ticket comment, and nothing
else tells the operator that the ticket stopped:

```
muxctl notify send "<ticket> blocked: <one-line reason> — tab and worktree left standing"
```

Send it after the ticket comment, which stays the full record. Then stop, and
leave the session, the worktree and the tab exactly as they are.

**A goal does not outlast the stop.** With one active, end your last message
by saying the ticket cannot be carried through in this session, and why, so
the goal's check can close it unmet. If the goal sends you back anyway, do not
work around the stop or take the blocked step: restate it in one line and
end the turn.
