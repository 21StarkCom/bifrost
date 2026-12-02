# stark-factory, modern and shareable — spec

2026-12-02 · Aryeh Stark (drafted by Claude) · revision 2, after the operator's answers of 2026-12-02 ·
approved 2026-12-02: the approval question passed, and the root rules take the recommendation · epic: see
the merge PR

## Intent

stark-factory takes over the worker family of stark-ops: the operator and each Evinced engineer run tickets
with it, and later any Claude Code or Codex user. It has two goals:

1. **It feels like 2027.** The leader wakes on worker events, not on a timer or a read of a screen. Tickets
   speak one model across trackers. Questions go to a pane while the run goes on. Code, not prose, does the
   plumbing, and evals guard the skills.
2. **It is shareable and easy to take apart.** One plugin install, one options dialog, one doctor, and two
   strong CLIs, each behind a versioned JSON contract: a ticket CLI and a worker-host CLI. Either one can be
   swapped without a change to a skill.

It keeps what the operator chose: terminal tabs (cmux, tmux), and parity between Claude and Codex workers.
Gru, Minion, Agnes, Super-Gru and `stark-run-list` retire from stark-ops when the factory has parity.

## Why

Counted on 2026-12-02, on `main` at `a6b34098`.

- **The factory is a renamed copy.** STARK-20823 changed only the names and the tracker. Executor and Solo
  agent match Minion and Agnes line for line, after the rename.
- **Prose does the plumbing.** The skills and their docs hold 3,297 lines (30,003 words). About 1,190 lines
  place tabs, read worker screens, route messages and tear tabs down. They call about 12 `muxctl` verbs
  and name cmux, tmux and Codex 146 times. The Jira-only part of the spine is about 165 lines.
- **A teammate's setup is long.** Two plugins, stark-ops beside them, five `GetEvinced/tap` formulas (plus
  `urd`, which `muxctl` needs), cmux or tmux, `gh`, and `ticketctl` and `slackctl` configs with two Slack
  tokens. `valkyrie`, `muxctl` and `ghx` need macOS 27 on arm64. Codex gets the skills only through
  idavoll's links.
- **It leans on the operator's machine.** It cites idavoll's root rules 4 times and `tools/rules_audit.ts`
  once, and names `STARK-n` about 60 times, which `ticketctl` cannot read. Its merge gate is a stark-ops hook.
- **The leader guesses.** It reads worker screens (`muxctl read-screen`, `tmux capture-pane`) and wakes on
  `sleep 600`. It cannot tell a worker that waits on a prompt from one that thinks, except by reading text.
- **One tracker only.** `ticketctl` reads Jira only, so the operator's STARK (ClickUp) work cannot move.

## Goals and their measures

| Goal | Measure | Today |
|---|---|---|
| Event-driven leader | No `sleep` timer and no screen read in any skill | 2 timers, 5 screen reads |
| Lean | Factory text at most 1,600 lines; Executor's load with its docs at most 10k tokens | 3,297 lines; about 24k |
| Two contracts | The skills name two CLIs for plumbing: `ticketctl` and the host | `ticketctl`, `valkyrie`, `muxctl`, cmux, tmux |
| One install | `/plugin install stark-factory@bifrost` installs the pane and the Interview mod | 2 installs + stark-ops |
| Few tools | Required: `git`, `gh`, `ticketctl`, the host CLI, cmux or tmux | 9, plus `urd` |
| Own policy | No skill cites a file outside the plugin for a rule | 5 cites |
| Any tracker | A STARK and an EI ticket run the same skill text | EI only |
| Proof | A clean macOS user account runs the doctor green and a Solo agent to a merged PR, on Claude and on Codex | never tried |

## Design

### 1. Two contracts carry the plumbing

The factory talks to the outside through two CLIs. Each prints JSON, states its contract version
(`contract` in `--json` output), and keeps a contract test in its own repo. A skill names a verb of a
contract, never a backend.

| Port | Contract | Default | Later |
|---|---|---|---|
| Tickets | ticket contract v1 | `ticketctl`: Jira and ClickUp | GitHub Issues, Linear |
| Worker host | host contract v1 | `valkyrie` on cmux and tmux, for Claude and Codex | Ghostty, `claude --bg` |
| Code host | `gh` | `gh`; `ghx` when the options name it | none |
| Review | the runtime's own | `/code-review` on Claude, `codex review` on Codex | none |
| Run mirror | `slackctl` | off | none |

### 2. `ticketctl` becomes provider-ready (`21StarkCom/ticketctl`)

- **The seam exists.** `internal/port` already holds a provider-neutral ticket contract (ADR 0001):
  `WorkItem`, `Comment`, `Query`, `EditFields` and the states `Open`, `in progress`, `on hold`, `at risk`,
  `review`, `done`, `cancelled` and `Closed`. `internal/adapter/jira` is its only adapter.
- **A ClickUp adapter.** Add `internal/adapter/clickup` on tyr's `clickup` package, pinned at a tag. No
  odin import, as ticketctl's CI already enforces.
- **The id picks the provider.** A `[providers]` table maps a prefix to a provider: `EI = "jira"`,
  `STARK = "clickup"`. A teammate's config names only its own.
- **Capabilities.** `ticketctl providers --json` lists each provider with what it supports (custom
  fields, time zones, links), so a skill branches on a capability, never on a tracker name.
- **The repo rule changes.** ticketctl's CLAUDE.md says "Jira only" and refuses each non-`[jira]` config
  table. The slice rewrites both rules for the provider map, and keeps the `alfred-v0.100.1` goldens.
- **The skills shrink.** The spine's Jira statuses, comment shape and read-back sections (about 165 lines)
  become a few lines of normalized calls.
- A provider's due-date, custom-field and assignee rules stay in `/stark-factory-ticket`'s per-provider
  references, which the skill loads by prefix.

### 3. The worker host becomes one CLI (idun now, its own repo later)

`valkyrie` grows the verbs that the factory now borrows from `muxctl`, and becomes the host contract:

| Verb | Does | Replaces |
|---|---|---|
| `launch` | a worker in its worktree and tab, Claude or Codex | today's launch |
| `list --json` | each worker: role, ticket, tab, runtime, state | `muxctl panes`, `ps` |
| `watch --json` | one line for each change of a worker's state: `started`, `working`, `prompt`, `idle`, `exited` | screen reads, `sleep 600` |
| `send` / `status` | a message to a peer, and its delivery state | `muxctl msg` |
| `read` | the last lines of a worker's screen, for a human-level look | `read-screen`, `capture-pane` |
| `stop` | the whole stand-down: close the tab, remove the worktree and branch, end the session | 370-line contract, `poison-pill` |
| `notify` | a notice to the operator | `muxctl notify` |

- **Code reads the screens.** `watch` finds a permission prompt, an idle worker and an exit from the screen
  and the process, in tested code. The leader gets an event; it reads a screen only to answer a `prompt`.
- **Both runtimes wake on events.** Claude runs `watch` under Monitor. Codex runs `watch --until-change`
  as one blocking command.
- **Messages keep today's route:** SendMessage between two Claude sessions, the host's `send` for every
  other pair.
- **Codex without idavoll.** At a Codex launch, the host links the installed plugin's skills into Codex, so
  a teammate's Codex worker runs the same skill text.
- **One install.** The host builds for macOS and Linux, and its install pulls no `urd`. `muxctl` needs
  `urd` only for `ticket --repo`, so the `muxctl` formula drops its hard `depends_on`.
- **The name.** In slice 9 it moves to its own repo, `21StarkCom/agentctl`, as `agentctl`. `valkyrie`
  stays a link to it, as `hermod` did for `muxctl`.

### 4. One plugin folder, one install

- The skill plugin moves to `plugins/stark-factory/`, with its own `.claude-plugin/plugin.json`, `skills/`,
  `docs/` and its run-list tool. Paths resolve through `${CLAUDE_PLUGIN_ROOT}`.
- `plugin.json` declares `dependencies` on `stark-factory-progress` and `interview`, and `userConfig` for
  the default worker count, the code-host CLI and the Slack List switch.
- **Why a folder:** it can leave bifrost by a move of one folder, and `dependencies` and `userConfig` live
  in `plugin.json`, which a `"source": "./"` entry cannot have.
- bifrost's contracts change in the same slice: `tools/repo_contracts.test.ts` accepts `./plugins/<name>`,
  and CLAUDE.md and AGENTS.md describe a self-contained plugin.

### 5. The factory carries its own charter

- `plugins/stark-factory/docs/charter.md`, about 60 lines, holds the rules the skills now borrow: what the
  request approves, the list that still needs a GO, how to ask, live proof, review by change type, and the
  `0.x` rule.
- The charter says which file wins: the user's and the repo's instruction files outrank it.
- An agent instruction file in a PR gets a reread; when stark-constitution is installed, also its triage.
- No skill cites "the root rules" or a bifrost tool path again.

### 6. Asks and notices

- On Claude, a question to the operator goes through the Interview pane's `ask` tool, so the run keeps
  going. On Codex, it is a `Needs you` line, as today.
- A run that blocks sends one notice through the host's `notify`, on both runtimes.

### 7. Setup: one dialog and one doctor

1. `/plugin marketplace add 21StarkCom/bifrost`, then `/plugin install stark-factory@bifrost`.
2. The options dialog asks for the worker count, the code-host CLI and the Slack List switch.
3. `brew install gh` plus the two CLIs from the tap, then `ticketctl config init`.
4. `/stark-factory:doctor` (`$stark-factory-doctor` on Codex) prints one line for each check, and the fix
   for each red one.

- **The checks:** the Claude Code version (2.1.287 or later, for the mods), `gh auth status`, each provider
  in `ticketctl providers --json` and its login (`user me`), the provider of the current repo, the host's
  contract version, cmux or tmux, and Codex's skill link when Codex is installed.
- A SessionStart hook runs the cheap checks and prints one line only when one fails.

### 8. Lean text and evals

- The skills name a step and the contract verb that does it. The detail lives in the CLIs, in tested code.
- Delete the backend branches, the muninn leftovers, the `STARK-n` examples and the Jira-only prose.
- `claude plugin eval` cases guard each skill: a launch, a `prompt` event, a question round trip, a blocked
  exit, a merge hold and a stop.

### 9. What can go wrong

| Risk | Check | Fallback |
|---|---|---|
| `watch` misreads a prompt as work | host tests on recorded screens of Claude and Codex | the leader's `read` on a long `working` |
| A ClickUp workflow has no path to a state | the provider test walks each normalized state | `ticketctl` names the missing move; the worker reports `blocked` |
| A Codex link points at an old plugin version | the host relinks at each launch | the doctor shows the version |
| Two contracts drift from the skills | each CLI's `--json` carries `contract`; the doctor checks it | the doctor names the needed version |

## Migration from stark-ops

1. Slices 1 to 7 give the factory parity, on STARK and EI tickets.
2. The operator runs the next epics on the factory. When one STARK epic and one EI epic reach done there,
   slice 8 retires the Gru family.
3. stark-ops keeps its eight other skills and its three hooks: `stark-handover`, `stark-release`,
   `stark-session`, `stark-gha-cost`, `stark-bury`, `stark-memory`, `stark-rich-text` and `stark-office`.

## Slices (one PR each, unless an epic is named)

1. **Charter and leftovers** (bifrost): the charter, the root-rule cites, the `STARK-n` leftovers.
2. **Plugin folder and doctor** (bifrost): `plugins/stark-factory/`, `dependencies`, `userConfig`, the
   doctor and its hook, the contract test, CLAUDE.md and AGENTS.md.
3. **Provider-ready `ticketctl`** (`21StarkCom/ticketctl`, its own epic): the ClickUp adapter on tyr, the
   prefix map, `providers --json`, the rewritten repo rules.
4. **Spine on the ticket contract** (bifrost): normalized calls; per-provider ticket references.
5. **Host contract v1** (idun, its own epic): the seven verbs, `watch` events, the Codex skill link, no
   `urd`, a Linux build.
6. **Factory on the host contract** (bifrost): launch, observe, route and stand-down by the host's verbs.
7. **Lean pass, asks and evals** (bifrost): the cuts of section 8, sections 6 and 8, README.
8. **Retire the Gru family** (bifrost, idun): Gru, Minion, Agnes, Super-Gru, `stark-run-list`,
   `stark-progress`, and their valkyrie verbs.
9. **`agentctl`** (`21StarkCom/agentctl`, idun): the move out of idun, the name, the `valkyrie` link.

## Decisions

Taken from the operator's answers of 2026-12-02:

1. **Audience:** Evinced engineers now, any Claude Code or Codex user later. So no skill names an Evinced
   project, org or tap except as a config example.
2. **Runtimes:** Claude and Codex, at parity.
3. **Worker host:** terminal tabs. `valkyrie` becomes `agentctl`, in its own repo.
4. **Trackers:** `ticketctl` gets ClickUp, and a provider map for more.

My recommendations:

5. **Roles:** keep Supervisor, Orchestrator, Executor and Solo agent. Each keeps one context small.
6. **Slack List:** optional, off by default.
7. **Code host:** `gh` required, `ghx` optional.

## Not built: add when it hurts

- **A `claude --bg` host backend.** Add it as a second backend of the host contract when tabs hurt.
- **Cloud workers.** No documented way starts an ad-hoc cloud session from a session.
- **GitHub Issues and Linear providers.** Add each when the first outside user needs it.
- **Typed state tools.** The state writes stay `jq` lines: macOS ships `/usr/bin/jq`, and Codex has no mods.
- **Windows.**
- **Shared boards** for two operators on one repo.
