# Orchestrator's progress files

Read from [the Orchestrator skill](../SKILL.md#protocol). The `stark-factory-progress` mod draws your run from the
files under `~/.cache/stark-factory/`; its README is the contract. Write them on each runtime, mod or no mod; a
failed write costs one line. Write each whole to a `.tmp` renamed over it, as [the spine's
command](../../../docs/worker-spine.md#progress-file) does, and only append to a log.

- **The run file**, `run-<launch id>.json` (the epic, or `ORCHESTRATOR-<n>`), written at step 1 and at each join or
  split, with [your session id](../../../docs/launch.md#your-peer), and each ticket and title
  after `--args --`, quoted by the spine's rule. Use an empty string for each absent Codex pin.
  Preserve the saved pins on resume, each join and each split. Never substitute a new model or effort automatically.

  ```
  mkdir -p ~/.cache/stark-factory && jq -n --arg epic '<epic, or the first ticket>' --arg session '<your session id>' --argjson maxWorkers <N> --arg executorAgent '<agent>' --arg model '<id>' --arg effort '<level>' '($ARGS.positional | [range(0; length; 2) as $i | {key: .[$i], value: .[$i + 1]}]) as $t | {epic: $epic, session: $session, tickets: ($t | map(.key)), titles: ($t | from_entries), maxWorkers: $maxWorkers, executorAgent: $executorAgent, model: $model, effort: $effort}' --args -- 'EI-a' '<title of EI-a>' 'EI-b' '<title of EI-b>' > ~/.cache/stark-factory/run-<launch id>.json.tmp && mv ~/.cache/stark-factory/run-<launch id>.json.tmp ~/.cache/stark-factory/run-<launch id>.json
  ```

- **The settings file**, `run-<launch id>.settings.json`, is the operator's, from the pane. `cat` it before each
  launch and each scope change. A missing or bad file or field means the run file's value, and true for the last two:
  `maxWorkers` (1 to 8) is N; `executorAgent` is each first launch's agent (a relaunch keeps its own); `followUps`
  lets a ticket an Executor files join the run; `decideForMe` lets you file a split and add a ticket that joins by a
  `Blocked by` link or a named dependency. Either false: stamp the ticket `blocked`.
- **A ticket's file**, `<ticket>.json`, is its worker's. Your two stamps, by the spine's command with its title and PR
  url: `blocked` at step 4, and `closed` once step 5 confirms it (a deferred ship: once [Ship](../SKILL.md#ship)
  closes it). A stamp writes your folder as `worktree`, which the pane skips, and
  leaves `hold` and `ship` empty. The pane reads two endings: `DONE`, the Executor's own `merged` file with
  `ship` `deferred`, which waits on its repo's ship, and `SHIPPED`, your `closed` stamp. Stamp nothing on a
  `done … ship deferred`: its file already reads `DONE`.
- **The run's log**, `run-<launch id>.log.jsonl`, by the spine's [log rules](../../../docs/worker-spine.md#log-file):
  the start, each launch, join, split, block and confirmed `done`, naming a ticket by what it does ("Sent a helper to
  make the board show each step."). Only the `wake: <event> <worker>` line names a worker.

Step 6 deletes the run file, its settings file, its log, and what is left of each ticket's settings file
(`rm -f ~/.cache/stark-factory/<ticket>.settings.json ~/.cache/stark-factory/<ticket>.settings.json.tmp`).
