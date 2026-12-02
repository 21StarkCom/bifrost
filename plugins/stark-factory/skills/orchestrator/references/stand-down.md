# Orchestrator's stand-down

Read from [the Orchestrator skill](../SKILL.md#stand-down), at the end of step 6.

Close your own session, worktree and tab by
[the stand-down contract](../../../docs/stand-down.md), as an Executor
does. You merge and close nothing yourself, so these terms take the place of
the contract's "after `pr-merge` and the ticket close":

- **Only in your own worktree.** Run `valkyrie stop --dry-run --json` and read
  its `worktree`: the tree the stop would remove. Its last path segment must be
  your launch id: the epic, or `ORCHESTRATOR-<n>` for `--tickets`, `<n>` the
  first ticket's number. valkyrie makes that worktree for each Orchestrator it
  launches. Any other path, or a dry run that refuses, is a session that is
  not yours to close: end on the report, and leave the session, the worktree
  and the tab.
- **Only when the run is finished.** Step 6's report names no blocked or held
  ticket and no open question. A blocked or held Executor still waits on you,
  and a rerun `start` resumes the run in this tab, so either one keeps the
  tab. A ticket that your leader's `stand down` left unstarted does not.
- **Your report.** First comment it on the epic, or on the first ticket of
  `--tickets` (`ticketctl task comment --body-file <file> <ticket>`). It takes
  the shape of [the spine's comments](../../../docs/worker-spine.md#the-ticket),
  with no Run notes block. Write the file under `mktemp -d`, outside your
  worktree: a file inside it fails the stop's `clean` check. With a
  leader, your report is then step 6's `report:` message, completed when the
  route delivers it: a pending or held submission is not delivery. With none,
  the report in your tab closes with the tab, so then send one notice:
  `valkyrie notify --body "<n> tickets closed; report on <ticket>" -- "<launch id> done"`.
  Anything you see go wrong in a check or the stop goes into one more line of
  your report before you stop.
- **A check that fails is not yours to fix.** You make no commit, and the
  skill keeps your files out of your worktree, so a dry-run check with
  `ok: false` (`clean` or `pushed`) is work that is not yours: never push it,
  commit it or delete it. Name it in your report, and end on the report: stop
  nothing, and leave the session, the worktree and the tab.
- **The command** is `valkyrie stop --json`. It removes your worktree and its
  branch too: the branch has no PR, so no `cleanup` deletes it, and a
  leftover branch refuses the next Orchestrator on the same launch id.

Once it reads `armed: true`, say so and end the turn. Never run it twice.
