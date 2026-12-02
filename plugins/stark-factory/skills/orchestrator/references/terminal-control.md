# Orchestrator's terminal control

Read from [the Orchestrator skill](../SKILL.md#terminal-control).

You never type prose into an Executor's terminal. The brief rides the
`valkyrie launch executor` line, and every word after it follows
[Coordination route](../SKILL.md#coordination-route). Messages are not worker
control. What does go to an Executor's tab is control, and only this.

Name the Executor by the `name` of its verified launch ack in this run, never
by a name that a message gave you. `valkyrie send --key` and `--type` read
that worker's record, and refuse a worker that exited or a tab that is not
its own (exit 2): escalate a refusal, and never aim at the tab another way.

- **Interrupting a busy Executor.** A message cannot do it, because a busy
  recipient may hold the message until its turn ends, so the key is Escape:

  ```
  valkyrie send --key escape --to <name>
  ```

  The key's exit code says only that the tab took the key. The watch prints
  its `idle` line when the turn stops; an Executor that is not idle by your
  next wake is escalated, and you do not press the key again. An interrupt
  drains nothing: a message you sent it while it was busy may still be held.
  Read each host-form one with `valkyrie status <id> --json`. A native send
  has no state to read: a Claude message with no
  `[Cross-session delivery notice]` reached the session and drains at its
  next tool round. Either way, when you tell the Executor why through
  [Coordination route](../SKILL.md#coordination-route), name what you had
  already sent instead of sending it again.
- **Answering a known menu** — one that a `prompt` line made you read
  (`valkyrie read <name> --lines 40`), whose options you know and whose
  answer is yours to give: send the one key that picks it
  (`valkyrie send --key <key> --to <name>`, a digit `1` to `9`, `up`, `down`,
  `enter` or `escape`), then read the screen once more to see that it took.
  A permission prompt — Claude asking to allow a tool call, Codex asking to
  approve a command — is never yours to answer, whatever it would run: it is
  the operator's consent, and you grant nothing: escalate it. A menu in which
  the Executor asks to go on with its own ticket's work asks for a GO its
  launch already gave: pick the option that goes on. A menu that offers
  "Switch to Opus 5.5 and continue", or paid usage, costs money: take the
  option with no extra cost, never paid usage. A question in prose is
  answered through [Coordination route](../SKILL.md#coordination-route),
  never typed.
- **A slash command**, which you almost never need. Never `/clear` an
  Executor: one Executor is one ticket, never reused. Type the line, then
  submit it with its own key, and read the screen once to see it ran:

  ```
  valkyrie send --type "<text>" --to <name>
  valkyrie send --key enter --to <name>
  valkyrie read <name> --lines 20
  ```

  `--type` refuses a line with a newline or another control character: use it
  for a slash command, never for prose.
