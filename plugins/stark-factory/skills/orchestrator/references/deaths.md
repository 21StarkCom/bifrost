# A dead Executor

Read from [the Orchestrator skill](../SKILL.md#protocol).

## When an Executor is dead

An Executor is dead only when the watch prints `exited` for it, or its
`valkyrie list --json` row reads `state` `exited`. It is never dead because it
is missing from a list: a fresh session is absent for its first moments, and a
relaunch then would attach a second session to the same worktree.

Read the board before you read a corpse. An Executor that reported `done`
exits on purpose moments later: it stands down with `valkyrie stop`, which
quits it, removes its worktree and closes its tab, and step 2 confirms and
skips its now-`done` ticket. So read the ticket, not the corpse:

- A dead Executor whose ticket is already `done`/`Closed` is a missing report,
  not a death: confirm it under step 5 and move on.
- A dead Executor whose ticket is **still open is a death, even when its PR
  already merged**: an Executor can die between the merge and the ticket
  close, and nobody else is going to close it.

A real death is relaunched once with step 3's same `valkyrie launch executor`
line, the agent it had included, whatever `executorAgent` says now. A Claude
relaunch re-enters its worktree, and is a new session with no `from` address,
so make step 3's first contact again after its ack. A Codex relaunch is
refused while its worktree or its branch stands (exit 2): that is a blocker,
so report the path. A second death is a blocker.

## Reap a dead Executor's tab

A dead Executor's tab is yours to reap, with `valkyrie stop <name> --json`.
Reap it only once step 4 is done with it (its ticket confirmed under step 5,
or its death a blocker), never before step 4's relaunch, which re-enters that
worktree. The stop keeps a dirty or unpushed tree and its tab, and exits 1:
that refusal is the check. It closes the tab and removes the clean worktree
and its branch. An answer with `already: true` is an Executor whose own stop
took it: there is nothing left to reap. On any other nonzero exit, or an
answer whose `outcome` is not `completed`, report the name and leave it.
