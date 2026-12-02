---
name: stark-factory-run-list
runtimes:
  - claude
  - codex
description: "Use when the operator asks for a Slack List of an Orchestrator or Supervisor run, or to stop the sync of one: one row for each epic and each ticket, kept current until the run ends."
argument-hint: "[<SUPERVISOR-n | epic id | ORCHESTRATOR-n>] [--name <text>] | stop <run id>"
---

## Help

If `$ARGUMENTS` contains a standalone `--help`, `-h`, or `help`,
follow [standard help](../../docs/help.md), then stop.

# stark-factory-run-list

Make a Slack List that mirrors one Orchestrator or Supervisor run, and start its sync.
The List has one row for each epic and each ticket, and seven columns: the
ticket, a done box, the status, the kind, the epic, the PR and notes. A
watcher process syncs it each 2
minutes from the run's files in `~/.cache/stark-factory` and from ticketctl. The
watcher ends by itself after the run file is gone, with one last sync. It only
reads the run's files, so Orchestrator and Supervisor change no step for it.

The plugin's `tools/factory_run_list.ts` does the work. Its `--help` gives each verb and file.

## Arguments

- `<run id>`: `SUPERVISOR-n` for a Supervisor run, the epic id (such as `EI-n` or `STARK-n`) or `ORCHESTRATOR-n` for an Orchestrator
  run: the launch id in the name of its run file. With none, use the run of
  this session (step 1).
- `--name <text>`: the name of the List.
- `stop <run id>`: stop the watcher of that run, then report.

## Steps

```bash
TOOLS="$(realpath "<base directory>/../../tools")"
```

`<base directory>` is the folder of this SKILL.md. Claude names it when the
skill loads (`Base directory for this skill: …`). Codex names the SKILL.md path
in its list of skills, under a root alias such as `r0` that its instructions
define. The tool is two folders up, in the plugin's `tools/`. Keep `realpath`:
on Codex the folder is a link, and `node` reads a `..` after a link as text.

For `stop <run id>`, run `node "$TOOLS/factory_run_list.ts" stop <run id>`, report
its line, and stop. Else:

1. **Find the run.** With no run id, find the run file in
   `~/.cache/stark-factory` (`supervisor-*.json` or `run-*.json`, not
   `*.settings.json` or `*.stats.json`) whose `session` is this session's id
   (`$CLAUDE_CODE_SESSION_ID`, or `$CODEX_THREAD_ID` on Codex). With no match,
   stop and ask for the run id.
2. **List the children.** For a `SUPERVISOR-n` run, list the children of each
   epic in the run file's `epics` with `ticketctl task children --json <epic>`.
   Write a JSON map of each epic to the `key` of each child to a file under
   `mktemp -d`: `{"EI-100": ["EI-101", "EI-102"]}`. An Orchestrator run needs
   no file: its run file names its tickets.
3. **Pick the name.** Use `--name` when the operator gave one. Else name the
   theme of the epics in a few words, then `run (Supervisor)` or `run (Orchestrator)`:
   `AWS parity run (Supervisor)`.
4. **Start it:**

   ```bash
   node "$TOOLS/factory_run_list.ts" start <run id> --name '<name>' [--children <file>]
   ```

   It makes the List, shares it with the operator's Slack user, prints its
   URL, and starts the watcher. A second `start` on the same run uses the same
   List, adds the children of a new `--children` file, and starts a watcher
   only when none runs. The first sync adds one row about each 3 seconds, for
   Slack's rate limit.
5. **Report** the List URL, the watcher's pid and its log path from the
   output.

## Traps

- The List writes go through `slackctl` with its write token.
  `start` shares the List with the user of slackctl's read token. When it
  prints `not shared`, the read token is not a user's: the operator cannot
  open the List until it is shared.
- When both slackctl tokens are the operator's, the operator owns the List,
  and Slack refuses the share: `start` prints `share incomplete`. The next
  sync that adds a row then prints that the user `owns the List and needs no
  share`. A sync that adds no row cannot tell. Without that line, share the
  List by hand.
- The tool makes no view. The List shows Slack's default views; a view
  grouped by Epic is one the operator makes in Slack.
- A rename of a choice or of the List in Slack stays: a sync writes only the
  cells of the done box, the status, the PR and the notes.
