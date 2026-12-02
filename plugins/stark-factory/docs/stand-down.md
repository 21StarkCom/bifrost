# The Stand-Down Contract

How a worker closes its own session, worktree, branch and tab when its work is
finished. `/executor` and `/solo-agent` run it at the end of a ticket, and
`/orchestrator` at the end of a finished run (`$executor`, `$solo-agent` and
`$orchestrator` on Codex). The host does the teardown in code: `valkyrie stop`
runs its checks, quits your agent, closes your tab, and removes your worktree
and its branch. This doc keeps what stays with you: when to stop, and what to
report first.

**Your report** is the calling skill's: an Executor's line to its leader, or
its line in its own tab under `leader operator`; a Solo agent's ticket
comment; an Orchestrator's `report:` to its leader, or its comment on the
epic. It is a completed act before you stop, and never the durable copy of
your evidence: the PR comments of
[the spine's §5](worker-spine.md#5-re-verify-after---fix-and-post-the-runs-on-the-pr) are.

## When

- **On a `done` exit, it is mandatory.** A finished worker that stays leaves a live session, a worktree and a tab to clean by hand.
- **Only after [`pr-merge`](options.md#pr-merge) and the ticket close.** For `/orchestrator`, after a finished run, as [its skill](../skills/orchestrator/SKILL.md#stand-down) defines it.
- **Report first, then stop.** The stop quits your agent moments after it arms, mid-turn if a turn still runs.
- **Never on `blocked` or `follow-up … stopping`.** Your leader or the operator may still need your worktree, your tab and your scrollback. Report, then stop and leave everything in place.
- **Never on any other trigger.** The stop needs no go-ahead: it is the last step of your own job. But it needs this scope.
- **An Executor whose brief reads `leader operator` waits for one word.** Its report is its `done` line in its tab, which the stop closes. So it stops only after the operator types `stand down` there. The word says when, not whether: before the merge and the close, answer it with what is left.
- **Never from a subagent.** A subagent shares its parent's tab (`$CMUX_SURFACE_ID`, `$TMUX_PANE`), so its stop stops the parent. Stop from your own main session.

## The command

1. Run `valkyrie stop --dry-run --json`. It runs the five checks (`tab`, `worktree`, `clean`, `pushed`, `count`) and arms nothing.
2. A check with `ok: false` is a stop of its own: `clean` and `pushed` guard work that is not merged yet. Put its `detail` in your report, then stop and leave everything in place. Never work around it.
3. Read what closes with your tab: `closesWorkspace` on cmux, `closesWindow` on tmux. Name it in your report when it is `true`.
4. Send your report, and see it completed.
5. Run the stop:

   ```
   valkyrie stop --json
   ```

## `armed: true` is the only proof it took

- **Exit 0 with `"armed": true`:** the stand-down runs. Say so in one line, and end the turn.
- **Never run it twice.** A second stop exits 0 with `"already": true` and does nothing, but anything you start after the arm can be cut off.
- **Any nonzero exit** (1, 2, or the code of a call that failed): it did not arm, and you are still alive. Put the `refused` or the error in one more line of your report, then stop and leave everything in place.

## Permissions

The stop ends your session, so it runs only where your permission settings let it through unprompted: on Claude, a bypass-mode session or a `Bash(valkyrie stop:*)` allowlist entry; on Codex, a sandbox and approval policy that permit it. A refused command is a refusal: report it and stop.
