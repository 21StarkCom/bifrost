# Observe a live Executor

Read from [the Orchestrator skill](../SKILL.md#protocol).

You wake on two things only: an Executor's report or message, and a line of
`valkyrie watch`. The host reads each Executor's process, screen and session
log in tested code, and prints one line when its state changes. No timer wakes
you, and you never poll a screen. At each wake, also run the silence test of
[A long `working`](#a-long-working).

## The watch

Run one watch for the run, over each live Executor, by the launch `name` that
its verified ack gave. Arm it after your first round of launches. Arm it again
after each later round, and after an `exited` line, with the names that are
live then. Stop it once no Executor is live.

- **Claude:** run it under the Monitor tool, with a `timeout_ms` of 1800000.
  Stop the old monitor (TaskStop) before you arm a new one, so that one watch
  runs. The filter keeps the three states you act on:

  ```
  valkyrie watch --json --worker <name a> --worker <name b> | jq -c --unbuffered 'select(.state == "prompt" or .state == "idle" or .state == "exited")'
  ```

  When the monitor expires, arm it again at once. An expiry is no wake: it
  takes no log line and no pass. The new watch prints each change since the
  last line it reported, so no change is lost.
- **Codex:** run it as one blocking command. `exec_command` returns a
  `session_id` while it runs; poll that session with an empty `write_stdin`
  until it exits. It exits after its first line. Act on that line, then run it
  again:

  ```
  valkyrie watch --json --worker <name a> --worker <name b> --until-change
  ```

  A `started` line (the first line for a new Executor) or a `working` line
  needs no act: run the watch again. Always name at least one `--worker`: a
  watch with none watches every worker on the host.

A message from an Executor wakes you by itself, on either runtime. Each wake
appends one line to the run's log, by
[the progress-pane doc](progress-pane.md): `wake: <state> <worker>` for a
watch line, and `wake: message <worker>` for a report or a message.

## Each state

- **`prompt`** — a menu waits in its tab: a permission, a question, the trust
  or hooks menu, or the exit menu. Read it once, with
  `valkyrie read <name> --lines 40`, and answer it under
  [Terminal control](../SKILL.md#terminal-control) when the answer is yours to
  give. Escalate a permission prompt or a sign-in.
- **`idle`** — its turn ended. Do not read its screen. Check, in this order:
  1. Its last report or message: act on it by step 4 (`done`, `blocked`,
     `follow-up`, `held`, a question).
  2. It waits on you: you told it to hold its merge, or it asked you
     something you have not answered.
  3. It named a wait in a progress line since its last idle (CI, a review
     run, a hold): leave it.
  4. Else it may be stuck or lazy. Send it one message by
     [Coordination route](../SKILL.md#coordination-route):
     `<ticket>: you went idle with the ticket open. Report your status in one line, then carry on with the next spine step.`
     An idle that follows its answer needs no second message. A second
     unexplained idle on the same step is a blocker: escalate it.
- **`exited`** — its process is gone. Read [deaths.md](deaths.md) before you
  act.

An Executor that reported `held` waits on the operator's ticket settings: it
is not stuck, and you do not nudge it.

## A long `working`

A worker that hangs inside a tool call stays `working` and sends nothing, so
no watch line comes for it. So at each wake, whatever woke you, test each
other live Executor for silence: its progress file and its log, both in
`~/.cache/stark-factory/`. This command prints each one changed in the last
30 minutes:

```
find ~/.cache/stark-factory -maxdepth 1 -mmin -30 '(' -name '<ticket>.json' -o -name '<ticket>.log.jsonl' ')'
```

When it prints nothing, and the Executor sent you no message in those 30
minutes either (`/executor` sends a progress line at least that often), it
had no change for 30 minutes. Send it one message by [Coordination route](../SKILL.md#coordination-route) that asks for
its state. One that still has no change at a later wake gets the Escape
interrupt of [Terminal control](../SKILL.md#terminal-control) and the same
question; one that still does not move is escalated. A held Executor is not
silent. A run in which every Executor hangs wakes nothing: the operator sees
each such ticket `stalled` on the progress pane.

## A lazy Executor

An Executor is lazy when it stops short with its ticket open: it asks for a
GO, which its launch already gave for every step of its ticket (a live write,
a merge, a close), offers to do the next spine step instead of doing it,
skips the review tier or the live verification, or reports `done` with no
merged PR. Send it one message through
[Coordination route](../SKILL.md#coordination-route) that names the step and
tells it to carry on; never type it into its terminal. A second lazy report
on the same step is a blocker: escalate it.

## A held Executor

An Executor can report `held: <merge or release> by the ticket's settings`: the
operator's ticket settings hold that step
([the spine's holds](../../../docs/worker-spine.md#holds)). It is not a
block. Do not stamp its file, do not escalate it, and send no `unblocked`:
the Executor goes on by itself once the operator clears the setting.

On a no-queue repo ([Authority](../SKILL.md#authority)), a `held: merge`
gives up its merge turn: let the next Executor there merge. When the hold
clears, the held Executor's `pr-merge` rebases through any merge that ran
meanwhile. A `held: release` keeps the turn, since two release chains never
run there at once. Name the Executors it holds in your report.
