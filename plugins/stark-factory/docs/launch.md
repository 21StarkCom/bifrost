# Launch a worker in a new tab

Read this when `/executor`, `/solo-agent` or `/orchestrator` runs with `--new-tab` (`$executor`,
`$solo-agent`, `$orchestrator` on Codex). You are the launcher, not the worker: no bind, no
spine, no report and no stand down. Launch once, read the result, and stop,
except when you lead the Executor you launch ([step 6](#6-after-the-launch)).

Never fall back to doing the worker's job in this session: the operator asked
for a new tab.

## 1. Name the id

- **Executor and a Solo agent:** the `<ticket>` given, else the `ticket` field of
  `ticketctl repo info --json`. With neither, stop and say so. Put the id on the
  launch line either way, as the first word after the command.
- **Orchestrator:** valkyrie makes the launch id itself: the epic, or `ORCHESTRATOR-<n>`, `<n>`
  the trailing digits of the **first** ticket of `--tickets` (`ORCHESTRATOR-1234`).
  Never the id of a ticket Orchestrator will work: that id names Orchestrator's own worktree, so
  Orchestrator's step 2 reads its own worktree as the Executor that owns the ticket and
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

1. Run `valkyrie list --json`. No row may hold the id in its `worktree`'s
   last folder with a `state` other than `exited`.
2. No `worktree` line of `git worktree list --porcelain` may end in `/<id>`.
   A worktree that was left, or that a session valkyrie did not launch stands
   in, is not in the list of step 1, and a Claude launch re-enters it behind
   a normal ack. Run it in your own checkout when the launch goes into the
   repo you stand in: any checkout lists each worktree of its repo, and on
   Claude a worktree session's guard refuses a `git -C` into the main
   checkout. For another repo, run the launch line of step 4 with
   `--dry-run` added, which starts nothing, and then
   `git -C <the plan's cwd> worktree list --porcelain`, the path pasted in
   literally.

If either check finds one, stop and say so. Trap: the id defaults to your
bound ticket, whose worktree is often the one you stand in. valkyrie refuses
only a launch name that a live worker holds (exit 4).

## 4. Launch once

Use a valkyrie whose `valkyrie --version --json` prints `"contract": 1`. With
no valkyrie, or another contract, stop and say so.

```
valkyrie launch executor <ticket> [--leader <peer>|operator] (--repo <name> | --cwd <main checkout>) [--agent <agent>]
valkyrie launch solo-agent <ticket> (--repo <name> | --cwd <main checkout>) [--agent <agent>] [-- <text>]
valkyrie launch orchestrator (<epic> | --tickets <ticket>,…) [--executor-agent <agent>] [--max-workers N] (--repo <name> | --cwd <main checkout>) [--agent <agent>]
```

`launch` adds `--tab` and `--json`. A flag you omit falls to idun's config,
which valkyrie reads (`agents.launchers.<worker>`; built in: claude, and 3
workers for Orchestrator). valkyrie writes `--max-workers N` into the
Orchestrator's kickoff only when N is not 3. With none there, the Orchestrator
takes the plugin's `max_workers` [option](options.md), so a `--max-workers 3`
gives that option's number.

- **Executor:** `--leader operator` passes through as written. When valkyrie
  refuses it, say so and stop; never relaunch with yourself as the leader.
  Without `--leader`, valkyrie names you as the leader from your session stamp
  (`claude:$CLAUDE_CODE_SESSION_ID` or `codex:$CODEX_THREAD_ID`), and exits 2
  when it finds neither stamp or both. Then pass `--leader claude:<your session
  id>` (`codex:<your thread id>` on Codex), the id pasted in as text.
- **A Solo agent:** pass the run text after `--`, with every valkyrie flag before it.
  Pass only words the operator wrote, on one line, as one single-quoted word
  with each `'` inside it written `'\''` (`-- 'don'\''t cut a release'`).
- **Orchestrator:** your `--agent` argument is the Executors' agent, so it goes on the
  line as `--executor-agent`. The line's `--agent` is Orchestrator's own runtime: yours.
  valkyrie writes Orchestrator's first message itself. `--new-tab` stays off the line.
- **A Solo agent and Orchestrator:** leave the tab focused; the operator asked to see it.

## 5. Read the exit code, then the ack

A nonzero exit is the answer: report what valkyrie printed, and do not work
around it. Read stdout as JSON only when it is not empty.

- **0** with `verified: true`: launched. The ack's `prompt` must read as you
  meant. On Codex the skill's `/` is `$`; `/goal` stays as it is:
  - `/executor <ticket>`, naming your leader. For a peer leader, `coordination`
    names the route (`SendMessage` or `hermod-msg`). An operator leader's ack
    carries `leader: "operator"` and no `coordination`.
  - `/goal /solo-agent <ticket> [text]` (`/goal $solo-agent <ticket> [text]` on Codex).
  - the `/orchestrator start …` line you meant.
- **1**: something started and did not come up, and valkyrie's stderr names
  what it left standing. When the tab opened, the ack prints with
  `verified: false` and an `error`. When nothing was placed, stdout is empty.
- **2**: refused before anything was made: a bad argument, no id and no bound
  ticket, a repo that does not resolve, a `--cwd` outside any checkout, no
  session stamp or both without `--leader`, a leftover worktree or branch for
  the id, a pair of runtimes the host cannot route on this terminal, or a main
  checkout that Codex does not trust. Trust is the operator's own grant: name
  the path and stop.
- **4**: a live worker holds the id, and valkyrie's stderr names it. Do not
  launch again.
- **127**: a managed Codex launch found no `agent-seats`.
- **128+n**: interrupted.

## 6. After the launch

- **A Solo agent and Orchestrator:** print the ack's `surface`, `workspace`, `name` and
  `prompt`, and stop.
- **Executor, another peer leads:** print the ack's `surface`, `workspace`,
  `name`, `sessionId`, `peerId`, `coordination` and `prompt`, and stop. Give
  the native address to that leader. For Claude to Claude, that leader sends
  the first `SendMessage` to `name`; until then the Executor reports by
  `valkyrie send`.
- **Executor, `leader operator`:** print the ack's `surface`, `workspace`, `name`
  and `prompt`, and stop. The Executor prints each report in its own tab, and
  after its `done` waits there for the operator's `stand down`.
- **Executor, you lead it:** do not stop. You are Orchestrator for one ticket. Make
  [Orchestrator's step 3](../skills/orchestrator/SKILL.md#protocol) first contact by
  [Orchestrator's Coordination route](../skills/orchestrator/SKILL.md#coordination-route), then
  handle its report by Orchestrator's steps 4 and 5: one relaunch of a real death at
  most, and the confirm (PR merged, the verification comment on it, the ticket
  closed). Then tell the operator the outcome. Orchestrator's Authority binds you: never
  edit the Executor's worktree, and stop its tab only as Orchestrator's deaths reference says.

There is no launch in which nobody receives an Executor's report. A launch with no
leader is `/solo-agent --new-tab`.

`--new-tab` starts an Orchestrator; it does not resume one. To resume, rerun `start` in
the tab of the Orchestrator that runs. A second `--new-tab` on the same input meets the
first Orchestrator's worktree, and valkyrie refuses it (exit 2). An Orchestrator whose
stand-down armed took its worktree and its branch with it. When an Orchestrator ended
without one, remove its worktree with
`git -C <main checkout> worktree remove <path>` and its branch with
`git -C <main checkout> branch -d <branch>`, never with `--force` or `-D`,
then launch. Read the branch from the worktree's `branch` line in
`git worktree list --porcelain` before you remove the worktree. When its entry
in that list has a `locked` line, run
`git -C <main checkout> worktree unlock <path>` before the remove.
