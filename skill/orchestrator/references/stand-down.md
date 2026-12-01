# Orchestrator's stand-down

Read from [the Orchestrator skill](../SKILL.md#stand-down), at the end of step 6.

Close your own session, worktree and tab by
[the stand-down contract](../../../standards/factory/stand-down.md), as an Executor
does. You merge and close nothing yourself, so these terms take the place of
the contract's "after `ghx pr-merge` and the ticket close":

- **Only in your own worktree.** Your shell can stand in the main checkout
  after step 6's cleanup, so read the path poison-pill aims at. Run
  `muxctl poison-pill --dry-run --json` and read its `worktree`. Then run
  `git -C <that path> rev-parse --show-toplevel`, the path pasted in
  literally. Its last path segment must be your launch id: the epic, or
  `ORCHESTRATOR-<n>` for `--tickets`, `<n>` the first ticket's number. valkyrie makes
  that worktree for each Orchestrator it launches. Any other path, or a dry run that
  refuses, is a session that is not yours to close: end on the report, and
  leave the session, the worktree and the tab.
- **Only when the run is finished.** Step 6's report names no blocked or held
  ticket and no open question. A blocked or held Executor still waits on you,
  and a rerun `start` resumes the run in this tab, so either one keeps the
  tab. A ticket that your leader's `stand down` left unstarted does not.
- **Your report.** First comment it on the epic, or on the first ticket of
  `--tickets` (`ticketctl task comment --body-file <file> STARK-n`). On a STARK ticket, it ends
  with the run's Run notes block. On a Jira epic, it takes the shape of
  [the spine's Jira progress comments](../../../standards/factory/worker-spine.md#jira-progress-comments),
  with no Run notes block. Write the file under `mktemp -d`, outside your
  worktree: a file inside it fails the contract's clean-tree check. With a
  leader, your report is then step 6's `report:` message, completed when the
  route delivers it: a pending or held submission is not delivery. With none,
  the report in your tab closes with the tab, so then send one
  `muxctl notify send "<launch id> done: <n> tickets closed; report on STARK-n"`.
  Anything you see go wrong in a check or the poison-pill foreground goes
  into one more line of your report before you arm or stop.
- **Your branch was never pushed**, so the contract's check for unpushed
  commits is its Orchestrator form, `git -C <that path> log --oneline HEAD --not --remotes`.
- **A check that prints anything is not yours to fix.** You make no commit,
  and the skill keeps your files out of your worktree, so a line from either
  check is work that is not yours: never push it, commit it or delete it.
  Name it in your report, and end on the report: arm nothing, and leave the
  session, the worktree and the tab.
- **The command** is `muxctl poison-pill --delete-branch --json`, by the
  contract's [Flags](../../../standards/factory/stand-down.md#flags).
- **A `partial` teardown** has no later step 6 to clean up after it. Your
  report names the surface and the path.
  [The launch doc](../../../standards/factory/launch.md#6-after-the-launch) removes
  the worktree and the branch before the next Orchestrator on the same launch id. A
  tab left as a bare shell stays for the operator to close.

Once it reads `armed:true`, say so and end the turn. Never fire it twice.
