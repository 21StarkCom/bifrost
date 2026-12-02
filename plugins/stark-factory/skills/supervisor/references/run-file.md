# The Supervisor run file

Read from [the Supervisor skill](../SKILL.md#the-run-file).

`~/.cache/stark-factory/supervisor-<launch id>.json` is the state of one
Supervisor run. `<launch id>` is `SUPERVISOR-<n>`, `<n>` the number of the
first epic. The Supervisor writes it; the pane and the launcher only read it.

## The shape

The file holds these fields, and no other field:

- `session`: the session id of the Supervisor.
- `epics`: the epics, in the order of the `start` list.
- `orchestrators`: one object for each epic, keyed by the epic:
  - `launch`: the Orchestrator's launch id (the epic), or null while
    `queued`.
  - `session`: the Orchestrator's session id from the launch ack, or null.
  - `state`: `queued`, `live`, `reported` or `ended`.
- `settings`: `maxWorkers`, `parallel`, `executorAgent`, `followUps` and
  `decideForMe`.

Example:

```json
{
  "session": "6f1c2a9e-0b7d-4c55-9e1a-3d2f8a7b4c10",
  "epics": ["EI-100", "EI-200"],
  "orchestrators": {
    "EI-100": {"launch": "EI-100", "session": "a3e9d0f2-55c1-4b8e-8f2a-1c7d9e6b3a44", "state": "live"},
    "EI-200": {"launch": null, "session": null, "state": "queued"}
  },
  "settings": {"maxWorkers": 4, "parallel": 1, "executorAgent": "claude", "followUps": true, "decideForMe": true}
}
```

## The writes

Each write goes to a temp file and renames it over the old one, so a reader
never sees half a file. Quote each value by
[the spine's rule](../../../docs/worker-spine.md#progress-file).

The first write, at step 1, with each epic `queued`:

```
mkdir -p ~/.cache/stark-factory && jq -n --arg session '<your session id>' --argjson maxWorkers 4 --argjson parallel 1 --arg executorAgent 'claude' '$ARGS.positional as $e | {session: $session, epics: $e, orchestrators: ($e | map({key: ., value: {launch: null, session: null, state: "queued"}}) | from_entries), settings: {maxWorkers: $maxWorkers, parallel: $parallel, executorAgent: $executorAgent, followUps: true, decideForMe: true}}' --args -- 'EI-100' 'EI-200' > ~/.cache/stark-factory/supervisor-SUPERVISOR-100.json.tmp && mv ~/.cache/stark-factory/supervisor-SUPERVISOR-100.json.tmp ~/.cache/stark-factory/supervisor-SUPERVISOR-100.json
```

Your session id is `echo "$CLAUDE_CODE_SESSION_ID"`, run as its own command
and pasted in.

A change of one Orchestrator's entry, from the file you read:

```
jq --arg e 'EI-100' --arg s '<Orchestrator session id>' --arg st 'live' '.orchestrators[$e] = {launch: $e, session: $s, state: $st}' ~/.cache/stark-factory/supervisor-SUPERVISOR-100.json > ~/.cache/stark-factory/supervisor-SUPERVISOR-100.json.tmp && mv ~/.cache/stark-factory/supervisor-SUPERVISOR-100.json.tmp ~/.cache/stark-factory/supervisor-SUPERVISOR-100.json
```

A rerun of `start` in a new session, from the file you read, before any
other write:

```
jq --arg s '<your session id>' '.session = $s' ~/.cache/stark-factory/supervisor-SUPERVISOR-100.json > ~/.cache/stark-factory/supervisor-SUPERVISOR-100.json.tmp && mv ~/.cache/stark-factory/supervisor-SUPERVISOR-100.json.tmp ~/.cache/stark-factory/supervisor-SUPERVISOR-100.json
```

## The settings file of each epic

Before each Orchestrator starts, write its settings file. The Orchestrator
reads it before each launch, by
[its progress-pane doc](../../orchestrator/references/progress-pane.md). Put
in `maxWorkers`, `followUps`, `decideForMe` and `executorAgent` as the skill's
step 3 read them:

```
jq -n --argjson maxWorkers 4 --argjson followUps true --argjson decideForMe true --arg executorAgent 'claude' '{maxWorkers: $maxWorkers, followUps: $followUps, decideForMe: $decideForMe, executorAgent: $executorAgent}' > ~/.cache/stark-factory/run-EI-100.settings.json.tmp && mv ~/.cache/stark-factory/run-EI-100.settings.json.tmp ~/.cache/stark-factory/run-EI-100.settings.json
```

## The log file

`~/.cache/stark-factory/supervisor-<launch id>.log.jsonl` holds your big steps,
one JSON line each, as [the skill's log rule](../SKILL.md#the-log) lists them.
The pane's Log tab shows them beside each Orchestrator's own log. Append a
line with the spine's log command, with this file in place of the ticket's:

```
mkdir -p ~/.cache/stark-factory && jq -nc --arg text '<the step, in plain words>' '{at: (now | todate), text: $text}' >> ~/.cache/stark-factory/supervisor-SUPERVISOR-100.log.jsonl
```

Write each line by [the spine's rules for a line](../../../docs/worker-spine.md#log-file):
plain words a five-year-old can follow, 20 words or fewer, and no ids. The
one exception is the `wake:` line of [the skill's log rule](../SKILL.md#the-log),
which names the Orchestrator by its launch name. Name
an epic by what it does: "Started the Orchestrator for the video work." or
"The Orchestrator for the video work finished: 12 of 12 jobs done."
