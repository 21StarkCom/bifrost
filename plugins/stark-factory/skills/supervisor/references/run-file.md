# The Supervisor run file

Read from [the Supervisor skill](../SKILL.md#protocol). `~/.cache/stark-factory/supervisor-<launch id>.json` is the
state of one run. The Supervisor writes it; the pane and the launcher only read it. It holds only the fields that the
writes below make. An Orchestrator's `state` is `queued`, `live`, `reported` or `ended`.

## The writes

Each write renames a temp file over the old one. Quote each value by [the spine's
rule](../../../docs/worker-spine.md#progress-file). Your session id is `echo "$CLAUDE_CODE_SESSION_ID"`, run as its
own command and pasted in. Step 1, each epic `queued`:

```
mkdir -p ~/.cache/stark-factory && jq -n --arg session '<your session id>' --argjson maxWorkers 4 --argjson parallel 1 --arg executorAgent 'claude' '$ARGS.positional as $e | {session: $session, epics: $e, orchestrators: ($e | map({key: ., value: {launch: null, session: null, state: "queued"}}) | from_entries), settings: {maxWorkers: $maxWorkers, parallel: $parallel, executorAgent: $executorAgent, followUps: true, decideForMe: true}}' --args -- 'EI-100' 'EI-200' > ~/.cache/stark-factory/supervisor-SUPERVISOR-100.json.tmp && mv ~/.cache/stark-factory/supervisor-SUPERVISOR-100.json.tmp ~/.cache/stark-factory/supervisor-SUPERVISOR-100.json
```

A change of one entry, and a rerun's new session (`'.session = $s'`, before any other write):

```
jq --arg e 'EI-100' --arg s '<Orchestrator session id>' --arg st 'live' '.orchestrators[$e] = {launch: $e, session: $s, state: $st}' ~/.cache/stark-factory/supervisor-SUPERVISOR-100.json > ~/.cache/stark-factory/supervisor-SUPERVISOR-100.json.tmp && mv ~/.cache/stark-factory/supervisor-SUPERVISOR-100.json.tmp ~/.cache/stark-factory/supervisor-SUPERVISOR-100.json
```

## The settings file of each epic

Before each Orchestrator starts, write the settings file it reads before each launch, with step 3's values;
`followUps` and `decideForMe` are true unless the pane set them false:

```
jq -n --argjson maxWorkers 4 --argjson followUps true --argjson decideForMe true --arg executorAgent 'claude' '{maxWorkers: $maxWorkers, followUps: $followUps, decideForMe: $decideForMe, executorAgent: $executorAgent}' > ~/.cache/stark-factory/run-EI-100.settings.json.tmp && mv ~/.cache/stark-factory/run-EI-100.settings.json.tmp ~/.cache/stark-factory/run-EI-100.settings.json
```

## The log file

Append each big step to `~/.cache/stark-factory/supervisor-<launch id>.log.jsonl` with the spine's log command and
[rules for a line](../../../docs/worker-spine.md#log-file), this file in place of the ticket's. Name an epic by what
it does: "The Orchestrator for the video work finished: 12 of 12 jobs done." Only a `wake:` line names an
Orchestrator. A write that fails costs one line.
