# Launch a worker in a new tab

Read this when `/executor`, `/solo-agent` or `/orchestrator` runs with `--new-tab`. You are the launcher, not the
worker: no bind, no spine, no report and no stand-down, and never the worker's job in this session. Launch once, read
the result, and stop, except when you lead the Executor you launch ([step 6](#6-after-the-launch)).

## Your peer

For a Supervisor or Orchestrator, use the runtime of **this session**. Never infer it from the Executor choice
or an inherited variable. Replace `<runtime>` with `claude`, `codex` or `agy` and run this before any child launch.

```
jq -ner --arg runtime '<runtime>' '
  {claude: env.CLAUDE_CODE_SESSION_ID, codex: env.CODEX_THREAD_ID, agy: env.ANTIGRAVITY_CONVERSATION_ID}[$runtime] as $id
  | if ($id // "" | test("^[A-Za-z0-9][A-Za-z0-9._-]*\\z")) then $runtime + ":" + $id else error("missing or invalid session") end'
```

Use the whole result as `<peer>` for `--leader`. Store only the part after the colon as `session`.
If the runtime is unclear or the check fails, stop. Agy requires contract 2 and a host that routes Agy peers.
Check `valkyrie supervisor --help` for the selected runtime. Older launchers on contract 2 can still require Claude.
Never substitute another runtime when a launch fails.

## 1. Name the id

- **An Executor and a Solo agent:** the `<ticket>` given, else the `ticket` field of `ticketctl repo info --json`;
  with neither, stop and say so. Put the id first after the command.
- **An Orchestrator:** valkyrie makes the launch id: the epic, or `ORCHESTRATOR-<n>`, `<n>` the digits of the
  **first** ticket of `--tickets`. Never the id of a ticket Orchestrator will work: that id names its own worktree,
  which its step 2 then reads as the ticket's Executor.

## 2. Pick the repo

Pass `--repo <name>` through when given. For an Executor or a Solo agent with none, read the ticket
(`ticketctl task show <ticket>`): a ticket of another repo launches with `--repo <that repo>`, since valkyrie exits 0
on a launch into the wrong repo. Else pass `--cwd <main checkout>`: the first `worktree` line of
`git worktree list --porcelain`, run as its own command and pasted in (on Claude, a worktree session's guard refuses a
launch line with a variable or a `$(...)`). Never pass both.

## 3. Check that the id is free

No `valkyrie list --json` row may hold the id as its `worktree`'s last folder with a `state` other than `exited`, and
no `worktree` line of `git worktree list --porcelain` may end in `/<id>`: a Claude launch re-enters a leftover
worktree behind a normal ack. For another repo, run step 4's line with `--dry-run`, then
`git -C <the plan's cwd> worktree list --porcelain`. If either finds one, stop and say so: the id defaults to your
bound ticket, whose worktree is often the one you stand in.

## 4. Launch once

Use a valkyrie whose `valkyrie --version --json` prints `"contract": 1` or `2` (2 adds the agy runtime); else stop
and say so.

```
valkyrie launch executor <ticket> [--leader <peer>|operator] (--repo <name> | --cwd <main checkout>) [--agent <agent>]
valkyrie launch solo-agent <ticket> (--repo <name> | --cwd <main checkout>) [--agent <agent>] [-- <text>]
valkyrie launch orchestrator (<epic> | --tickets <ticket>,…) [--executor-agent <agent>] [--max-workers N] (--repo <name> | --cwd <main checkout>) [--agent <agent>] [--model <id>] [--effort <level>]
```

A flag you omit falls to `agents.launchers.<worker>` in idun's config, which valkyrie reads (built in: claude, and 3
workers). valkyrie writes `--max-workers N` into the kickoff only when N is not 3, so a 3 gives the plugin's
`max_workers` [option](options.md).

- **An Executor:** pass the explicit leader unchanged. With no `--leader`, resolve [your peer](#your-peer)
  first and pass `--leader <peer>`. An inherited session stamp can otherwise select the wrong leader.
- **A Solo agent:** only the operator's words go after `--`, on one line, one single-quoted word, each `'` as `'\''`.
- **An Orchestrator:** your `--agent` argument is the Executors' agent, so it goes on the line as `--executor-agent`;
  the line's `--agent` is your own runtime. Default `--executor-agent` to `codex` on Codex and `claude` otherwise.
  Leave `--new-tab` off. Valkyrie can omit Claude from the kickoff. For a Codex Orchestrator with an explicit
  Claude Executor choice, check the dry-run prompt for `--agent claude`. If missing, run in this tab with that flag.
  For explicit Codex model or effort flags, require both agents to be Codex. Pass each supplied flag through.
  [Check the pins](#check-the-pins) before launch. For other pairs, run the skill in this tab to pin only Codex Executors.
- **A Solo agent and an Orchestrator** leave the tab focused: the operator asked to see it.

### Check the pins

For a pinned Codex worker, first run the same launch with `--dry-run`. Check each explicit model in `argv` and
explicit effort in `codex.threadConfig.model_reasoning_effort`. When both Orchestrator and Executors use Codex,
require the same flags in the Orchestrator's `prompt` and `kickoff`. If any check fails, stop before launch and
report the mismatch. Earlier Valkyrie builds applied the pins only to the first process.

## 5. Read the exit code, then the ack

A nonzero exit is the answer: report what valkyrie printed, and do not work around it. Read stdout as JSON if any.

- **0** with `verified: true`: launched. The ack's `prompt` reads `/executor <ticket>` naming your leader (a peer
  leader's ack names the route in `coordination`; an operator leader's has `leader: "operator"`),
  `/goal /solo-agent <ticket> [text]`, or your `/orchestrator start …`, with `$` for `/` on Codex.
- **1**: something started and did not come up; stderr names what it left. A tab that opened prints the ack with
  `verified: false` and an `error`.
- **2**: refused before anything was made: a bad argument, no id, a repo that does not resolve, no session stamp or
  both, a leftover worktree or branch, runtimes the host cannot route here, or a main checkout that Codex does not
  trust (the operator's own grant: name the path).
- **4**: a live worker holds the id, named on stderr. **127**: a managed Codex launch found no `agent-seats`.
  **128+n**: interrupted.

## 6. After the launch

Print the ack's `surface`, `workspace`, `name` and `prompt`, and stop, except:

- **An Executor that another peer leads:** also print `sessionId`, `peerId` and `coordination`. For Claude to Claude,
  that leader sends the first `SendMessage` to `name`; until then the Executor uses `valkyrie send`.
- **Executor, `leader operator`:** it reports in its tab, and waits there for the operator's `stand down`.
- **An Executor that you lead:** do not stop. Act as an Orchestrator of one ticket: make [its step
  3](../skills/orchestrator/SKILL.md#protocol) first contact by [its
  route](../skills/orchestrator/SKILL.md#coordination-route), and handle the report by its steps 4 and 5. Then tell
  the operator the outcome.

There is no launch in which nobody receives an Executor's report: a launch with no leader is `/solo-agent --new-tab`.

`--new-tab` never resumes an Orchestrator: rerun `start` in its tab. One that ended with no stand-down leaves a
worktree that refuses a new launch (exit 2). Read its branch from `git worktree list --porcelain`, run
`git -C <main checkout> worktree unlock <path>` when it is `locked`, then
`git -C <main checkout> worktree remove <path>` and `git -C <main checkout> branch -d <branch>`, never `--force` or
`-D`.
