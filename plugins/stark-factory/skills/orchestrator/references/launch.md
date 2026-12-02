# Launch checks

Read from [the Orchestrator skill](../SKILL.md#protocol).

## A repo that does not resolve by name

valkyrie resolves `--repo <name>` to the one checkout under its `repos.roots`
(default `~/Code`, less `repos.exclude`) whose origin is that name, and exits
2, naming the repo, when none or more than one is. Then that ticket needs a
path instead. The path is a guess: the fleet is one clone per repo, so take
the root from the main checkout you stand in (its parent folder, never a
hardcoded path) and try `<root>/<repo>`. **Prove the guess before you launch
into it** — `git -C <path> rev-parse --show-toplevel` must print that same
path. valkyrie refuses a `--cwd` outside any git checkout (exit 2), but one
inside some other checkout launches into that repo's main checkout, exits 0,
and the ack looks normal, so the Executor would implement the ticket in the
wrong codebase. A guess that does not prove out makes the ticket blocked, not
ready — record it with its repo name, leave it alone on later passes, escalate
it under [Authority](../SKILL.md#authority) when it happens, and keep every
other ticket moving. `--repo` and `--cwd` are mutually exclusive, so the
fallback replaces `--repo`: never send both. After a `--cwd` launch, confirm
the Executor landed where you meant — the ack's `worktree` under the intended
repo — because step 2's ownership rule matches on the ticket id alone, so a
misrouted Executor otherwise reads as a correctly-owned one.

## Your peer id and the first contact

The brief valkyrie writes invokes `/executor` (`$executor` on Codex), names
the ticket and your peer id, and gives the route from
[Coordination route](../SKILL.md#coordination-route) with the host form as
its fallback. valkyrie takes your peer id from your own
`$CLAUDE_CODE_SESSION_ID` (`$CODEX_THREAD_ID` on Codex), and refuses the
launch (exit 2) when it finds neither or both. **Your peer id** is the whole
`<provider>:<id>` address: `claude:<your session id>`
(`codex:<your thread id>`), never the bare id. Read your id with
`echo "$CLAUDE_CODE_SESSION_ID"` (`$CODEX_THREAD_ID` on Codex), as its own
command, before your first launch, so you know what the ack has to say. Then
read the first ack's `prompt` before you launch a second Executor: the peer it
names must be yours. If valkyrie refused, pass `--leader <peer id>` on every
launch, the id pasted in as text.

Once the ack is verified, and only when its `coordination` is `SendMessage`
(the Claude → Claude route), make the first contact through
[Coordination route](../SKILL.md#coordination-route), to the launch `name`:
one line that names the ticket and says you are its leader. The Executor
takes your `from` address only when your `valkyrie list` row names that
`from`, and your run file holds its ticket and your session id: so write the
run file at step 1, before the first launch. A
`hermod-msg` Executor gets no first contact; its brief already names you. The
brief already carries the assignment, so do not restate it.

If the ack named someone else, that Executor is briefed with the wrong leader
and its reports go to another session, where step 4 never sees them: send it
the correction now through [Coordination route](../SKILL.md#coordination-route),
and pass `--leader` on every later launch. Do not rest on the correction:
`/executor` takes its leader from the brief, and nothing tells it to trust a
peer message that moves it. In step 4 read that ticket off the board and its
PR instead of waiting on a report, knowing what the board cannot show: `done`
closes the ticket and a follow-up comments on it, but `blocked` leaves no mark
on either, so that Executor going idle with its ticket still open is your
only sign. Count the ticket blocked, not owned, until its ticket or its PR
moves.

## Exit codes

Read each launch's exit code before its ack, and read stdout as JSON only when
it is not empty. **0** with `verified: true` is a launch: append it to the
run's [log](../SKILL.md#progress-pane). **1**: something was placed or started
and did not come up, and valkyrie's stderr names what it left standing. When
the tab opened, the ack prints with `verified: false` and an `error`; when
nothing was placed, stdout is empty. The ticket is blocked: reap the tab the
ack names as [deaths.md](deaths.md#reap-a-dead-executors-tab) reaps a dead
Executor's tab, name what stays in your report, and never relaunch over it.
valkyrie writes a worker's record only once the worker is ready, so the stop
of a launch that did not come up can find no record and exit 2: then name
the tab and the worktree in your report, and leave them.
**2**: refused before anything was created — a bad argument, a repo that does
not resolve, a `--cwd` outside any git checkout, both or neither session
stamps without `--leader`, an existing worktree or a leftover branch for the
id on a Codex launch (a Claude one re-enters the worktree, saying so on
stderr), a pair of runtimes that the host cannot route on this terminal, or a
main checkout Codex does not trust, which the operator trusts once. The ticket
is blocked: escalate it with what valkyrie printed and keep the other tickets
moving. **4**: a live worker holds the id, and valkyrie's stderr names it.
Never relaunch it. A holder that step 2 counts — a `valkyrie list --json` row
whose `worktree` ends in the ticket id and whose `state` is not `exited` —
owns the ticket; count it owned. Any other holder makes the ticket blocked,
not owned, since step 2 would read it ready again on the next pass: escalate
it with the holder valkyrie printed. **127**: a managed Codex launch found no
`agent-seats`: escalate it. **128+n**: interrupted; report it.
