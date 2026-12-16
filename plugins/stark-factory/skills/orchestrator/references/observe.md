# Observe a live Executor

Read from [the Orchestrator skill](../SKILL.md#protocol). You wake on an Executor's report or message, and on a line
of `valkyrie watch`, which reads each Executor's process, screen and log in tested code and prints one line when its
state changes, and one when a Claude reply stays silent for 5 minutes (`--stall 300`). No timer wakes you, and you
never poll a screen. Log each wake as `wake: <state> <worker>`, `wake: stalled <worker>` or `wake: message <worker>`,
and run the test of [A long `working`](#a-long-working). The watch needs valkyrie 0.32.0 or later: an older one exits 2
on `--stall`.

## The watch

- **Claude:** run one watch for the whole run, under the Monitor tool with a `timeout_ms` of 1800000. Arm it at the
  first launch. It watches each worker on the machine and reads the worker records each round, so it sees each
  Executor you launch later with no new arm. The filter keeps the Executors of the tickets in your run file, read
  again at each line, so a ticket that joins later needs no new arm. `timeout 1740` ends the command before the
  Monitor timeout, and `exit 0` ends it clean, so the task list shows no `Terminated` task. When the command ends
  (about 29 minutes), arm it again at once: the new watch prints each change since. Do not stop it at a launch or at
  an `exited` line. Stop it (TaskStop) only at the stand-down, or when no Executor is live and none will launch.

  ```
  RUN="$HOME/.cache/stark-factory/run-<launch id>.json"; timeout 1740 valkyrie watch --json --stall 300 | while IFS= read -r l; do printf '%s\n' "$l" | jq -c --slurpfile run "$RUN" 'select(.launcher == "executor" and (.ticket as $t | $run[0].tickets | index($t)) and (.stalled == true or .state == "prompt" or .state == "idle" or .state == "exited"))' 2>/dev/null; done; exit 0
  ```

- **Codex and Agy:** run one watch over each live Executor, by its verified ack's `name`. Run it again after each round of
  launches and after an `exited` line, with the names live then. Stop it once no Executor is live. Run
  `valkyrie watch --json --stall 300 --worker <name a> --worker <name b> --until-change` as one
  blocking command. On Codex wait for its `exec_command` session with empty `write_stdin` calls. On Agy wait for
  the shell command to finish. Act on the line, then run it again; a `started` line, or a `working` line with no `stalled`, needs no act.
  Always name a `--worker`.

## Each state

- **`prompt`:** read it once with `valkyrie read <name> --lines 40`, and act by [Keys](#keys).
- **`idle`:** do not read its screen. Act on its last report or message by step 4. Leave it when it waits on you (a
  question, a `ship waits`) or named a wait since its last idle (the ship's CI, a review run, a hold). Else send it
  one message:
  `<ticket>: you went idle with the ticket open. Report your status in one line, then carry on with the next spine step.`
  A second unexplained idle on the same step is a blocker: escalate it.
- **`exited`:** read [confirm.md](confirm.md#a-dead-executor).
- **`"stalled": true`** on a `working` line: read [A stalled Executor](#a-stalled-executor).

## A stalled Executor

A Claude reply can think for 25 minutes and end at its output limit with no edit. The watch prints a `working` line
with `"stalled": true` when one reply finishes no step (no thinking, text or tool call) for 300 seconds, one time for
each reply.

1. When a later watch line of that Executor came after the stalled line, the reply has ended: do nothing more.
2. Else interrupt it by [Keys](#keys): `valkyrie send --key escape --to <name>`.
3. On its next `idle` line, send this message in place of the "went idle" one: `<ticket>: your last reply ran 5
   minutes with no finished step. Make the smallest slice that compiles, test it, commit it, then plan the next.`

A second stalled line on the same step is a blocker: escalate it.

## A long `working`

A worker that hangs inside a tool call sends no watch line. At each wake, test each other live Executor: this prints
its progress file and log when either changed in the last 30 minutes.

```
find ~/.cache/stark-factory -maxdepth 1 -mmin -30 '(' -name '<ticket>.json' -o -name '<ticket>.log.jsonl' ')'
```

With nothing printed and no message from it in those 30 minutes, ask it its state. With still no change at a later
wake, send the Escape key and the same question; then escalate. A held Executor is not silent.

## A lazy or held Executor

- **Lazy:** it stops short with its ticket open: it asks for a GO its launch gave, offers the next spine step in place
  of doing it, skips the review tier or the ship's sweep, or reports `done` with no merged PR. Send it one message that
  names the step and tells it to carry on. A second time on the same step is a blocker: escalate it.
- **Slow:** in a run, it runs a test or waits on CI for its own ticket. Send it one message: the ship runs them
  ([the spine's §3](../../../docs/worker-spine.md#3-verify-live)).
- **Held:** `held: <merge or release> by the ticket's settings` waits on the operator. Do not stamp, nudge or escalate
  it, and send no `unblocked`. A held ship holds each deferred ticket of its repo: name them in your report.

## Keys

Name the Executor by its verified ack's `name`; escalate a refusal (exit 2) of `valkyrie send --key` or `--type`.

- **Interrupt** a busy Executor with `valkyrie send --key escape --to <name>`. Escalate one not `idle` by your next
  wake. An interrupt drains nothing: when you tell it why, name what you sent before.
- **A known menu** whose answer is yours: send the one key that picks it (`valkyrie send --key <key> --to <name>`, a
  digit `1` to `9`, `up`, `down`, `enter` or `escape`), then read the screen once more. To go on with its own ticket's
  work: go on. "Switch to Opus 5.5 and continue", or paid usage: the option with no extra cost. Never switch a pinned model. Escalate if no choice preserves it.
- **A permission prompt or a sign-in** is the operator's consent, never yours: escalate it.
- **A slash command**, almost never: `valkyrie send --type`, then `--key enter`, then `valkyrie read`. Never `/clear`
  an Executor, and never type prose.
