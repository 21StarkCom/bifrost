# The Stand-Down Contract

How a worker closes its own session, worktree, branch and tab when its work is done: `/executor` and
`/solo-agent` at the end of a ticket, and `/orchestrator` at the end of a finished run. `valkyrie stop`
does the teardown in code: it runs its checks, quits your agent, closes your tab, and removes your
worktree and its branch. This doc keeps what stays yours: when to stop, and what to report first.

**Your report** is the calling skill's: an Executor's line to its leader or in its tab, a Solo agent's
ticket comment, an Orchestrator's `report:` or its comment on the epic. It is done before you stop. The
PR comments of [the spine's §5](worker-spine.md#5-re-verify-after---fix-and-post-the-runs-on-the-pr)
are the lasting copy of your evidence.

## When

- **On a `done` exit, it is mandatory.** A worker that stays leaves a session, a worktree and a tab.
- **Only after [`pr-merge`](options.md#pr-merge) and the ticket close.** An Executor's `ship deferred` ([the spine's §8](worker-spine.md#8-releases-and-other-repos)) stands in for both: its PR merged into the run branch, and its leader closes the ticket. For `/orchestrator`, after a finished run, as [its skill](../skills/orchestrator/SKILL.md#stand-down) says.
- **Report first, then stop.** The stop quits your agent moments after it arms, mid-turn if need be.
- **Never on `blocked` or `follow-up … stopping`.** Your leader or the operator may need your worktree, your tab and your scrollback: report, then stop and leave all in place.
- **Never on any other trigger.** The stop needs no go-ahead, but it needs this scope.
- **An Executor whose brief reads `leader operator` waits for one word.** The stop closes the tab that holds its `done` line, so it stops only after the operator types `stand down` there. Before the merge and the close, it answers the word with what is left.
- **Never from a subagent.** A subagent shares its parent's tab (`$CMUX_SURFACE_ID`, `$TMUX_PANE`), so its stop stops the parent.

## The command

1. Run `valkyrie stop --dry-run --json`. It runs the five checks (`tab`, `worktree`, `clean`, `pushed`, `count`) and arms nothing.
2. A check with `ok: false` stops you: `clean` and `pushed` guard work that is not merged. Put its `detail` in your report, then stop and leave all in place. Never work around it.
3. Name in your report what closes with your tab when it is `true`: `closesWorkspace` on cmux, `closesWindow` on tmux.
4. Send your report, and see it completed.
5. Run the stop:

   ```
   valkyrie stop --json
   ```

## `armed: true` is the only proof it took

- **Exit 0 with `"armed": true`:** the stand-down runs. Say so in one line, and end the turn.
- **Never run it twice.** A second stop exits 0 with `"already": true`, and anything you start after the arm can be cut off.
- **Any nonzero exit:** it did not arm, and you are still alive. Put the `refused` or the error in one more line of your report, then stop and leave all in place.

The stop ends your session, so it runs only where your permissions let it through unprompted: on
Claude, bypass mode or a `Bash(valkyrie stop:*)` allowlist entry; on Codex, a sandbox and approval
policy that permit it. A refused command is a refusal: report it and stop.
