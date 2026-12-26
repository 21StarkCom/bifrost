# Launch checks

Read from [the Orchestrator skill](../SKILL.md#protocol), before your first launch.

## Executor defaults

Use the ticket's effective agent after settings and overrides. Fill each missing flag at launch, including on resume
and catch-up. Pass the alias to Valkyrie each time so a new release needs no skill edit.

| Executor | Launch flags |
|---|---|
| Codex | `--agent codex --model newest:astra --effort xhigh` |
| Claude | `--agent claude --model opus --effort xhigh` |
| Agy | `--agent agy` only |

Run the same command with `--dry-run --json` first. For Claude, check for `--model opus` and `--effort xhigh`
in `argv`. For Codex, [check the pins](../../../docs/launch.md#check-the-pins) for both flags.
Valkyrie resolves `newest:astra` to a concrete `gpt-<version>-astra` in `argv`. If resolution fails or a check
fails, block the ticket and report the mismatch. Never substitute another model or effort.

## A repo that does not resolve by name

valkyrie resolves `--repo <name>` to the one checkout under its `repos.roots` (default `~/Code`) whose origin is that
name, and exits 2 on none or many. Then try `--cwd` with the parent folder of your main checkout plus `/<repo>`, once
`git -C <path> rev-parse --show-toplevel` prints that same path: a `--cwd` inside another checkout launches into that
repo, exits 0, and looks normal. Check the ack's `worktree` after it. A path that does not prove out makes the ticket
blocked: escalate it, and keep the others moving.

## Your peer id and the first contact

Use the explicit `--leader <peer>` from [Your peer](../../../docs/launch.md#your-peer) on each launch.
Check the ack's `prompt` against that peer.

When the ack is verified and its `coordination` is `SendMessage`, send one line to the launch `name` that names the
ticket and says you are its leader; do not restate the assignment. The Executor takes your `from` only when your
`valkyrie list` row names it and your run file holds its ticket and your session id, so write the run file at step 1.
An ack that names another leader briefs that Executor wrong: send it the correction, pass `--leader` on each later
launch, and read its ticket and PR in step 4 in place of a report, counting it blocked until one of them moves.

## Exit codes

Read each by [the launch doc's step 5](../../../docs/launch.md#5-read-the-exit-code-then-the-ack). For you:

- **1:** the ticket is blocked. Reap the tab the ack names by [confirm.md](confirm.md#reap-a-dead-executors-tab); when
  the stop finds no record (exit 2), name the tab and the worktree in your report, and leave them.
- **2:** the ticket is blocked: escalate it with what valkyrie printed. (A Claude launch re-enters an existing
  worktree, and says so on stderr.)
- **4:** never relaunch. A live row whose `worktree` ends in the ticket id owns the ticket; any other holder makes it
  blocked: escalate it with the holder.
- **127:** escalate it. **128+n:** report it.
