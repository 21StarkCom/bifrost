# Confirm a done, and a dead Executor

Read from [the Orchestrator skill](../SKILL.md#protocol).

## Confirm

A `done` report and its sha are claims. Check each:

1. `gh pr view <PR> --json state,mergeCommit,baseRefName`: `MERGED`, the reported sha, and the ticket's base: its
   repo's run branch, or for a ticket that no run branch takes, the base (the default branch unless the ticket names
   another).
2. `gh api repos/<owner>/<repo>/compare/<sha>...<that base> --jq .status` prints `identical` or `ahead`. For a
   `done … shipped <run PR url> <merge sha>`, the ship rebased the run branch and its merge may have deleted it: skip
   this check for the ticket's PR, and run checks 1 and 2 on the run PR and its merge sha, against the base.
3. `canonical_state` is `done` or `Closed` (`ticketctl task show --json --no-comments <ticket>`). In a repo whose done
   is *released*, wait for the close and the version comment at the release's end. A `done … ship deferred` passes
   with the ticket in `review`; [Ship](../SKILL.md#ship) closes it.
4. The live check's run is on the PR (`gh pr view <PR> --comments`), with a second comment on the final head after a
   `--fix` round. For a `shipped`, it is the full sweep on the run PR. A `ship deferred` has no live check: skip this
   check. `verified none (<why>)`: judge the reason, and confirm on the merged PR alone.

A release-only sub-ticket names its tag: check `git ls-remote --tags origin <tag>` in its repo, its version comment
and its state. When a check fails, tell a live Executor what is missing. One that ended is a death, below, except that
a ticket `done` already is escalated, never relaunched.

## A dead Executor

An Executor is dead only when the watch prints `exited` for it, or its `valkyrie list --json` row reads `exited`;
never because a list misses it. One that reported `done` stops itself moments later.

- A dead Executor whose ticket is `done` or `Closed` is a missing report: confirm it and go on.
- A dead Executor whose ticket is **still open is a death, even when its PR merged**. The one exception is a ticket
  whose Executor reported `done … ship deferred`: confirm that report by step 5, and go on. It waits on its repo's
  ship.

Relaunch a death once, with step 3's line and the agent it had. A Claude relaunch re-enters the worktree as a new
session: make the first contact again. A Codex relaunch exits 2 while its worktree or branch stands: a blocker, with
the path. A second death is a blocker.

## Reap a dead Executor's tab

Reap it with `valkyrie stop <name> --json` once it is confirmed or a blocker, never before a relaunch. The stop keeps
a dirty or unpushed tree and its tab, and exits 1: that refusal is the check. `already: true` means its own stop took
it. On any other nonzero exit, or an `outcome` that is not `completed`, report the name and leave it.
