# Launch a worker in a new tab

Read this when `/executor`, `/solo-agent` or `/orchestrator` runs with `--new-tab` (`$executor`,
`$solo-agent`, `$orchestrator` on Codex). You are the launcher, not the worker: no bind, no
spine, no report, no stand down, and no tab title. The worker you launch titles
its own tab. Launch once, read the result, and stop, except when you lead the
Executor you launch ([step 6](#6-after-the-launch)).

Never fall back to doing the worker's job in this session: the operator asked
for a new tab.

`muxctl` is mux-control's command; on a host whose install predates
mux-control 0.53.0, run its line as `hermod`, its old name.

## 1. Name the id

- **Executor and a Solo agent:** the `<ticket>` given, else the `ticket` field of
  `ticketctl repo info --json`. With neither, stop and say so. Put the id on the
  launch line either way: `valkyrie executor` takes it as its first word, and any
  other first word starts a persona dev worker, not a ticket Executor.
- **Orchestrator:** valkyrie makes the launch id itself: the epic, or `ORCHESTRATOR-<n>`, `<n>`
  the trailing digits of the **first** ticket of `--tickets` (`ORCHESTRATOR-1234`).
  Never the id of a ticket Orchestrator will work: that id names Orchestrator's own worktree, so
  Orchestrator's step 2 reads its own peer row as the Executor that owns the ticket and
  never launches it.

## 2. Pick the repo

- With `--repo <name>`, pass it through.
- **Executor and a Solo agent** without `--repo`: read the ticket first
  (`ticketctl task show <ticket>`). A ticket of another repo launches with
  `--repo <that repo>`. Trap: valkyrie exits 0 on a launch into the wrong repo,
  and the worker works the ticket in the wrong codebase. A ticket that names no
  repo is this repo's.
- Otherwise pass `--cwd <main checkout>`: the first `worktree` line of
  `git worktree list --porcelain`, not `git rev-parse --show-toplevel`, which
  names your own worktree. Run it as its own command and paste the path in
  literally. Trap: on Claude, a worktree session's guard refuses a launch line
  that carries a variable or a `$(...)`.
- `--repo` and `--cwd` are mutually exclusive.

## 3. Check that the id is free

No `worktree` line of that list (with `--repo`, of
`git -C <path> worktree list --porcelain`, `<path>` from
`urd repos get <name> --json`) may end in `/<id>`. If one does, stop and say so.
Trap: the id defaults to your bound ticket, whose worktree is often the one you
stand in. A Claude Executor or Solo agent launch onto a held id exits 4 while a live
session stands in it, this one included, and otherwise re-enters the worktree,
said only on stderr behind a normal ack. A Codex launch onto it is refused, and
so is an Orchestrator launch on either runtime (exit 2).

## 4. Launch once

Use valkyrie 0.1.1 or later (`valkyrie --version`). With no valkyrie, or an
older one, stop and say so.

```
valkyrie executor <ticket> [--leader <peer>|operator] (--repo <name> | --cwd <main checkout>) [--agent <agent>] --json
valkyrie solo-agent <ticket> (--repo <name> | --cwd <main checkout>) [--agent <agent>] --json [-- <text>]
valkyrie orchestrator (<epic> | --tickets <ticket>,…) [--executor-agent <agent>] [--max-workers N] (--repo <name> | --cwd <main checkout>) [--agent <agent>] --json
```

A flag you omit falls to idun's config, which valkyrie reads
(`agents.launchers.<worker>`; built in: claude, and 3 workers for Orchestrator).
valkyrie writes `--max-workers N` into the Orchestrator's kickoff only when N
is not 3. With none there, the Orchestrator takes the plugin's `max_workers`
[option](options.md), so a `--max-workers 3` gives that option's number.

- **Executor:** `--leader operator` passes through as written. When valkyrie
  refuses it, say so and stop; never relaunch with yourself as the leader.
  Without `--leader`, valkyrie names you as the leader from your session stamp
  (`claude:$CLAUDE_CODE_SESSION_ID` or `codex:$CODEX_THREAD_ID`), and exits 2
  when it finds neither stamp or both. Then pass the `id` of the
  `muxctl msg peers` row whose `sessionId` is yours as `--leader`.
- **A Solo agent:** pass the run text after `--`, with every valkyrie flag before it.
  Pass only words the operator wrote, on one line, as one single-quoted word
  with each `'` inside it written `'\''` (`-- 'don'\''t cut a release'`).
- **Orchestrator:** your `--agent` argument is the Executors' agent, so it goes on the
  line as `--executor-agent`. The line's `--agent` is Orchestrator's own runtime: yours.
  valkyrie writes Orchestrator's first message itself. `--new-tab` stays off the line.
- **A Solo agent and Orchestrator:** leave the tab focused; the operator asked to see it.

## 5. Read the exit code, then the ack

A nonzero exit is the answer: report what valkyrie printed, and do not work
around it.

- **0** with `verified: true`: launched. The ack's `prompt` must read as you
  meant. On Codex the skill's `/` is `$`; `/goal` stays as it is:
  - `/executor <ticket>`, naming your leader. For a peer leader, `coordination`
    names the route (`SendMessage` or `hermod-msg`). An operator leader's ack
    carries `leader: "operator"` and no `coordination`.
  - `/goal /solo-agent <ticket> [text]` (`/goal $solo-agent <ticket> [text]` on Codex).
  - the `/orchestrator start …` line you meant.
- **1**: something started and did not come up, and valkyrie's stderr names
  what it left standing. Trap: when the tab opened, stdout under `--json` still
  carries a normal ack whose only signs are `verified: false` and an `error`
  field. When muxctl could not place the tab, or a Codex worktree could not be
  cut, stdout carries no ack.
- **2**: refused before anything was made. Causes: a bad argument (for a Solo agent,
  run text with a control character, a goal over 4,000 characters, or a
  valkyrie flag after `--`), no id and no bound ticket, a repo name that no
  checkout or more than one under valkyrie's `repos.roots` (default `~/Code`)
  has as its origin, a `--cwd` outside any checkout, no session stamp or both
  without `--leader`, an existing worktree or leftover branch for the id (a
  Codex launch; an Orchestrator launch on either runtime), or a main checkout that Codex
  does not trust (`Codex does not trust <path>…`). Trust is the operator's own
  grant: name the path and stop.
- **4**: a live agent or tab holds the id, and valkyrie's stderr lists each
  holder. Do not launch again.
- **128+n**: interrupted.

## 6. After the launch

- **A Solo agent and Orchestrator:** print the ack's `surface`, `workspace`, `name` and
  `prompt`, and stop.
- **Executor, another peer leads:** print the ack's `surface`, `workspace`,
  `name`, `sessionId`, `peerId`, `coordination` and `prompt`, and stop. Give
  the native address to that leader. For Claude to Claude, that leader sends
  the first `SendMessage` to `name`; until then the Executor reports through
  muxctl.
- **Executor, `leader operator`:** print the ack's `surface`, `workspace`, `name`
  and `prompt`, and stop. The Executor prints each report in its own tab, and
  after its `done` waits there for the operator's `stand down`.
- **Executor, you lead it:** do not stop. You are Orchestrator for one ticket. Make
  [Orchestrator's step 3](../skills/orchestrator/SKILL.md#protocol) first contact by
  [Orchestrator's Coordination route](../skills/orchestrator/SKILL.md#coordination-route), then
  handle its report by Orchestrator's steps 4 and 5: one relaunch of a real death at
  most, and the confirm (PR merged, the verification comment on it, the ticket
  closed). Then tell the operator the outcome. Orchestrator's Authority binds you: never
  edit the Executor's worktree and never reap its tab.

There is no launch in which nobody receives an Executor's report. A launch with no
leader is `/solo-agent --new-tab`.

`--new-tab` starts an Orchestrator; it does not resume one. To resume, rerun `start` in
the tab of the Orchestrator that runs. A second `--new-tab` on the same input meets the
first Orchestrator's worktree, and on Codex its branch, and valkyrie refuses it (exit
2). An Orchestrator whose stand-down completed took its worktree and its branch with
it. When an Orchestrator has ended without one, or its stand-down came back `partial`,
remove its worktree with
`git -C <main checkout> worktree remove <path>` and its branch with
`git -C <main checkout> branch -d <branch>`, never with `--force` or `-D`,
then launch. The branch is `<launch id>` on Codex and `worktree-<launch id>`
on Claude: read it from the worktree's `branch` line in
`git worktree list --porcelain` before you remove the worktree. A `partial`
can stop before the reaper unlocks the worktree. When its entry in that list
has a `locked` line, run `git -C <main checkout> worktree unlock <path>`
before the remove.
