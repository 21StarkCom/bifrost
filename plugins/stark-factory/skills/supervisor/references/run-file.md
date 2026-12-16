# The Supervisor run file

Read from [the Supervisor skill](../SKILL.md#protocol). `~/.cache/stark-factory/supervisor-<launch id>.json` is the
state of one run. The Supervisor writes it; the pane and the launcher only read it. It holds only the fields that the
writes below make. An Orchestrator's `state` is `queued`, `live`, `reported` or `ended`.

## The writes

Each write renames a temp file over the old one. Quote each value by [the spine's
rule](../../../docs/worker-spine.md#progress-file). Get your runtime, peer and session from [Your peer](../../../docs/launch.md#your-peer).
Substitute the actual run id, epics and settings below. Use an empty string for an absent model or effort.
Save only explicit Codex pins. Start every epic as `queued` on a new run only.

```
mkdir -p ~/.cache/stark-factory && jq -n --arg runtime '<runtime>' --arg session '<your session id>' --arg model '<id>' --arg effort '<level>' --argjson maxWorkers 4 --argjson parallel 1 --arg executorAgent '<executor>' '$ARGS.positional as $e | {runtime: $runtime, session: $session, epics: $e, orchestrators: ($e | map({key: ., value: {launch: null, session: null, state: "queued"}}) | from_entries), settings: {model: $model, effort: $effort, maxWorkers: $maxWorkers, parallel: $parallel, executorAgent: $executorAgent, followUps: true, decideForMe: true}}' --args -- 'EI-100' 'EI-200' > ~/.cache/stark-factory/supervisor-SUPERVISOR-100.json.tmp && mv ~/.cache/stark-factory/supervisor-SUPERVISOR-100.json.tmp ~/.cache/stark-factory/supervisor-SUPERVISOR-100.json
```

On resume keep the stored runtime and pins. On an older file the runtime is Claude and both pins are empty.
Stop on a conflicting runtime or pin. Verify each `live` or `reported` Orchestrator against `valkyrie list --json`
before changing the session. For a legacy entry without a name, find exactly one live Claude Orchestrator for
that epic. Match its saved session to `sessionId` in `${XDG_STATE_HOME:-$HOME/.local/state}/agentctl/workers/<name>.json`.
Restore its `name` and `peerId` from that record and set the run's `runtime` to `claude` in the same write as
`.session`. If verification fails, keep the file unchanged and resume in the original session or handle a confirmed
exit by [the wake](../SKILL.md#the-wake). Re-arm the watch even when no epic is queued.

## Launch identity

Check the launch exit code and brief first. Save the launch acknowledgment under `mktemp -d`.
Use this filter with its path. A failed check leaves the run file intact. Report the error without a second launch.

```
jq -e --arg e 'EI-100' --slurpfile ack '<ack path>' '
  (.runtime // "claude") as $default
  | $ack[0] as $a
  | if (.orchestrators[$e].state == "queued" and $a.verified == true and $a.agent == $default
        and $a.leader == ($default + ":" + .session)
        and ($a.name | type == "string" and length > 0)
        and (($a.agent == "agy" and $a.sessionId == null and $a.peerId == null)
          or (($a.sessionId // "" | test("^[A-Za-z0-9][A-Za-z0-9._-]*\\z"))
            and $a.peerId == ($a.agent + ":" + $a.sessionId))))
    then .orchestrators[$e] = {launch: $e, name: $a.name, session: $a.sessionId, peerId: $a.peerId, coordination: $a.coordination, state: "live"}
    else error("unexpected Orchestrator identity") end' ~/.cache/stark-factory/supervisor-SUPERVISOR-100.json > ~/.cache/stark-factory/supervisor-SUPERVISOR-100.json.tmp && mv ~/.cache/stark-factory/supervisor-SUPERVISOR-100.json.tmp ~/.cache/stark-factory/supervisor-SUPERVISOR-100.json
```

Agy can return a verified launch before its first prompt supplies a conversation. Watch and send by the verified
`name`. A send refused for a missing conversation waits for the next worker event. Retry the send then, not the
launch. Record the confirmed receipt's `to` as `peerId` and its part after `agy:` as `session`.
Never construct `agy:null`. For later state changes update only `.orchestrators[$e].state`.

## The settings file of each epic

Before each Orchestrator starts, write the settings file it reads before each launch, with step 3's values;
`followUps` and `decideForMe` are true unless the pane set them false:

```
jq -n --argjson maxWorkers 4 --argjson followUps true --argjson decideForMe true --arg executorAgent '<executor>' '{maxWorkers: $maxWorkers, followUps: $followUps, decideForMe: $decideForMe, executorAgent: $executorAgent}' > ~/.cache/stark-factory/run-EI-100.settings.json.tmp && mv ~/.cache/stark-factory/run-EI-100.settings.json.tmp ~/.cache/stark-factory/run-EI-100.settings.json
```

## The log file

Append each big step to `~/.cache/stark-factory/supervisor-<launch id>.log.jsonl` with the spine's log command and
[rules for a line](../../../docs/worker-spine.md#log-file), this file in place of the ticket's. Name an epic by what
it does: "The Orchestrator for the video work finished: 12 of 12 jobs done." Only a `wake:` line names an
Orchestrator. A write that fails costs one line.
