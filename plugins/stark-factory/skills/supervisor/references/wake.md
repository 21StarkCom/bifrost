# The wake

Read from [the Supervisor skill](../SKILL.md#protocol), at each wake: a watch
line, a message from an Orchestrator, or an operator message. Append its
`wake:` line to the log first, by [the skill's log rule](../SKILL.md#the-log).

1. **Free slots.** For each `live` or `reported` epic, test
   `~/.cache/stark-factory/run-<epic>.json` and
   `~/.cache/stark-factory/run-<epic>.settings.json`. When both files are
   missing, the slot is free: go to the skill's step 7. You write the
   settings file before the launch, and the Orchestrator deletes both files at
   the end of its run. So a missing run file beside a settings file is an
   Orchestrator that has not written its run file yet, not a free slot. Then,
   when an epic is `queued`, go to the skill's step 3: it reads the settings
   again, so a `parallel` that the pane raised starts an Orchestrator now.
2. **A `prompt` line.** A menu waits in an Orchestrator's tab. Read it once,
   with `valkyrie read <name> --lines 20`. Act only on these screens:
   - **A known menu.** A menu that offers "Switch to Opus 5.5 and continue",
     or paid usage: take the option with no extra cost. Send only its number,
     with `valkyrie send --key <digit> --to <name>`, then read the screen once
     more to see that it took.
   - **A permission prompt or a sign-in.** Do not answer it. Put it on one
     `Needs you (Your hands: …)` line that names the tab and the page.
   - **Any other screen.** Leave it alone.
3. **An `exited` line.** An Orchestrator whose run finished exits after its
   `report:` and its `ended:`, by its stand-down: part 1 finds its free slot.
   An Orchestrator that exits with its run file still on disk died: put it on
   one `Needs you (Yours: …)` line with its epic and your recommendation: a
   new launch on its epic once its worktree and its branch are removed by
   [the launch doc's step 6](../../../docs/launch.md#6-after-the-launch).
   valkyrie refuses a new Orchestrator while the dead one's worktree stands
   (exit 2).
4. **Silence.** Silence reads files. For each `live` Orchestrator, take the
   newest change time of its run file `run-<epic>.json`, its log
   `run-<epic>.log.jsonl`, and the progress file `<ticket>.json` of each
   ticket in its run file's `tickets`, all in `~/.cache/stark-factory/`. This
   command prints each of those files changed in the last 30 minutes:

   ```
   find ~/.cache/stark-factory -maxdepth 1 -mmin -30 '(' -name 'run-<epic>.json' -o -name 'run-<epic>.log.jsonl' -o -name '<ticket a>.json' -o -name '<ticket b>.json' ')'
   ```

   The parentheses are quoted, not escaped: the guard of a worktree session
   refuses a command that carries a backslash. When it prints nothing, the
   Orchestrator had no change for 30 minutes: send it one message by
   [the route](../SKILL.md#the-route) that asks for its state.
