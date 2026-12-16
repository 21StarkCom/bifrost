---
name: stark-factory-run-list
runtimes:
  - claude
  - codex
  - agy
description: "Use when the operator asks for a Slack List of an Orchestrator or Supervisor run, or to stop the sync of one: one row for each epic and each ticket, kept current until the run ends."
argument-hint: "[<SUPERVISOR-n | epic id | ORCHESTRATOR-n>] [--name <text>] | stop <run id>"
---

## Help

If `$ARGUMENTS` holds a standalone `--help`, `-h` or `help`, follow [standard help](../../docs/help.md), then stop.

# stark-factory-run-list

Make a Slack List that mirrors one Orchestrator or Supervisor run: one row for each epic and each ticket. A watcher
syncs it each 2 minutes from the run's files in `~/.cache/stark-factory` and from ticketctl, and ends with one last
sync once the run file is gone. The plugin's `tools/factory_run_list.ts` does the work; its `--help` gives each verb.

## Arguments

- `<run id>`: the launch id in the run file's name: `SUPERVISOR-n`, or an Orchestrator's epic id or `ORCHESTRATOR-n`.
  With none, the run of this session.
- `--name <text>`: the List's name. `stop <run id>`: stop that run's watcher, then report.

## Steps

Set `TOOLS="$(realpath "<base directory>/../../tools")"`, `<base directory>` this SKILL.md's folder (keep `realpath`:
on Codex it is a link). For `stop`, run `node "$TOOLS/factory_run_list.ts" stop <run id>`, report its line, and stop.

1. **Find the run** with no run id: the `supervisor-*.json` or `run-*.json` file in `~/.cache/stark-factory` (not a
   `.settings.json` or `.stats.json`) whose `session` is `$CLAUDE_CODE_SESSION_ID` (`$CODEX_THREAD_ID` on Codex, `$ANTIGRAVITY_CONVERSATION_ID` on Agy). With
   no match, ask for the run id.
2. **A `SUPERVISOR-n` run:** write each epic's children (`ticketctl task children --json <epic>`, each child's `key`)
   to a file under `mktemp -d`, as `{"EI-100": ["EI-101", "EI-102"]}`.
3. **Name it:** `--name`, else the epics' theme in a few words, then `run (Supervisor)` or `run (Orchestrator)`.
4. **Start it:** `node "$TOOLS/factory_run_list.ts" start <run id> --name '<name>' [--children <file>]`. It makes and
   shares the List, prints its URL, and starts the watcher; a second `start` reuses the List and adds new children.
5. **Report** the List's URL, the watcher's pid and its log path.

`start` shares the List with the user of slackctl's read token. On `not shared` (no user's token), and on
`share incomplete` with no later sync line that the user `owns the List and needs no share`, share it by hand. A sync
writes only the done box, the status, the PR and the notes, so a rename in Slack stays.
