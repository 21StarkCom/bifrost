# The tick

Read from [the Supervisor skill](../SKILL.md#protocol), at each wake. Part 1
runs at each wake: the timer's `tick`, a message from an Orchestrator, an
operator message, and a timer that exits with no `tick`. Parts 2 and 3 run
only at a `tick`.

1. **Free slots.** For each `live` or `reported` epic, test
   `~/.cache/stark-factory/run-<epic>.json` and
   `~/.cache/stark-factory/run-<epic>.settings.json`. When both files are
   missing, the slot is free: go to the skill's step 7. You write the
   settings file before the launch, and the Orchestrator deletes both files at
   the end of its run. So a missing run file beside a settings file is an
   Orchestrator that has not written its run file yet, not a free slot. Then,
   when an epic is `queued`, go to the skill's step 3: it reads the settings
   again, so a `parallel` that the pane raised starts an Orchestrator now.
2. **Screens.** Read the screen of each Orchestrator tab and each Executor tab
   of the run: `tmux capture-pane -p -t <pane>` in tmux,
   `muxctl read-screen <surface UUID> --lines 20` in cmux. An Orchestrator
   whose run finished closes its own tab after its `report:` and its
   `ended:`, by its stand-down. An Orchestrator that reported a blocked or
   held ticket or an open question keeps its tab, and so does an Orchestrator
   whose stand-down stopped on a check. So skip only an Orchestrator tab that
   is gone. Act only on these screens:
   - **A known menu.** A menu that offers "Switch to Opus 5.5 and continue",
     or paid usage: take the option with no extra cost. Send only its number,
     with `tmux send-keys` or `cmux send`.
   - **A permission prompt or a sign-in.** Do not answer it. Put it on one
     `Needs you (Your hands: …)` line that names the tab and the page.
   - **Any other screen.** Leave it alone.
3. **Silence.** Silence reads files. For each `live` Orchestrator, take the
   newest change time of its run file `run-<epic>.json`, its log
   `run-<epic>.log.jsonl`, and the progress file `<ticket>.json` of each
   ticket in its run file's `tickets`, all in `~/.cache/stark-factory/`. This
   command prints each of those files changed in the last 30 minutes:

   ```
   find ~/.cache/stark-factory -maxdepth 1 -mmin -30 '(' -name 'run-<epic>.json' -o -name 'run-<epic>.log.jsonl' -o -name '<ticket a>.json' -o -name '<ticket b>.json' ')'
   ```

   The parentheses are quoted, not escaped: the guard of a worktree session
   refuses a command that carries a backslash. When it prints nothing, the Orchestrator had no change for 30 minutes: send
   it one message by [the route](../SKILL.md#the-route) that asks for its
   state.
