# The run's scope: joins, splits and dependencies

Read from [the Orchestrator skill](../SKILL.md#protocol). Read the run's settings before each change.

- **A dependency.** A ticket is ready only once each dependency is confirmed by step 5, not reported: never early, as
  prework, for idle capacity. Never pin for an Executor what a dependency will land: the spec holds it. A contract two
  tickets share that the spec lacks is an escalation.
- **A ticket that joins.** A follow-up an Executor files joins with `followUps`; a ticket that blocks one in scope (a
  `Blocked by` link, or a named dependency) joins with `decideForMe`. Add it to scope, rewrite the run file, and name
  it in step 6's report; a rerun finds it in the blocked ticket's links and comments. One that does not join stays on
  the board, and the ticket that waits on it stays blocked.
- **A split across repos.** A ticket whose PRs span two repos or more splits before it launches, since an Executor
  works only in its own worktree. So does a release of the other repo, or a PR there that no live worker owns; a PR
  that a live worker owns is a dependency. The ticket keeps its own repo's half; each other half goes to a sub-ticket
  in its repo. With `decideForMe` false, stamp the ticket `blocked`, launch nothing, and name the split in step 6's
  report. Else write the sub-ticket with `/stark-factory-ticket`, and file it in the ticket's tracker by the follow-up
  rule of [the spine's ticket section](../../../docs/worker-spine.md#the-ticket), or use one the operator filed. Then
  comment on the ticket, which its Executor reads:
  `Orchestrator: split — <the half that moved> moved to <new ticket>`, and when a half needs the other merged first.
  That comment is the split's record: a rerun takes the sub-ticket into scope and files nothing again.
