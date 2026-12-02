# Orchestrator's stand-down

Read from [the Orchestrator skill](../SKILL.md#stand-down), at the end of step 6. Close your own session, worktree and
tab by [the stand-down contract](../../../docs/stand-down.md). You merge and close nothing yourself, so these terms
take the place of its "after `pr-merge` and the ticket close":

- **Only in your own worktree.** Run `valkyrie stop --dry-run --json` and read its `worktree`, the tree the stop would
  remove. Its last path segment must be your launch id: the epic, or `ORCHESTRATOR-<n>`. Any other path, or a dry run
  that refuses, is not yours to close: end on the report, and leave the session, the worktree and the tab.
- **Only when the run is finished:** step 6's report names no blocked or held ticket and no open question. A ticket
  that your leader's `stand down` left unstarted does not keep the tab.
- **Your report.** Comment it on the epic, or on the first ticket of `--tickets`, in the shape of [the spine's
  comments](../../../docs/worker-spine.md#the-ticket), with no Run notes block, the file under `mktemp -d`. With a
  leader, it is then step 6's `report:`, completed when delivered. With none, send
  `valkyrie notify --body "<n> tickets closed; report on <ticket>" -- "<launch id> done"`. Add anything that goes
  wrong in a check or the stop as one more line.
- **A check that fails is not yours to fix.** A `clean` or `pushed` check with `ok: false` is work that is not yours:
  never push, commit or delete it. Name it, end on the report, and stop nothing.
- **The command** is `valkyrie stop --json`. It removes your worktree and its branch too: no `cleanup` deletes that
  branch, and it would refuse the next Orchestrator on the same launch id.

Once it reads `armed: true`, say so and end the turn. Never run it twice.
