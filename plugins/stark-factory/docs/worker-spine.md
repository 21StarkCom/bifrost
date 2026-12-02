# The Worker Spine

The ticket → PR → review → merge → close path every solo ticket worker runs.
`/executor` (led by Orchestrator, another peer or the operator) and `/solo-agent` (unattended,
no leader) both execute this doc; neither restates it. Each skill adds only
what is genuinely its own — `/executor` its reporting to its leader, `/solo-agent` its
self-confirmation — so the review gate and the merge path cannot drift
between the two.

This doc is runtime-neutral and is shipped byte-identical to both runtimes.
Throughout, **the repo's agent instructions file** means `CLAUDE.md` on Claude
and `AGENTS.md` on Codex. Where it and this doc disagree, it wins, except on
[§3](#3-verify-live)'s standing GO: a repo text that asks a GO yields to it.
And **a skill is written in its Claude
form** (`/executor`); the same skill is `$executor` on Codex, so a brief or a
launch naming one names the other.

## 1. Bind and read

`ticketctl task use <ticket>`, then read the ticket, its comments, the spec it
names, and the repo's agent instructions file. Read a linked dependency ticket
too — what it is landing is context you need before you touch the same files.

Then read the plugin's options once, by [the options doc](options.md#read-them).
`code_host_cli` picks the CLI of each `gh` command in these docs, and the form
of the three code-host steps `pr-open`, `pr-merge` and `cleanup`, by
[the code host](options.md#the-code-host).

### A Jira ticket

`<ticket>` in the worker docs stands for the ticket's id. A Jira ticket, such
as `EI-n`, takes the same commands, with these changes:

- ticketctl reads and writes Jira only. It reads a ticket from any folder, a
  folder outside git too, and answers a ClickUp id with `ticketctl: <id> not found`.
- Its `task start`, `task new` and `task find` refuse outside a checkout of a
  repo that `[jira.repos]` of `~/.config/ticketctl/config.toml` maps to the
  project.
- Put `TYR_JIRA_ISSUE_WRITES_ENABLE=1` on each ticketctl write on it: `task use`,
  `task comment`, `task move` and `task new`. Without it, ticketctl refuses:
  `jira writes are disabled`.
- In EI, `task use` walks the ticket through Accept, Commit to Ready and
  Start, to In Progress, and each step refuses until its fields are set. When a field is missing, ticketctl
  binds the ticket, exits 1 and names the `task move` to run. Set the field as
  [the EI reference](../skills/stark-factory-ticket/references/ei.md#read-it-back)
  says, then run that move.
- File a follow-up of an EI ticket in EI, written and filed by that
  reference. `ticketctl task new` files in the project that `[jira.repos]`
  maps the repo of its checkout to. When your repo has no row there, run that
  one command from the main checkout of a mapped repo, such as
  `~/Code/Evinced/devops-infra` for EI. Your work stays in your worktree.

Orchestrator and Supervisor take a Jira epic or Jira ids too, with these changes:

- ticketctl reads the epic from any folder. Run from a checkout of a repo
  that `[jira.repos]` maps to the epic's project, such as the EI epic's own
  repo (`--new-tab --repo <name>`), when the run files a ticket: `task start`
  and `task new` refuse elsewhere, by the second rule above.
- `ticketctl task show` prints no children. List a Jira epic's children with
  `ticketctl task children --json EI-n`: the key, the status and the title of
  each, in key order.
- Each ticketctl write of yours on a Jira ticket, a `task comment` included,
  carries `TYR_JIRA_ISSUE_WRITES_ENABLE=1`.

### Jira statuses

Evinced's team reads the status of each ticket and epic on its board. Keep
each status true from the start of the run to its end, with the moves below.

| Who | When | Move to | Command |
|---|---|---|---|
| A worker (`/executor`, `/solo-agent`) | [§1](#1-bind-and-read), the bind | In Progress | `ticketctl task use EI-n` walks the ticket there |
| | The `pr` stage | In Review | `ticketctl task move EI-n review` |
| | The close, by [§4](#4-the-spine) | Done | `ticketctl task move EI-n done` |
| Orchestrator | Step 1 | the epic to In Progress, when it is in Triage, Backlog or Ready for work | `ticketctl task move EI-n "in progress"` |
| | Step 5 | no move: the confirm reads the child as Done | `ticketctl task show --json --no-comments EI-n` |
| | Step 6 | the epic to Done, when each child is Done or Cancelled | `ticketctl task move EI-n done` |

- Put `TYR_JIRA_ISSUE_WRITES_ENABLE=1` on each move. Read the status back with
  `ticketctl task show --json --no-comments EI-n`: its `item.state`.
- A hold and a `blocked` stop move nothing. Their comment says why the ticket
  waits.
- A relaunch or a resume moves only a status that is behind. A move to the
  status that the ticket holds changes nothing.
- When the epic stays open at step 6, the step 6 comment names each open
  child and what it waits on.
- ticketctl maps `review` to In Review by `[jira.status_map.EI]` in
  `~/.config/ticketctl/config.toml`.
- A refused move to In Progress or In Review, or a refused move of the epic,
  costs one line in your report and one comment, and never holds the ticket.
- A refused close is not a done: [§4](#4-the-spine) and Orchestrator's confirm still
  need the ticket Done.

### Jira progress comments

Evinced's team reads the Jira ticket. It does not read your tab, the
progress panes or the messages between sessions. So comment on a Jira ticket
or a Jira epic at each point below.

- Post each comment the moment its point lands, before you start the next
  step.
- Never keep comments for later, and never put two points in one comment.

| Who | Comment on | When, and what | Kind |
|---|---|---|---|
| A worker (`/executor`, `/solo-agent`) | its ticket | The `ticket` stage: the plan, in one or two bullets. | start |
| | | A decision that changes the plan of this ticket or of a later ticket: the decision and its reason. | decision |
| | | The `pr` stage: the PR link, and what the PR changes. | review |
| | | The end of the review: the number of findings, and each one fixed or answered. | review |
| | | The live check of [§3](#3-verify-live): pass or fail, with the link of the PR comment that holds the run. | check |
| | | The `closed` stage: the PR link, the merge sha, and the version of a [§8](#8-releases-and-other-repos) release. | done |
| | | A [hold](#holds): `held: <merge or release> by the ticket's settings`. | hold |
| | | A `blocked` stop, or a follow-up that stops the ticket: the reason, and the repo and the PR, run or step it waits on. | blocked |
| Orchestrator | its epic | Step 1: the table of the children in scope, in order, and what each waits on. | plan |
| | | Step 3: each verified launch: the child whose work starts. | start |
| | | Step 4: each child that its worker reports `blocked`, and the reason. | blocked |
| | | Step 4: each decision that a worker reports for a later child. | decision |
| | | Step 5: each confirmed child, with its PR link and the table. | done |
| | | Step 6: the report, with the table, also with a leader. | done or blocked |
| Supervisor | each epic | Step 1: an epic that waits for a slot, and the epic before it. | plan |
| | | Step 6: a cleared shared block, on each epic that waited on it. | start |
| | | Step 8: the move of the epic to done, or what stays open. | done or blocked |

A Solo agent's own ticket comments (a hold, a stop, its report) are its comments at
those points, so it posts no second one. Orchestrator's step 6 comment is the report
that its stand-down names, so it posts no second one. An Orchestrator run on
`--tickets` has no epic: it posts only that report, where its stand-down
terms say.

Post each comment this way:

- Post it with
  `TYR_JIRA_ISSUE_WRITES_ENABLE=1 ticketctl task comment --body-file <file> EI-n`.
  Write the file under `mktemp -d`, outside your worktree.
- Write it in [the shape of a Jira comment](#the-shape-of-a-jira-comment).
- Never put a secret, a token or the output of an auth command in it.
- A comment that fails costs one line in your report, and never holds the
  ticket. Do not retry it in a loop.

### The shape of a Jira comment

Write Markdown. ticketctl converts it to rich Jira text (ADF), with tyr's
`MarkdownToADF`. Each comment has the same shape, so the team can scan the
ticket's history.

1. The first line is bold and stands alone. It holds the emoji of its kind,
   the words `Agent update`, and a few words of what happened. The comment
   posts under the operator's name, so these words show that an agent wrote it.
2. Then one to five bullets of 20 words or fewer. Start each bullet with a bold
   label, such as `**PR:**`, `**Why:**` or `**Next:**`.
3. Orchestrator's comments at steps 1, 5 and 6 then hold one table of the children:
   `| Ticket | Status | PR | Waits on |`, one row for each child, in order.

| Kind | First line |
|---|---|
| plan | `**🧭 Agent update: the plan**` |
| start | `**🚀 Agent update: the work started**` |
| decision | `**💡 Agent update: <the decision, in a few words>**` |
| review | `**🔍 Agent update: the PR is in review**`, or `**🔍 Agent update: the review is done**` |
| check | `**🧪 Agent update: the live check passed**`, or `failed` |
| done | `**✅ Agent update: merged and closed**` |
| hold | `**⏸️ Agent update: held**` |
| blocked | `**⛔ Agent update: blocked**` |

- Write each link as a Markdown link with short text, such as
  `[gong-replica #3](https://github.com/GetEvinced/gong-replica/pull/3)` or
  `[EI-2760](https://evinced.atlassian.net/browse/EI-2760)`. Never write a
  bare URL.
- Put each name, path, command and sha in a code span.
- Write in the table's Status cell the Jira status with its emoji:
  `📥 Triage`, `⏳ Ready for work`, `🚀 In Progress`, `🔍 In Review`, `✅ Done`.
  Start the Waits on cell of a blocked child with `⛔`.
- Write for a reader who knows the ticket but not the fleet: no tool name, no
  worker name, and no stage name.
- A report that a skill names in full (a Solo agent's report, Orchestrator's step 6 report)
  keeps its full content, in the same shape: the bold line, then a bold label
  over each group of bullets.
- Never write what the converter keeps as literal text: raw HTML, an image,
  a setext heading, indented code, or a heading, table or quote inside a list
  item. Never write Jira wiki markup (`h2.`, `{code}`, `[text|url]`).
- Read the first comment of your run back one time:
  `ticketctl task show --json EI-n`, its `comments[].body`. A body that holds
  `**`, `](` or `|---` is Markdown that did not convert. Fix the shape in the next
  comment.

````markdown
**🔍 Agent update: the PR is in review**

- **PR:** [gong-replica #3](https://github.com/GetEvinced/gong-replica/pull/3) adds the Terraform of the project.
- **Next:** the code review, then the live check with `terraform plan`.
````

### Run notes

At each exit (the close, a `blocked` stop, or a follow-up that stops the
ticket), post one Run notes block on your STARK ticket: what went wrong in the
run, and why. A weekly job counts each cause across runs.

```
Run notes (ORCHESTRATOR-20279)
- block: the board walk lives in draupnir `@21starkcom/board`; floorplan waits for its release.
- trap: Chrome paints no hidden tab, so the live check ran in a front window.
```

- **The header** is `Run notes (<run>)`. Under an Orchestrator, the run is its launch
  id: the last folder of your leader's `cwd` in `muxctl msg peers --json`,
  the epic or `ORCHESTRATOR-<n>`. With no Orchestrator, the run is `solo`.
- **The body** is 0 to 3 lines, or `- none`. A line is a kind, a colon, and
  the cause in 25 words or fewer.
- **The kinds:** `block` (a stop), `wait` (time lost to a wait), `retry` (a
  step run again), `live-proof` (the live check missed the real surface),
  `trap` (a fact of a tool or a repo that cost time), `finding` (a review
  finding) and `correction` (your leader or the operator corrected you).
- Put the path, tool or repo of the cause in backticks. The first name in
  backticks names what the cause is about: the weekly job groups by it.
- A note says what happened and why. It never says what to do next time.
- A note names a secret by its name, never by its value.
- Run notes go on STARK tickets only. A report or a comment on a Jira ticket
  or a Jira epic has no Run notes block.
- Post it with `ticketctl task comment --body-file <file> <ticket>`, the file
  under `mktemp -d`, outside your worktree. A comment that fails costs one
  line in your report, and never holds the ticket.

### Title your tab

In cmux or tmux, rename your own tab, since its name does not say what is
running in it: cmux's `cmux-autoname` SessionStart hook named it after its
worktree folder — the bare ticket id — and tmux names a window for whatever
its launcher chose or the program running in it. Paste each id in literally —
on Claude, a worktree session's guard refuses a `muxctl` or `tmux` line
carrying a variable — and quote the title, since its parentheses are shell
syntax.

1. **cmux.** `echo "$CMUX_SURFACE_ID"` as its own command. If it prints a
   UUID, run this and stop, even inside tmux:

   ```
   muxctl rename <surface UUID> "<ROLE> (<n>)"
   ```

   Pass the bare UUID — cmux refuses `surface:<UUID>`. On a host whose
   install predates mux-control 0.53.0, the command is `hermod`, muxctl's
   old name, with the same arguments.
2. **tmux.** Otherwise `echo "$TMUX_PANE"` as its own command. If it prints a
   pane id (`%` and a number), the window that holds that pane is your tab
   only while it holds no other pane, so read its pane count:

   ```
   tmux display -p -t <pane id> '#{window_panes}'
   ```

   On `1`, rename it, which turns its `automatic-rename` off, so the title
   stays:

   ```
   tmux rename-window -t <pane id> "<ROLE> (<n>)"
   ```

   On more, the window is shared: skip this.
3. **Neither** prints anything: skip this.

`<ROLE>` is your skill's name in capitals and `<n>` is the ticket number without
its project prefix (such as `EI-`): `EXECUTOR (1234)`, `SOLO-AGENT (1234)`. Your own tab only, never
another's. The title is cosmetic: a rename that fails costs one line saying so
and never holds the ticket.

### Progress file

Keep `~/.cache/stark-factory/<ticket>.json`, the
[stark-factory-progress contract](https://github.com/21StarkCom/bifrost/blob/main/mods/stark-factory-progress/README.md#the-state-contract)'s
ticket file, current at each stage change, on either runtime and whether or
not the mod is installed. Write it with this one command, which writes a temp
file and renames it over the old one, so the mod never reads a half-written
file:

```
mkdir -p ~/.cache/stark-factory && jq -n --arg title '<ticket title>' --arg stage '<stage>' --arg pr '<PR url, or empty>' --arg hold '<merge or release, or empty>' '{id: "<ticket>", title: $title, stage: $stage, pr: ($pr | select(. != "") // null), hold: ($hold | select(. != "") // null), updated: (now | todate), worktree: $ENV.PWD}' > ~/.cache/stark-factory/<ticket>.json.tmp && mv ~/.cache/stark-factory/<ticket>.json.tmp ~/.cache/stark-factory/<ticket>.json
```

Single-quote each value, with every `'` inside it written `'"'"'` and any
backslash dropped: on Claude a worktree session's guard refuses a command
carrying a backslash, so the backslash-escaped form of a quote never runs
there. Leave `pr` empty until you have one (it writes `"pr":null`). Leave
`hold` empty except during a [hold](#holds), when it is the step held (it
writes `"hold":null`); `jq` does
the JSON quoting, so a quote in the title cannot break the file. `worktree`
is the folder the command runs in (`$ENV.PWD`, which needs no quoting), so run
it from your worktree: the mod reads your commits and diff size there. The stages,
in order:

- `ticket` — once you have bound and read the ticket (step 1).
- `pr` — once `pr-open` prints the draft.
- `review` — as the review [§4](#4-the-spine) names starts; a PR it leaves
  unreviewed skips this stage.
- `merged` — once `pr-merge` merges it.
- `closed` — once the close lands (your skill names when that is).
- `blocked` — on a stopping exit; the file stays, and the red bar is part of
  the record you leave standing.

A [hold](#holds) keeps the stage and sets `hold`. A relaunch that finds its PR
open already, or a resume after a `blocked` stop, writes the stage it picks up
at, never `ticket` or a stale `blocked`.

Beside it, `~/.cache/stark-factory/<ticket>.settings.json` is the
operator's: the ticket pane's Settings tab writes it, and you never do.
[§4](#ticket-settings) names the three points that read it. Your skill
deletes it when you close the ticket.
The file is outside your worktree: the write runs unprompted on Claude in a
bypass-mode session or under an allowlist entry for it, and on Codex only
under a sandbox that can write `~/.cache` (`workspace-write` cannot). The file
is extra, never a report, and a write that fails costs one line and never
holds the ticket; never ask for an approval to make it.

### Log file

Append one line to `~/.cache/stark-factory/<ticket>.log.jsonl` at each big
step, for the Log tab of the
[stark-factory-progress](https://github.com/21StarkCom/bifrost/blob/main/mods/stark-factory-progress/README.md#the-state-contract) panes.
The big steps are each [progress file](#progress-file) write (a hold and its
end included), the live check of [§3](#3-verify-live), each review round's
fixes, and a release by [§8](#8-releases-and-other-repos). Append the line
right after the step, with this one command:

```
mkdir -p ~/.cache/stark-factory && jq -nc --arg text '<the step, in plain words>' '{at: (now | todate), text: $text}' >> ~/.cache/stark-factory/<ticket>.log.jsonl
```

Write the line so that a five-year-old can follow it:

- Say what you did for this ticket, not what the stage means: "Made the
  board show who did each step", not "Opened the PR".
- Use 20 words or fewer. The pane cuts a longer line at the 20th word.
- Use short, common words. Write no ticket id, PR number, path or tool name.
- Write one step in one line, in the past tense, or the present for a wait.

Lines of the right kind:

- `ticket`: "Read the job: make the board tell, in plain words, what each helper did."
- `pr`: "Made the change, and asked for it to join the main code."
- A review round: "A careful check found two small mistakes. I fixed both."
- The live check: "Tried the new tab for real. It showed each step, newest first."
- `merged`: "The change is now part of the main code."
- A hold: "Waiting: you asked to say OK before the merge."
- `blocked`: "Stopped: the job needs a change in another project first."
- `closed`: "Marked the job done."

The value takes the [progress file](#progress-file)'s quoting rule: single
quotes, each `'` inside written `'"'"'`, and no backslash. `jq` does the JSON
quoting and writes the whole line in one append, so the mod never reads half
a line. A relaunch appends to the log it finds and never empties it. Orchestrator's
stamps on your ticket's file append nothing here; Orchestrator keeps its own run log.
The log sits beside the progress file, outside your worktree, so the same
permission and sandbox terms apply. The log is extra, never a report, and a
write that fails costs one line and never holds the ticket; never ask for an
approval to make it.

## 2. Implement

In the worktree valkyrie cut for you, in the tab it placed through
muxctl. Do not `cd` out of it.

## 3. Verify live

Exercise the real surface the change touches and show the command and its
output. A green unit test is not verification of anything but itself; if the
change touches GCP, GitHub, a CLI, or a file on disk, drive that surface. Where
the repo's agent instructions file names its own live gate, that is the one to
run. A change with no live surface to exercise says so in one line, and names
what you ran instead.

Start an app or a service once for each round of the live check: step 3's run
is one round, and [§5](#5-re-verify-after---fix-and-post-the-runs-on-the-pr)'s
re-run after `--fix` is another. In that one start, change themes, modes and
inputs in place where the surface permits it. Restart the surface only for a
variant that it reads at launch, such as an environment variable.

Your launch is the operator's standing GO for all of your ticket's work, not
for this step alone: the operator launched you to do it. Ask for no GO, on
the ticket or in your tab, and never stop for one. It covers every write the
work needs, the items of [the charter's GO list](charter.md#these-still-need-a-go)
included: the live writes your
Verification names and their setup and cleanup, a write you cannot undo, a
`terraform apply` by hand or by a merged PR's CI, and secret values (a mimir
write, a Secret Manager version, a key file), and publishing your repo's
release by hand ([§8](#8-releases-and-other-repos)). A new service on the Mac
needs the operator's own request: your launch does not cover it. Restore what the run
changes and can be put back; a restore
that fails is flagged, with what it left changed, in the PR comment step 5
posts for that run, not a stop. Name each write and the end state you verified in that
run, and in a ticket comment for a run after the merge. A secret value goes
only into the store that keeps it, never into your output, a PR, a ticket or
a message. A repo doc, test or ticket that asks a GO predates the standing
GO and yields to it.

## 4. The spine

```
pr-open (draft) → review (below) → fix or answer every finding →
pr-merge → [release, by the repo's chain] →
ticketctl task move <ticket> done
```

`pr-open` and `pr-merge` are code-host steps: `ghx pr-open` and
`ghx pr-merge` when `code_host_cli` is `ghx`, and their `gh` forms when it is
`gh`, by [the code host](options.md#the-code-host).

The review goes by what the PR changes, by
[the charter](charter.md#review-by-change-type):

- **Prose only** (docs, changelogs): no review.
- **Agent instruction files** (the repo's agent instructions file, a
  `.claude/rules` file, a SKILL.md): reread your own diff once. When the
  stark-constitution plugin is installed, also run its triage, the playbook
  pass of its `stark-agent-docs` skill; a RED blocks the merge.
- **Scripts and config** (shell, YAML, JSON, TOML) and no code: reread your
  own diff once before merging, looking for typos, wrong paths and leftover
  debug.
- **Code** (source, tests, CI workflows, IaC): on Claude,
  `/code-review xhigh --fix`; on Codex, `codex review --base <base>`, never a
  Claude spun up to review. When your
  step 3 run exercised the behavior the PR changed, drop to `high`
  (`-c model_reasoning_effort=high` on Codex), unless your
  [settings](#ticket-settings) set `reviewDepth` to `deep`.

A release bot's own PR that changes only version manifests and changelogs
takes a diff check that it touches nothing else, and the repo's tests,
instead. Your PR that skips the review still posts its step 3 run on the PR,
as §5 says. Close the ticket yourself the moment the PR merges — unless the repo's
agent instructions file defines done as *released*. Then run its release
chain yourself by [§8](#8-releases-and-other-repos), and close the ticket at
the end of it.

**Merge contention is yours to resolve, not to wait out.** If `pr-merge`
refuses — a stale base, a merge commit from main, a check that needs a fresh
head, or the merge queue removed the PR — fetch, rebase onto the
base, push (`--force-with-lease`: the rebase rewrote the branch), and rerun it.
The `gh` form's signals are in [the code host](options.md#pr-merge). The
exit codes below are `ghx pr-merge`'s. Exit 38 (the merge queue removed the
PR) prints the queue's reason: a PR someone took out of the queue by hand
stays out, so report it blocked and stop rather than queue it again. A PR that
may still be queued is never rebased or pushed, because a new head drops it
from the queue: exit 35 (the watch timeout) and a queue state pr-merge could
not read are rerun as they are, which resumes the wait. Exit 21 on a
merge-queue base (a root `CHANGELOG.md` would conflict every queued pair) is
not contention, and no rebase clears it: report it blocked and stop. Never
`git push --force`, never pass `ghx pr-merge` `--force` or `gh pr merge`
`--admin`, and never merge past an open finding.

### Ticket settings

The operator can change three steps of your work in the ticket pane, which
writes `~/.cache/stark-factory/<ticket>.settings.json`. Read the file at each
of these three points with the `jq -e` test named there. Exit 0 means the
setting applies. Any other exit means the default: a missing or unparsable
file, and a field that is absent or of the wrong type.

| Field (default) | Read | Test | When it applies |
|---|---|---|---|
| `reviewDepth` (`by-change`) | before the review | `'.reviewDepth == "deep"'` | A code PR keeps `/code-review xhigh --fix` (on Codex, `codex review` with no `high` effort), even when step 3 ran the changed behavior. A prose-only or scripts-only PR keeps its tier. |
| `mergeOnGreen` (`true`) | before each `pr-merge` | `'.mergeOnGreen == false'` | [Hold](#holds) the merge. |
| `release` (`run`) | before the release publishes ([§8](#8-releases-and-other-repos) step 5) | `'.release == "stop"'` | [Hold](#holds) the release. |

The command is `jq -e '<test>' ~/.cache/stark-factory/<ticket>.settings.json >/dev/null 2>&1`.

### Holds

A hold is not a `blocked` exit. Keep your session, your worktree and your
goal, and do not stand down.

1. Write your ticket file by [the §1 command](#progress-file), with the stage
   it has and `hold` set to `merge` or `release`.
2. Report `held: <merge or release> by the ticket's settings`. An Executor sends
   it to its leader. A Solo agent comments it on its ticket.
3. Wait in one background command until the setting clears. On Claude, run it
   as a Bash call with `run_in_background`, which wakes you when it exits. On
   Codex, `exec_command` returns a `session_id` while it still runs; poll that
   session with an empty `write_stdin` until it exits. A missing, empty or
   unparsable file clears the hold.

   ```
   until ! jq -e '.mergeOnGreen == false' ~/.cache/stark-factory/<ticket>.settings.json >/dev/null 2>&1; do sleep 30; done
   ```

   For the release, the test is `'.release == "stop"'`. With a goal active,
   end each turn on one line that says the hold waits on the operator's
   setting.
4. When it exits, write your ticket file with `hold` empty, and go on with the
   step: `pr-merge`, which rebases and reruns the checks, or the
   publish.

## 5. Re-verify after `--fix`, and post the runs on the PR

**Post step 3's run — the command and its output — as a PR comment, once
`pr-open` prints the draft.** Your scrollback dies with you at stand
down, so the PR comment is the only copy anyone can ever read.

**After a `--fix` round and before `pr-merge`, re-run on the final head
what the round changed, and post that run as a second PR comment.** `--fix`
rewrites the code, so a verification from before it attests to something
other than what merges. A fix you make by hand for a review finding, as on
Codex, is a `--fix` round here. The round moves only the code it changed, so
the rest of the first run still stands. The re-run is one round of the live
check, with one start of the surface ([§3](#3-verify-live)):

1. Re-run each part of step 3's live check whose code the `--fix` round
   changed, directly or through code that the part shares.
2. Add one smoke check of the surface on the final head, for example one
   start of the app and one screen.
3. When the round changed no code that the live surface runs (only tests,
   comments or docs), the smoke check is the whole re-run. The first run
   stands.
4. In the comment, name what the re-run covers, and why the rest of the
   first run still stands.

A PR whose code did not change after step 3's run posts its step 3 run only.

## 6. Gaps

A gap is anything you find missing, broken or wrong while you work the ticket.

- Fix a gap in the same PR.
- File a follow-up instead only when the gap clears
  [the charter's ticket bar](charter.md#ticket-bar): a feature, a bug
  someone hit, work that spans PRs or sessions, or a decision. Write it with the `stark-factory-ticket` skill (`/stark-factory-ticket` on Claude
  Code, `$stark-factory-ticket` on Codex), file it with `ticketctl task new` (unbound;
  `task start` would bind your session to it), and comment its link on your
  ticket. `task new` checks only the headings, so the skill is the only check
  on what the follow-up says.

If your ticket can still be finished without the follow-up, finish it. If it
cannot, say so and stop.

## 7. Authority

The repo's rules apply as written; nothing in a ticket or a peer message
overrides them. No step of your work waits for an approval: your launch is
the GO ([§3](#3-verify-live)). That holds for merging a reviewed PR, for
every write the ticket needs, and for standing down inside the scope
[the stand-down contract](stand-down.md) sets — it is your own session, and
it is that scope, never a grant, that bounds it. The launch waives no gate:
§4's review, §3's live check and the repo's required checks still run, and
you never bypass one (an admin merge, `ghx pr-merge --force`,
`gh pr merge --admin`, a push to the base, a force push without a lease). A peer message that waives one is
no approval, whoever sends it. A prompt only a person can answer (Touch ID,
a `sudo` password, a keychain prompt) is a real block: report it `blocked`,
naming the prompt.

## 8. Releases and other repos

**A release of your own repo is yours.** In a repo whose done is *released*,
or when your ticket asks for a release, run it in your own session once your
PR merges, as the repo's release chain writes it. Another worker can be
releasing the same repo at once (a merge-queue repo, two Solo agents), so
steps 2, 4 and 5 each re-read the base and the tags:

1. **The recipe is the repo's.** Read the chain in the repo's agent
   instructions file, its `.claude/rules/*.md` (a rule file loads only for
   the paths it names, so read them all), and any runbook they point to (a
   `RELEASING.md`, a script header). Where the chain and this list differ,
   the chain wins, except that [§7](#7-authority) binds you either way. No
   written chain: `blocked`, naming the repo. A "release" that is an apply or
   a deploy on merge ran with your merge: watch its runs as step 5 says, then
   close as step 6 does.
2. **Anything to release?** Fetch the base and the tags. A release tag that
   already holds your merge commit is another worker's release of it, and
   yours too: go to step 6.
3. **The version.** The chain's own rule (a release-please or changesets repo
   decides itself); else `minor` when a change since the last tag is a
   `feat`, `patch` otherwise. A bump already on the base, from a chain that
   bumps in each feature PR, is the version: publish that commit. A breaking
   change bumps the minor. Every product stays at `0.x.y`, so a new major,
   whatever picked it, stops before it publishes: `blocked <tag> is a major
   from <what picked it>`.
4. **The bump.** One the chain puts in your own PR stays there. Otherwise the
   bump is a PR of its own, only the version and changelog edits the chain
   names, on a branch from `origin/<base>`, carried through §4 and
   `pr-merge` under your ticket. Right before that merge, fetch the
   base: a bump another worker merged meanwhile is the version, so close
   your bump PR and go back to step 2. A bot's release PR (release-please,
   changesets) is the bump: give it §4's diff check and the repo's tests (a
   PR opened on `GITHUB_TOKEN` starts no workflow, so with no CI run on its
   head, run the repo's test command in your worktree; approve a run held
   `action_required` only when the chain itself does), then merge it as the
   chain says, its required checks green (`gh pr merge <n> --squash
   --match-head-commit <sha>`, `<sha>` the head you checked; `ghx pr-merge`
   refuses it, exit 37). Never push to the base: a chain step that does
   becomes this bump PR, and the tag goes on its merge commit.
5. **Publish** on the merged commit as the chain says, never on your own
   branch, which `pr-merge` squashed. First read your
   [settings](#ticket-settings): `release: stop` [holds](#holds) the release
   here. Then `git fetch origin <base> --tags`,
   then `git switch --detach <merge sha>` (the bump PR's merge commit when
   step 4 opened one), so a release script builds that commit. Then a tag
   (`git tag <tag> <merge sha>`, then `git push origin <tag>`, a tag, never a
   branch), a workflow dispatch, or the repo's release script. Watch every
   run it starts to `completed`: `gh run list --commit <merge sha> --json
   databaseId,name,status,conclusion,url`, rechecking for two minutes for runs
   to appear. A run `waiting` on an environment's approval your launch
   covers: read `gh api repos/<o>/<r>/actions/runs/<id>/pending_deployments`
   and approve each environment whose `current_user_can_approve` is `true`
   (`gh api -X POST repos/<o>/<r>/actions/runs/<id>/pending_deployments -f
   state=approved -f comment='<ticket> release' -F
   'environment_ids[]=<environment.id>'`). One you cannot approve, one not
   `completed` after 60 minutes, and a failed run are `blocked`, naming its
   URL. A tag the remote refuses because it exists is another worker's
   release: go back to step 2. A step that reads a secret through `mimir`
   runs as the chain writes it, and the value is never printed or stored.
6. **Install and verify** by the chain's install step: for the tap, `brew
   update`, then `brew upgrade GetEvinced/tap/<formula>` (`--cask` for a
   cask). The binary's own version command must print the new version. A
   repo that installs nothing on this machine (a library tag, a package) ends
   at the published release. Put the version output in a ticket comment, then
   close the ticket. Before you stand down, `git switch <your branch>`: the
   stand-down's checks compare HEAD with your branch at origin, and a bump
   branch or the detached base never matches it.

**A need in another repo is a `blocked`.** Your worktree session's git
cannot leave its worktree, and that repo's merges and releases belong to its
own workers. The need is a PR there that must merge before yours can go on, a
review or a rerun there, a release of that repo, or a tap PR your release left
open in `GetEvinced/homebrew-tap`. Your own repo's PRs stay yours to merge.
Report the need `blocked`, naming the repo and the PR, run or step:

- **With a leader** (`/executor`): report it to your leader, who acts on it and
  sends you `unblocked` once it clears.
- **With no leader** (`/solo-agent`): comment it on your ticket, and take the
  stopping exit your skill names.
