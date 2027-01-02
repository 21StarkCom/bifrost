# stark-factory-progress

A Claude Code mod that shows a live view of each Orchestrator, Executor and Solo agent run.
Orchestrator's tab gets the Orchestrator pane beside the chat: a calm board of the run, a log
of the big steps in plain words, the stats of Orchestrator and of the whole run, and
the run's settings, which Orchestrator reads before each launch. An Executor's or a Solo agent's
tab gets the ticket pane beside the chat: its one ticket, its log, its stats,
and the ticket's settings, which the worker reads before its review, its
merge and its release; one progress row above the prompt stands in while that
pane is not placed. Each says where a ticket
is, whether its worker is doing anything, and whether that work gets anywhere:
a worker that is busy for hours with no commit and no stage change reads
`stalled`, not "20% done". Supervisor's tab gets the Supervisor pane: the
epics of its run in groups by state, the steps of Supervisor and of each Orchestrator,
the counts of the whole run, the PR activity of every epic, and the settings
Supervisor reads. No pane ever
forecasts the time left. All three draw in
the terminal and in the Claude desktop app's Code tab; in a terminal that
shows pictures, each pane draws its graphs as [pictures](#pictures), and in
the desktop app, VS Code and mobile each pane's Overview and its Stats and
GitHub tabs draw their graphs
as [SVG pictures](#pictures-off-the-terminal). The mod polls
the state files below once a second, and git once every 30 seconds; it asks
ticketctl for an epic's title until it has one, and GitHub once a minute while
the Orchestrator pane or the Supervisor pane shows its GitHub tab.

Install it on its own; the seven skill plugins do not need it:

```
/plugin install stark-factory-progress@bifrost
```

## What it looks like

The text below shows no style. In the pane, each question of a card is bold
and underlined, and each status word is a badge: bold, with a space on each
side, in the pane's dark (off the terminal, the theme's inverse text) on
its own color. A status word is the run's
(`● this run`, `● live`, `ended`), a ticket's state (`IN REVIEW`), a PR's
state (`MERGED`), an epic's (`waiting`, `3 of 3 done`) and an Orchestrator's (`live`).

Orchestrator's tab, the Orchestrator pane's Overview, 64 columns wide, with its graphs as text:

```
Overview   Log   Stats   GitHub   Settings

╭──────────────────────────────────────────────────────────────╮
│ What are we working on?                          ● this run  │
│ Export the reading list                                      │
│ STARK-1200 · 4 tickets in bragi · started 11:02, 1h51m ago   │
│                                                              │
│ What is happening now?                                       │
│ 1 of 4 tickets is done. 2 are in progress. 1 is not started. │
│ 1 ticket is worth a look.                                    │
│ Last step, 12:51: Orchestrator: Checked the export command is really  │
│ done, then sent a helper to the next job.                    │
╰──────────────────────────────────────────────────────────────╯

not started  1 ████████
ticket       0
PR           1 ████████ · 1 worth a look
review       1 ████████
merge        0
done         1 ████████

╭──────────────────────────────────────────────────────────────╮
│ 🙋 Worth a look                                              │
│                                                              │
│ [STARK-1203] Cache the export index                          │
│ no stage change or commit for 1h38m                          │
╰──────────────────────────────────────────────────────────────╯

🚇 Where each ticket is
  ticket PR     review merge  done

── In progress · 2 ─────────────────────────────────────────────

 STARK-1202  Document the export flags
  ●━━━━━━●━━━━━━◉┄┄┄┄┄┄○┄┄┄┄┄┄○   IN REVIEW  · 36m
[STARK-1203] Cache the export index
  ●━━━━━━◉┄┄┄┄┄┄○┄┄┄┄┄┄○┄┄┄┄┄┄○  🐢  SLOW  · 1h38m

── To do · 1 ───────────────────────────────────────────────────

[STARK-1204] Sign the export bundle
  ○┄┄┄┄┄┄○┄┄┄┄┄┄○┄┄┄┄┄┄○┄┄┄┄┄┄○   NOT STARTED

── Done · 1 ────────────────────────────────────────────────────

[STARK-1201] Add the export command
  ●━━━━━━●━━━━━━●━━━━━━●━━━━━━●   DONE
Select a name to see more, or a highlighted id to go to its tab.

Read from ~/.cache/stark-factory at 12:53.
```

An Executor's or a Solo agent's tab, the ticket pane's Overview, 64 columns wide, with
its merge held:

```
Overview   Log   Stats   Settings

╭──────────────────────────────────────────────────────────────╮
│ What are we working on?                                      │
│ Document the export flags                                    │
│ STARK-1202 in bragi · started 12:21, 32m ago                 │
│ Part of STARK-1200 · Export the reading list                 │
│                                                              │
│ What is happening now?                                       │
│ The PR is in review. Your settings hold the merge. It has    │
│ been at this step for 12m.                                   │
│ It is worth a look.                                          │
│ Set Merge when checks pass to On in Settings, and the worker │
│ merges.                                                      │
│ Next step: wait for your merge OK.                           │
│ Last step, 12:41: Waiting: you asked to say OK before the    │
│ merge.                                                       │
╰──────────────────────────────────────────────────────────────╯

🚇 Where it is
  ticket PR     review merge  done
  ●━━━━━━●━━━━━━◉┄┄┄┄┄┄○┄┄┄┄┄┄○  ✋  HELD  · merge · 12m

🔧 Activity
Last tool call 12m ago.
0 tool calls in the last 15 minutes.
1 of the last 10 calls failed.
+234 −20 in its worktree.
3 commits since its base.

Last hour  ····▃▅▆▆▂◆··  now
◆ milestone  ▃ tool calls per 5 min  · no calls

Read from ~/.cache/stark-factory at 12:53.
```

The same tab, above the prompt, while the ticket pane is not placed:

```
STARK-1202 ●━●━◉┄○┄○ review    36m  ▃▃◆▄◆▁─▂◆▃▃▄  moving · +234 −20  Document the export flags
```

Orchestrator's tab, the Orchestrator pane's Stats:

```
Overview   Log   Stats   GitHub   Settings

📊 Stats for STARK-1200
Orchestrator's own counts, and the whole run's: Orchestrator's and each ticket's, added. The run started 11:02, 1h51m ago. Counted since 11:02.

                        Orchestrator  Whole run
Time
  session time        1h51m      5h12m
  working time          22m      3h40m
Tokens
  input               1,000        10k
  output              2,000        32k
  cache read           300k       2.3M
  cache write          4,000        94k
  model requests          1         41
Work
  lines added             —       +234
  lines removed           —        −20
  commits                 —          3
  PRs opened              —          2
  PRs merged              —          1
  review rounds           0          1
Tools
  tools used              1          2
  tool calls              2         44
  failed calls            0          2
Prompts and messages
  prompts from you        1          1
  from other sessions     0          2
  other prompts           0          1
  messages sent           0          3
  workers launched        2          2

Most used tools, whole run
  Bash               32 calls · 2 failed
  Edit               12 calls

Model and effort
  Orchestrator claude-opus-5-5 · high
  [STARK-1201] claude-opus-5-5 · xhigh
  claude-opus-5-5: 41 requests, 32k output tokens

One ticket has no stats: a Codex worker, a session without the mod, or no worker in this run.
  [STARK-1202]
```

Orchestrator's tab, the Orchestrator pane's Log:

```
Overview   Log   Stats   GitHub   Settings

📜 What got done
The big steps, newest first, each told in plain words by whoever did it.

12:51  Orchestrator
       Checked the export command is really done, then sent a helper to the next job.
12:48  Add the export command
       The change is now part of the main code.
12:30  Document the export flags
       A careful check found two unclear lines. I made them plain.
11:02  Orchestrator
       Started 4 jobs for the export, with 3 helpers at once.
```

Orchestrator's tab, the Orchestrator pane's GitHub tab, with `Done tickets last` On:

```
Overview   Log   Stats   GitHub   Settings

🐙 GitHub
2 PRs: 1 merged · 0 open · 1 draft · 0 closed
runs: 3 passed · 0 failing · 1 running · 0 queued
Read from GitHub at 12:53. The tab asks again each minute while it is open.

── Open · 1 ───────────────────────────────────────

[STARK-1202] Document the export flags
  PR #447  DRAFT  · opened 12:41 · open 12m · +275 −26
  Checks       ● ci #1280 running 2m  ✓ secret-scan #582 11s
  Commits      1 · last 12:40 5e09724 feat(STARK-1202): document the flags

── Merged · 1 ─────────────────────────────────────

[STARK-1201] Add the export command
  PR #446  MERGED  · opened 12:02 · merged 12:17 · open 15m · +681 −120
  Checks       ✓ ci #1278 1m43s  ✓ secret-scan #580 15s
  After merge  ✓ ci #1279 1m40s  ✓ secret-scan #581 14s
  Commits      3 · last 12:14 0966587 chore(changelog): stark-factory-progress 0.1…

Select a name to see each job and the newest commits.

No PR yet:
  [STARK-1203] [STARK-1204]
```

## The Orchestrator pane

The pane opens by itself in Orchestrator's tab, once, when the poll first finds Orchestrator's
run, and from 144 columns (110 once you opened it). `/orchestrator-board` opens it in
any session, at any width. While the pane is not placed, Orchestrator's tab keeps one
line above the prompt: `Orchestrator · <epic> · <n> of <m> done · /orchestrator-board opens the
board`. Orchestrator's tab draws no band rows.

**Which run.** Orchestrator's tab shows its own run. A session that ran `/orchestrator-board`
shows the run whose run file, ticket files, heartbeats or logs changed last; a
run file changes only at launch, so its own time says little. It then stays on
that run until you press `r` or the run ends, even when another run gets busier,
so a Settings press always writes to the run on screen (a press that finds the
board moved writes nothing and says so). The session's state keeps the
`/orchestrator-board` ask, so a reload of the mod keeps it too. A run is active when one
of its files changed in the last hour. The pane names the other active runs, and
`r` shows the next one by launch id, in Orchestrator's tab too, so each run is reached.
An `r` press in Orchestrator's tab is a look, not a `/orchestrator-board` ask: once Orchestrator deletes
its run file at the end, the tab shows no run and says `The run <epic> ended`
in bold amber, never the busiest other run; `/orchestrator-board` there shows one. A poll that lists
Orchestrator's run file but cannot read it leaves the pane and the band as they are. A
tab that never had a run of its own says `No Orchestrator run yet` when no run file is
left.

**Overview.** From the top:

- A card with two questions and a short answer to each: the lines of the
  desktop's card ([Pictures off the terminal](#pictures-off-the-terminal)),
  in its order and colors, in a round frame with a cell of padding a side and
  no empty row at its top or bottom; one empty row parts the two questions.
  Each line wraps whole in a pane of 64 columns. Each question is bold and
  underlined, in the text's own color.
  `What are we working on?`, with `● this run` on a green badge at its right
  in Orchestrator's tab (`● live` in another): the epic's title in bold, its id when no title is
  known; under it the id (only when a title stands above), the ticket count,
  the repos (each from a title's `<repo>: ` lead) and when the run started:
  `started 11:02, 1h51m ago`, or `started Sat 31 Oct 11:02, 26h05m ago` on
  an earlier day. `What is happening now?`: a sentence for each count in
  bold (`1 of 4 tickets is done. 2 are in progress. 1 is not started.`;
  done counts both endings, `DONE` and `SHIPPED` below, and `2 of them are shipped.`
  follows it while some are only done; when each done ticket is shipped, the count says
  `shipped` in place of `done`; a ticket
  terminated (A session that ended, below) is no ticket in progress, and has its own
  sentence, `1 is terminated.`), the tickets worth a look in
  amber when there is one, and the newest step of the run's logs after its
  time. The card says the run's name, start and counts, so no line under it
  says them again.
- The title loses its `EPIC:`, `[tag]` and `<repo>: ` leads, in either
  order. A `--tickets` run's epic is its first ticket, so its title is that
  ticket's name as its row has it. Any other epic's title is
  `ticketctl task show <epic> --json`'s `item.name`, run in the session's working
  folder, in the background, with a 30 s timeout; the mod keeps the answer
  until it loads again, and a failed ask shows no title and is tried again
  5 minutes later. The start is the oldest
  line of the run's log (Orchestrator writes one at launch), else when Orchestrator's stats
  began; with neither, the card names no start.
- A bar graph of the tickets at each step, one row a step in the spine's
  order: `not started`, `ticket`, `PR`, `review`, `merge`, `done`. A blocked
  ticket counts at the station it stopped at. All rows share one scale (the
  full bar is all the run's tickets), so a bar grows as its step fills and
  the graph never rescales. Each bar is drawn in eighths of a cell, and a step
  with a ticket always shows one. The count comes before the bar,
  right-aligned in a column as wide as the run's ticket count, and
  `· <k> worth a look` follows the bar in amber. The scale leaves room for the
  longest note the run can have, so a full bar keeps its note; in a pane too
  narrow for a 20-cell bar beside it, a note that does not fit is dropped
  whole, and the box below still names each ticket.
- A box, `🙋 Worth a look`, of the tickets worth a look, with the reason: the
  band calls it `blocked`, `idle` or `stalled`, or 5 of its last 10 calls
  failed, unless it reads `TERMINATED`. The card says how many, so the box's title does not. With none,
  `🌿 Nothing needs you right now.`
- `🚇 Where each ticket is`: a name, `[<ticket>] <title>` (the title without
  its `[tag]`, `<repo>: ` lead and `(slice n of m)` tail), then the track and
  its state: a word in UPPERCASE on a badge of its own color, then the words
  after it. Six states move along the spine, with no emoji: `NOT STARTED`,
  `STARTING · <time in stage>`, `PR OPEN · <time>`, `IN REVIEW · <time>`,
  `MERGED · <time>`, then one of two endings: `DONE · waits on the ship` (lime,
  the stage is `merged` with `ship: "deferred"`: the PR merged into its Orchestrator
  run's branch, and the ticket waits on its repo's ship) or `SHIPPED` (green, the
  stage is `closed`: the ship merged it into the base and released it). Five want a look, and only these have an
  emoji before the badge: `🚧 BLOCKED · <time>` (the stage is `blocked`), `✋ HELD ·
  <merge or release> · <time>`, `⏳ LONG RUNNING · <time>` (no call started or
  ended for 15 min while one call runs and the tab lives, the time that call
  has run), `💤 QUIET · <time>` (no call started or ended for 15 min, and none
  runs) and
  `🐢 SLOW · <time>` (no stage change or commit for 45 min; it joins the box
  of tickets worth a look at 90, where the band says `stalled`). A ticket
  with 5 of its last 10 calls failed keeps its step's state; the box says why.
  One more has no emoji and wants no look: `TERMINATED · <time>`, an open
  ticket whose worker's session ended (A session that ended, below).
  With `Done tickets last` On, the list draws four groups, each under a line
  with its name and count, with an empty row above and below the line:
  `In progress`, `Terminated`, `To do`, then `Done` (both endings), each in run order; an
  empty group draws no line, and a long to-do list never hides a terminated
  ticket. Off, the list keeps the run order with no line. Select a name to open its detail: the whole title, the slice, the PR, when the step began,
  when its worker's session ended, the diff size, the running or last tool call, the calls in the last 15
  minutes, the failures among the last 10 (each value bold in its own color:
  the PR periwinkle, the clock and a running tool blue, `+n` green, `−n` red,
  a tool call's age and the session's end amber, 0 calls red, a failure count red; a count of none,
  `+0`, `−0` or 0 failures, is dim, and so are 0 calls on a done ticket; a
  title worded like one of these lines keeps one color),
  and its last hour: the band's
  12 cells of 5 minutes, oldest first, with a legend of the marks it shows
  (`◆` milestone, `▃` tool calls per 5 min, amber `✕` most calls failed, `─`
  one long call, `·` no calls, and `blank: no heartbeat` when the worker
  writes none). The band draws a failed 5 minutes as a red bar; the pane
  draws `✕`, so a failure never rests on its color alone. An hour with no
  milestone, call or long call shows nothing, so a closed ticket's leftover
  heartbeat draws no row of dots.
  On a closed ticket, or one whose worker's session ended, a call the
  heartbeat still marks running is ignored, in the hour, the detail and the
  band: a worker stands down inside its last call, which never ends.

The Overview has no list of the tickets to start: the `NOT STARTED` rows
already name them.

Each ticket the pane names (its row, the box of tickets worth a look and
the Log tab) reads `[<ticket>] <title>`: the id in its own color,
then the title in the text's color, dimmed on a done or not started row (and
on the Log tab). In the terminal the id is lavender (`#c9b3f5`, 8.1:1 on the
pane), a color no state uses; elsewhere it takes the app's accent. The title is
the ticket file's, else the run file's `titles` entry; a ticket that neither
names shows its id alone. The title is always whole, never cut with `…`: a
title wider than the pane goes on in more rows, broken at spaces, and each
row after the first starts under the title's first letter. Off the terminal
a letter is not one cell wide, so there the app wraps the title itself.

**An open worker tab.** A row whose worker tab is open draws its id as
` <ticket> `, bold, on the id's lavender (the pane's `#262626` on `#c9b3f5`,
8.1:1; the app's accent elsewhere), as wide as `[<ticket>]`. Press the id to
run `muxctl focus <surface> --json`. The board sets `MUXCTL_TRANSPORT` through
`/usr/bin/env` for the worker's app (`podium` for Podium, `cli` for cmux).
This works even when the board runs in the other app. The board needs the
cmux CLI for cmux tabs. For a separate Podium profile, start the board with
that profile's `PODIUM_USER_DATA_PATH` and `PODIUM_CLI_BIN_DIR`.
If the command cannot start or `env` returns 127, only a cmux tab gets a
second try with `hermod focus` and `HERMOD_TRANSPORT=cli`.
A toast shows the error from the command that ran, or the first error if
neither command could start. The title beside it is a button of its
own that opens the row's detail (`details` when no file names a title). A tab
is open when the ticket's heartbeat is under 3 minutes old and names a
surface: a worker's tab writes it at least once a minute, with no call too.
Only the list's rows draw it; the box and the Log and Stats tabs keep
`[<ticket>]`.

**A session that ended.** A ticket whose file is not `closed` or `blocked`,
and whose heartbeat is 3 minutes old or more, reads `TERMINATED · <time since
its heartbeat>`: its worker's session ended (a stand-down on the operator's
word, a closed tab or a crash), so no one works on it. It wins over `HELD`,
`LONG RUNNING`, `QUIET`, `SLOW` and the step's own state, and stays at the
station it stopped at, in the graph too. Its badge is the gray of `NOT
STARTED`, with no emoji: Orchestrator relaunches a death or blocks it, so it
is not worth a look. A ticket at `merged` with `ship: "deferred"` is no open
ticket here: its Executor stood down by design, and it reads `DONE` until
Orchestrator closes it after its repo's ship. An older file at `merged` with no
`ship` field reads terminated once its session ends. Its detail says `Its worker's session ended at <HH:MM>.`
A relaunch writes a fresh heartbeat, and the row reads its live state again.
A blocked or closed ticket keeps its state. A worker with no heartbeat (a
Codex worker, or a session without the mod) never reads terminated. The
ticket pane draws in the worker's own tab, so it never reads its own ticket
terminated.

**Log.** `l` opens it. The big steps of the run, newest first: Orchestrator's own,
from the run's log, merged with each ticket's, from its worker's log. Each
step shows its local time `HH:MM`, then whose it is (`Orchestrator`, or the ticket's
`[<ticket>] <title>`) over its words. The writer words each step for a five-year-old, in 20
words or fewer ([the worker spine's log file](../../plugins/stark-factory/docs/worker-spine.md#log-file));
the pane keeps each to one line and cuts it at the 20th word, with `…`. On a
tie, the later line of the later file comes first. Unless every step shown
is today's, a day line (`Today`, `Yesterday`, `Thu 29 Oct`) heads each day, so
a closed ticket's old steps never read as today's. The tab shows the 50 newest steps and counts the ones it leaves
out. With no step yet, it says who writes them.

**Stats.** `t` opens it. A table of counts in two columns: `Orchestrator`, Orchestrator's own,
from the run's stats file, and `Whole run`, Orchestrator's added to each ticket's,
from the tickets' stats files. The counts begin when the mod loaded in each
session, and the tab says when the earliest began. The rows:

| Group | Rows | From |
|---|---|---|
| Time | session time, working time | each poll: the time since the last one counts as open, and as working while the main loop or a subagent is inside a turn (`turn.start` to `turn.complete`; a background subagent that runs after the main turn ended counts too, and overlapping turns count once); a gap over 5 s counts as 5 s, so a sleep of the computer adds almost nothing. The whole run adds each session's: three workers busy for one hour add three hours |
| Tokens | input, output, cache read, cache write, model requests | each model request of the main loop and its subagents (`turn.step`'s usage) |
| Work | lines added and removed, commits | each ticket's git signal while its worktree is there, else the last one its stats file kept |
| Work | PRs opened and merged | the ticket files: a `pr` URL is a PR opened, and one at `merged` or `closed` a PR merged |
| Work | review rounds | each `/code-review` typed (`command.run`), and each Skill call of `code-review` and each `codex review` run that did not fail; `skill.prompt` would see both forms, but a built-in plugin above the mod passes it on past the mod |
| Tools | tools used, tool calls, failed calls | each tool call (`tool.call`), subagents' included; a refused call is a failed one |
| Prompts and messages | prompts from you, from other sessions, other prompts | each prompt that entered, by its origin: typed, from a phone or a Slack ping is yours; a peer session's, a SendMessage delivery or a coordinator's is another session's; a notification, a schedule or a plugin's is other |
| Prompts and messages | messages sent, workers launched | each SendMessage call that carries a message, each `muxctl msg send` or `reply` (or `hermod`, its old name), each `valkyrie send` with no `--key` or `--type`, and each `valkyrie solo-agent`, `executor` or `orchestrator` run, bare or after `valkyrie launch`, with no `--dry-run`, that did not fail; a tool named only in quoted text or a here-document (a commit message, a PR body) is not a run |

Orchestrator writes no code, so its lines, commits and PRs read `—`. Under the table:
the five tools with the most calls in the whole run, each session's main-loop
model and effort (Orchestrator's, then each ticket's), the requests and output tokens
per model, and the started tickets with no stats file: a Codex worker, a
session without the mod, or a ticket Orchestrator found closed. With no stats file at
all, the tab says where the counts come from. A muxctl message reaches a
Claude session through its own inbox, so it counts as from another session.
The first prompt of an Orchestrator or a worker, which valkyrie passes on the command
line, arrives as typed, so `prompts from you` counts it too.

**GitHub.** `g` opens it. For each ticket whose file names a PR (`pr`, a
`https://github.com/<owner>/<repo>/pull/<n>` URL), in run order, with an empty
row between two PRs:

- `PR #<n>`, its state in UPPERCASE on a badge of its own color (`OPEN` periwinkle,
  `DRAFT` gray, `MERGED` lime, `CLOSED` red), when it opened and merged or
  closed, how long it was open, and its size: `+<lines added>` in green and
  `−<lines removed>` in red.
- `Checks`: each GitHub Actions workflow run on its head commit, with its
  mark, its name, then `#<run number>` and duration (`1m43s`, `running 2m`,
  or `queued`) in the hint's color. `After merge`: the runs on its merge
  commit, once it merged.
- `Commits`: how many, then the newest one's time, short id (in the id's
  color) and headline. Select a name to open each run's jobs with their
  durations, and the newest 10 commits, each with its checks' mark.

With `Done tickets last` On, the PRs draw in three groups, each under the
Overview's line with an empty row above and below it: `Open` (open and draft
PRs), `Merged`, then `Closed`, each in run order; an empty group draws no
line. Off, the PRs keep the run order with no line.

A mark is `✓` passed, `✕` failed (also timed out, a startup failure or an
action required), `●` running, `○` queued or waiting, and `–` cancelled,
skipped, neutral or stale: a different glyph each, so none rests on its color
alone. A commit's mark is its status rollup's. Above the PRs: the counts of
PRs by state, and of the head commits' runs that passed, fail, run or wait to start (a check
suite of another app, with no workflow run, never counts; nor do the runs
after a merge). Each count above 0 draws bold with its word in its own color
(merged lime, open periwinkle, draft gray, closed red; passed green, failing
red, running blue, queued gray), and each 0 in the hint's. Below them: the tickets GitHub has not answered for yet, and the
tickets with no PR.

The tab asks GitHub only while the Orchestrator pane is placed and shows it: one
`gh api graphql` call a repo for all of its PRs, with a 30 s timeout, in the
background, once a minute, and at once when the tab opens (10 s after the
last ask at the soonest). A closed pane, or another tab, asks nothing. Each
repo keeps its last good answer; a failure keeps it and adds one line,
`<owner>/<repo>: GitHub did not answer at <HH:MM>: <first line of the error>`.
An answer with an error (a PR number GitHub does not know) keeps the PRs it
holds and adds one line,
`<owner>/<repo>: GitHub answered at <HH:MM> with an error: <first line of the error>`.
The tab shows only the lines of this run's repos. `Read from GitHub at <HH:MM>` is the oldest answer the tab draws. The calls
read only, as the `gh` login of the machine.

**Settings.** Four rows for the run, each a value in a frame you select to change. A
press on one writes all four to the run's settings file at once; Orchestrator reads it
before each launch and each scope change ([the Orchestrator skill](../../plugins/stark-factory/skills/orchestrator/references/progress-pane.md)):

| Row | Field | What Orchestrator does |
|---|---|---|
| Decide for me | `decideForMe` | On, the default: splits a ticket across repos, and adds a blocking ticket, by itself. Off: holds the ticket `blocked` and asks in its report. |
| Workers at once | `maxWorkers` | Keeps up to this many Executors alive, 1 to 8. A launch above 8 shows its own value; `−` steps it down to 8, and `+` does not change it. |
| Pick up follow-ups | `followUps` | On, the default: a ticket an Executor files joins the run. Off: it waits on the board, named in the report. |
| Worker type | `executorAgent` | The runtime of each new Executor, `claude`, `codex` or `agy`. A relaunch keeps its runtime. |

Under `This pane`, one more row that the pane alone reads, in every run:
`Done tickets last`, Off by default. On, `🚇 Where each ticket is` lists the
tickets in four groups, each under its own line: in progress, terminated, to
do, then done, each in run order; the GitHub tab lists open and draft PRs, then merged, then
closed, the same way. The plugin's own
store (`$.store`, key `doneLast`) keeps it across sessions; it loads in the
background at session start, and presses apply one at a time behind it. It is
never in the run's settings file, and Orchestrator never reads it. A store that cannot
be read leaves it Off; a write that fails keeps the press on screen and says
`The choice was not saved.` A second row there, `Pictures`, is in
[Pictures](#pictures).

**Colors.** In the terminal, every text color is 4.5:1 or more on the pane's
`#262626` (secondary text 8.1:1); the track's lines and rings, which carry no
words, are 3.5:1. They suit a dark theme. Each state's word has its own; its badge is the pane's dark on that color, at the same contrast:

| State | Terminal | Contrast | Elsewhere |
|---|---|---|---|
| `NOT STARTED`, `TERMINATED` | `#a7adc2` gray | 6.8:1 | `inactive` |
| `STARTING` | `#8ecae6` blue | 8.5:1 | `ide` |
| `PR OPEN` | `#a5b4fc` periwinkle | 7.6:1 | `planMode` |
| `IN REVIEW` | `#f4a6cd` pink | 8.1:1 | `bashBorder` |
| `MERGED`, `DONE` | `#c5e384` lime | 10.6:1 | `merged` |
| `SHIPPED` | `#95d5b2` green | 9.0:1 | `success` |
| `BLOCKED` | `#ff8f87` red | 6.9:1 | `error` |
| `HELD`, `LONG RUNNING`, `QUIET`, `SLOW` | `#e9c46a` amber | 9.1:1 | `warning` |

The id's color is none of them, so an id never reads as a state: lavender in
the terminal, and elsewhere `suggestion`, which no state uses (nor
`permission`, which is close to it in the app's own themes). On every other
surface, the desktop app's Code tab included, each color is a theme key, so
it follows the app's light or dark theme: on the desktop's light theme, each
word measured 5.7:1 or more on the pane's white (the five state keys added in
0.13.0, `ide`, `planMode`, `bashBorder`, `merged` and `error`, are not measured
there yet, and in the light theme `planMode` draws the same green as
`success`, so `PR OPEN` reads in `DONE`'s color in text). A moving bar and track take the app's accent, which
is blue in the active window and gray, as all of the app's accent, in an
inactive one. The desktop draws text in a face of mixed widths, so the bar
graph, the station words, the tracks and the last hour draw in its fixed-width
face, and a Log tab's times in digits of one width; the terminal ignores both.

## The ticket pane

The pane opens by itself in an Executor's or a Solo agent's own tab, at any width.

- **At the launch.** The prompt that starts the worker opens it, before the
  ticket's file exists: `/executor` or `/solo-agent`, with a plugin prefix
  (`/stark-factory:executor`) or not, or either one as the first word of a `/goal`
  (valkyrie starts a Solo agent with `/goal /solo-agent <ticket>`). Until the file comes,
  the pane says `No ticket file yet`.
- **Why a prompt.** The engine places a pane opened from the hook of a prompt
  the person entered at any width, and a launch's first prompt counts. A pane
  the mod opens on its own (the poll's) waits undrawn below 144 columns (110
  once you opened it), until you open it or widen the terminal.
- **Later.** A later prompt in that tab opens the pane again while it is not
  placed, once the poll found the ticket's file. When no prompt opened it
  yet, the poll opens it once, when it first finds that file. A prompt that a
  hook drops opens nothing.
- **Your close holds.** Once you close the pane by hand, no prompt or poll in
  that session opens it again. `/factory-ticket-board` opens it in that tab at any
  width, and clears your close; in any other tab it says the tab has no
  ticket.

While the pane is not placed, the tab keeps its one band row above the
prompt. It draws with the Orchestrator pane's parts, palette
and rules: counts and elapsed times only, one emoji at most per section
header and per status, and none in Settings.

**Overview.** All of it at once, since the pane holds one ticket:

- A card with two questions and a short answer to each: the lines of the
  desktop's card ([Pictures off the terminal](#pictures-off-the-terminal)),
  in its order and colors, in a round frame with a cell of padding a side and
  no empty row at its top or bottom; one empty row parts the two questions.
  Each line wraps whole in a pane of 64 columns.
- `What are we working on?`: the ticket's name in bold (the title without
  its `[tag]`, `<repo>: ` lead and `(slice n of m)` tail; the id when the
  file has no title). Under it the id (only when a name stands above) with
  its repo, the slice and `started <when>, <elapsed> ago`, each only when it
  exists. The start is the oldest line of the ticket's log, else when its
  stats began, as a run's start is. Then `Part of <epic> · <epic title>` when
  an epic's run file lists the ticket (a `--tickets` run, launched as
  `ORCHESTRATOR-n`, has no epic to name). The title comes as the Orchestrator pane's does: from
  ticketctl, asked once in the background, or from the run file when the epic is
  a ticket of its run. With no title yet, `Part of <epic>`.
- `What is happening now?`: the step and the state in bold, as the desktop's
  card says them. `It is worth a look.` in amber when the band calls the
  ticket `blocked`, `idle` or `stalled`, 5 of its last 10 calls failed, or a
  setting holds it, with the reason when the status does not say it
  (`It is worth a look: 5 of the last 10 calls failed.`) and the setting that
  clears a hold. Else
  `🌿 Nothing needs you right now.` in green.
- Then `Next step: <the next spine step>`. With a hold, `wait for your merge
  OK.` or `wait for your release OK.` Else by stage: `ticket` opens the PR,
  `pr` reviews it, `review` merges it, `merged` releases or closes, and
  `blocked` waits for the block to clear. A closed ticket has none. Last, the
  newest step of the ticket's log after its time.
- The card takes the place of the ticket's name lines, of the box of the
  ticket worth a look and of `👉 Up next`, so no line says its answers again.
- `🚇 Where it is`: the five stations and the state, as the Orchestrator pane draws
  them. A held ticket reads `✋ HELD · <merge or release> · <time>`.
- `🔧 Activity`: the running or last tool call, the calls in the last 15
  minutes, the failures among the last 10, the diff size, and the commits,
  then its last hour, drawn as the Orchestrator pane's opened row draws it (the
  value colors, marks, legend and when it shows nothing are the same). The
  commit count is green, or dim at 0.

**Log.** `l` opens it. The ticket's own steps, from its worker's log, read
as the Orchestrator pane's Log reads them, with no name over a step: each one is the
worker's.

**Stats.** `t` opens it. The Orchestrator pane's table in one column: the counts of
the ticket's worker sessions, from its stats file, its lines and commits from
git, and its PR from the ticket file. Under it, the most used tools, the
session's model and effort, and the requests and output tokens per model. A
relaunch on the same ticket adds to the counts the file holds. The line under
the title adds `The ticket started <when>.`, unless the start is only when the
counts began, which `Counted since` already says.

**The end.** Once the ticket's file is gone (a Solo agent removes it at stand-down),
the pane says `The ticket <ticket> ended` in bold amber. The session's state keeps the
ticket the tab found, so a reload of the mod says the same. A tab whose ticket
never had a file, or that moved to another ticket's worktree, says
`No ticket file yet`. A poll that lists the ticket's file but cannot read it
is not the end: it leaves the pane, the band row and the heartbeat as they
are.

**Settings.** Three rows, each a value in a frame you select to change. A press writes
all three to the ticket's settings file at once, one press at a time, each
over the one before it. The worker reads the file at three points of
[the worker spine](../../plugins/stark-factory/docs/worker-spine.md#ticket-settings):

| Row | Field | What the worker does |
|---|---|---|
| Merge when checks pass | `mergeOnGreen` | On: merges once the review and the checks pass. Off: holds the merge until you set it On. |
| Review depth | `reviewDepth` | `by what the PR changes`: the spine's tier. `deep`: a code PR gets `/code-review xhigh`, even after a live run. |
| Release | `release` | `run the chain`: runs the repo's release chain after the merge. `stop before publish`: holds the release until you set it back. |

A hold is no stop: the worker writes `hold` into its ticket file, reports
`held`, and waits in one background command until you clear the setting.

Under `This pane`, one more row, which only the panes read: `Pictures`, in
[Pictures](#pictures).

## Pictures

In a terminal, the Orchestrator pane, the ticket pane and the Supervisor pane draw
their graphs as pictures, with the terminal's `Image` element. kitty, Ghostty (cmux uses it)
and iTerm2 3.5 or later show them, also inside tmux 3.3 or later with
`allow-passthrough` and `focus-events` on. In the desktop app's Code tab, VS
Code and mobile, each pane's Overview and its Stats and GitHub tabs draw
their graphs as SVG
([Pictures off the terminal](#pictures-off-the-terminal)); the band row and a
Log tab draw text there.

A terminal that shows no pictures gets each pane's text graphs, not empty
boxes with the pictures' words in them. The engine gives a mod no fact that
says if the terminal shows pictures, so each pane asks:

- While the Pictures choice is On, each pane's tab bar ends in the probe: one
  clear cell, an `Image` with the key `probe` and a space for its words. It
  shows as a blank cell both ways.
- At each poll, the mod sends the probe its own picture again (`$.ui.blit`)
  in a placed pane, until the engine answers. A picture taken (`{}`) means
  the pictures show. A refusal with the code `fix: 'tmux-passthrough'` means
  tmux holds them back; one whose words say the `Image` draws its `alt` means
  the terminal shows none. Any other refusal (a pane not drawn yet) says
  nothing, and the mod asks again at the next poll.
- After its first answer, the mod asks no more: the engine reads the terminal
  and tmux once, when the session starts. The answer lives in the session's
  state (`shows`), never in a store: another session can run in another
  terminal.
- Inside tmux (`TMUX` is set), a pane starts as text, before the first answer,
  and turns to pictures when the answer says they show. Outside tmux, a pane
  starts with pictures, and turns to text when the answer says they do not.
- While tmux holds the pictures back, the `Pictures` row in Settings says so,
  and names the engine's own steps: `tmux set -g allow-passthrough on`, `tmux
  set -g focus-events on`, a detach and attach of tmux, and a new Claude Code
  session. The fleet's tmux config (stark-kit's `files/tmux.conf`) sets both.

The choice is `Pictures`, a row under `This pane` on the Settings tab of
each pane, On by default; `p` flips it there. Off, each pane draws the text
that the sections above describe, with no probe. The probe never changes the
choice. The plugin's own store (`$.store`, key
`pictures`) keeps it across sessions, one choice for the three panes: it is never
in a settings file, and no worker reads it. It loads in the background at
session start, and presses apply one at a time behind it. A store that cannot
be read leaves it On; a write that fails keeps the press on screen and says
`The choice was not saved.`

A picture holds marks only: every word and number stays text beside it, and
each row you select stays a text button, since a picture takes no press. A
picture is clear behind its marks, so it sits on the terminal's own
background. No picture forecasts: each shows counts and time so far.

**The Orchestrator pane's Overview.**

- The card of the two questions stays text, at the top, as in the text
  Overview.
- The tickets at each step, as one bar: a part for each step with a ticket, as
  wide as its share, in that station's state color. Under it, each of those
  steps with its count, and `· <k> worth a look` in amber. It takes the place
  of the bar graph.
- `📈 Tickets done over the run`: the tickets done as a green line with a soft
  fill and a dot at each close, the tickets started as a thinner blue line,
  and all the run's tickets as a dashed line, from the run's start to now. Its
  axis names all, half (an even count) and 0. A ticket found closed counts as
  started when it closed. It draws once the run has a start and a minute of
  time, and changes once a minute.
- Each ticket's metro line: a dot at each station passed, a ring at the one it
  is at, a small ring at each one to come, and a cross where a blocked ticket
  stopped, in red. Its stations stand where the text line's do.
- Under the line of each ticket in progress, its last hour, a bar a minute:
  the calls, the failed ones as a red cap over a clear line, a green mark at
  each milestone, and a dashed amber line while one call has run a minute or
  more. The text shows the same
  hour in 12 cells of 5 minutes, and only in an opened row. All rows share one
  scale: the busiest minute of the run's tickets, up to the next 5, and 10 at
  the least. A ticket with no call, milestone or running call in its hour
  draws none.
- An opened row draws that hour as a chart with an axis, in place of its strip
  and of the `Last hour` cells. Its axis names the scale, its half (an even
  scale) and 0.

**The Orchestrator pane's other tabs.**

- Log: the steps shown, over the run, on one line: Orchestrator's above and the
  tickets' below.
- Stats, over the table: `⏱ Run time`, the time since the run started as a
  red clock of seven-segment digits, `HH:MM:SS` (a third hours digit past 99),
  each segment that is not lit drawn dark; then the whole run's token counts
  as an airport departures board of split flaps, `IN`, `OUT`, `CACHE READ`
  and `CACHE WRITE`, each count with its commas (its digits alone when 13
  tiles do not hold the commas). The pane redraws once a minute, so while it is placed and
  shows the tab, each poll swaps the clock's picture in place (`$.ui.blit`).
- Stats, under the table: a share bar for `Output tokens` and for `Working
  time`, each session's part of the run's whole: Orchestrator's first in gray, then the
  tickets' largest first, the parts past 6 as one, `others`. A count with one
  part draws no bar.
- GitHub: under each PR's first line, its life on one line, from its first
  commit or its opening to its merge, its close or now: a dot for each commit
  in its checks' color, a ring at the merge or the close, and a bar for each
  Actions run from its start to its end, in its mark's color, in two lanes.

**The ticket pane.** Under the card of the two questions, which stays text:
its metro line; its last hour as the chart with an axis,
under `🔧 Activity`; the Log tab's steps on one line; on the Stats tab,
`⏱ Ticket time`, the clock since the ticket started, and the token board of
its own counts; and the `Pictures` row under `This pane` in Settings.

**The Supervisor pane.** Its Overview is a metro map, under the card of the
two questions, as the text Overview opens.

- The map keeps the run's name and the counts: the name labels Supervisor's
  station, and the counts are the key of the bar under them.
- Supervisor's station is a light bar beside the run's name. Under it one line
  for each epic runs down the pane's left, side by side in one trunk, and
  leaves the trunk to the right on its epic's row, in its state's color:
  green for done, blue for in work, red for blocked, and a thin gray line for
  an epic that waits. A line that waits ends in a ring beside its epic's
  name, and one that is done in a dot. A long title takes more rows, each
  under its first letter; the line leaves on its first row, and the trunk
  counts each row. At most 6 pixels stand between two
  lines; more lines than 10 cells hold at that stand closer. A list of more
  than 120 rows draws as text.
- An epic in work or blocked has its own line under its name, in place of its
  bar: a stop for each of its tickets, the closed ones first. A dot is a
  closed ticket, a ring with a dot one in work, a red cross a blocked one,
  and a small ring one with no file yet. The line is whole as far as the
  last closed ticket, and dashed past it. An epic with no ticket list yet
  has a dashed line and no stop. Under the list, a key names each mark.
- Under the run's name, each state's count stands after a square in its
  color, over one bar of the epics by state.
- `📅 The run so far`: a lane for each epic whose Orchestrator started, the first to
  start at the top, each beside its epic's id, all on one time from the run's
  start to now. A soft bar runs from when its Orchestrator started to when its last
  ticket closed, or to now; on it a dot at each ticket's close, a red cross
  where a ticket was blocked, and a ring at now while the epic is not done.
  It draws once the run has a start and a minute of time. The run starts at
  the oldest line of Supervisor's log; with no log yet, when its stats began;
  with neither, at its first epic's start. An epic starts at the oldest line
  of its Orchestrator's log, else when its Orchestrator's stats began. A ticket's stats name no
  start: its file stays after a close, so they can be an earlier run's.
- Log: the steps on one line, Supervisor's above and the Orchestrators' below.
- Mega stats, over the table: `⏱ Run time`, the red clock since the run
  started, and the token board of the whole run. Under the table: the epics
  as a second departures board, `EPICS`, a line for each of the first 20
  epics in the run's order, with its id, its tickets done of all, a lamp in
  its state's color and its state in white words (`DONE`, `IN WORK`,
  `BLOCKED`, `WAITING`); then, under the `By epic` table, a share bar for
  `Output tokens` and for `Working time`, each epic's part (its Orchestrator's and
  its workers'), Supervisor's own first in gray.
- GitHub: each PR's time line, as the Orchestrator pane draws it.
- An ended run keeps its pictures, and its clock stands at the run's end.

The terminal keeps a picture's shape when it fits one to its box of cells,
and the engine gives a mod no size of a cell. So the map's trunk is a picture
for each row of the pane, each drawn on cells taller than a terminal's: it
fills its row from top to bottom, and each line runs on into the row under
it. An epic's own line starts a small gap after its branch. A lane is a
picture of its own for the same reason.

`hooks/pixels.ts` draws: a canvas with soft edges and a PNG encoder, with no
engine call, since the mod's runtime has no `CompressionStream`.
`hooks/pictures.ts` says what each picture shows, and keeps each one drawn
until what it shows changes. The engine takes at most 2 MiB of picture data in
one pane; a tab of a run of 9 tickets holds under 100 KB.

### Pictures off the terminal

The desktop app's Code tab, VS Code and mobile have no `Image` but an `Svg`
element, so each pane's Overview draws its graphs as SVG there, while the
`Pictures` choice is On (Off, each draws the text graphs). The surface draws an
SVG as an image, isolated from the page, so a picture cannot read the app's
theme keys: each of its colors is a class with a light ink and a dark one,
picked by `prefers-color-scheme`. The keys that name a picture's colors, and
each state's pill, are pictures too, in the same inks, so a key always
matches its mark: a theme key can draw another color in the app (`planMode`
draws as `success`).

- At the top, a card with two questions and a short answer to each. `What
  are we working on?`: the epic's title in bold (its id when no title is
  known), and under it the id (only when a title stands above), the count of
  tickets, the repos and when the
  run started. `What is happening now?`: a sentence for each count in
  bold (`1 of 4 tickets is done. 2 are in progress. 1 is not started.`), the
  tickets worth a look in amber when there is one, and the newest step of
  the run's logs after its time, and its day when that is not today. Counts
  and the newest step only, never a
  forecast.
- The run, in one card. A ring of the tickets at each step: an arc for each
  step with a ticket, as long as its share, the done ones first from the top,
  and the done count of all in its middle. Beside it, the counts in progress
  and not started, the count terminated on a line of its own while there is
  one, and a key of each arc with its count. A terminated ticket's pill and
  metro line draw in the gray of words. Then `Tickets done
  over the run`: the done line over a fill that fades down, the started line
  above it, each with its count at now, and a key of the two lines.
- The tickets worth a look, as in the terminal.
- Each group of tickets, in a card of its own.
- Each ticket in progress: its id and name, its state as a pill with its time
  after it, then its metro line with each station's name, and its last hour
  on a soft plate at the right. A ticket not started or done is one line: a
  ring or a check, its id and name, and its state on a badge.
- A pill is a soft tint of its metro line's ink, with a dot in that ink and
  the word in the ink's word color, 4.5:1 or more on the tint in both themes.
- A metro line draws as a transit map draws one: thick and in the ticket's
  ink as far as it went, with a bead at each station passed and a larger one
  with a halo at the station it is at (a cross when blocked); a thin gray rail and
  a ring at each station to come; a check at the last station when done.
- An opened row draws its line alone, then its words, then its hour as a
  chart with an axis.
- An id whose worker tab is open is a framed button, since a native button
  draws no Text color. Each other id is `[<ticket>]` in the app's accent.
- The key of the strips ends the card that draws one.

**The ticket pane's Overview** draws in the same look, with the same
pictures. It holds one ticket, so nothing on it opens.

- At the top, the card of the two questions. `What are we working on?`: the
  ticket's name in bold (its id when its file has no title), and under it the
  id (only when a name stands above) with its repo, the slice and when the
  ticket started; then `Part of <epic> · <epic title>` when an epic's run
  lists the ticket (`Part of <epic>` until a title is known).
  `What is happening now?`: in bold, a sentence for
  the step (`The ticket has no PR yet.`, `The PR is open.`, `The PR is in
  review.`, `The PR is merged.` or `The ticket is done.`) and one for its
  state: `It has been at this step for 36m.`, a hold (`Your settings hold the
  merge.`, then the time at the step), a block, a worker with no tool call,
  one long call with its tool, or no stage change or commit. A blocked
  ticket's file keeps no stage history, so its step says only `The ticket has
  a PR.` or `The ticket has no PR yet.` Under it, `It is
  worth a look.` in amber, with the reason when the status does not say it
  (`It is worth a look: 5 of the last 10 calls failed.`), and for a hold the
  setting that clears it; with nothing to look at, `🌿 Nothing needs you right
  now.` Then `Next step: <the next spine step>`, and the newest step of the
  ticket's log after its time, and its day when that is not today. The card
  takes the place of the box of the ticket worth a look and of `👉 Up next`.
  Elapsed times only, never a forecast.
- `Where it is`, a card: the state as a pill with its time after it, then the
  ticket's metro line with each station's name.
- `Activity`, a card: the lines of the text Overview, then the last hour as
  a chart with an axis, and the key of its marks. An hour with no call,
  milestone or running call draws no chart. With no heartbeat, the text
  Overview's 12 cells stand in when they hold a milestone.

**The Supervisor pane's Overview** draws the same way there, in the same inks:
an epic that is done is green, one in work blue, a blocked one red, and one
that waits gray.

- At the top, the card with the two questions. `What are we working on?`: the
  count of epics and the run's name in bold (`9 epics in the run
  SUPERVISOR-87100`), and under it the count of the tickets the epics list (`so
  far` while an epic has no ticket list yet) and when the run started.
  `What is happening now?`: a sentence for each state's count in bold (`2 of
  9 epics are done. 3 are in work. 1 is blocked. 3 are waiting.`), the
  blocked tickets worth a look in amber when there is one, and the newest
  step of Supervisor's log and the Orchestrators' logs after its time, named for its
  epic. An ended run says `ended` on an amber badge there, in place of the
  green `● this run`, and how
  long it ran, in place of how long ago it started: `started 12:02, ran
  4h00m`.
- The run, in one card. A ring of the epics by state: an arc for each state
  with an epic, as long as its share, the done ones first from the top, then
  in work, blocked and waiting, and the done count of all in its middle.
  Beside it, the tickets done of the tickets the epics list (each epic's
  count, added), and a key of each arc with its count.
- In that card, `The run so far`: a lane for each epic whose Orchestrator started,
  beside its id, the first to start at the top, all on one time from the
  run's start to now. A line in the epic's ink runs from when its Orchestrator started
  to when its last ticket closed, or to now; on it a bead at each ticket's
  close, a cross on a red disc where a ticket was blocked, and a halo at now
  while the epic is not done. Over the lanes, a key of the marks; under them,
  the run's start and `now`, or the run's end once it ended. It draws once
  the run has a start and a minute of time. A long epic id is cut to its
  column.
- The blocked tickets worth a look, each with its epic and what it waits on.
- Each group of epics in a card of its own, under its state as a pill and
  its count: Blocked, In work, Waiting, then Done.
- An epic in work or blocked: its id and title, its count in words (`10 of
  12 done · 1 blocked · Orchestrator live`), and under them its metro line, a stop for
  each of its tickets, the closed ones first. The line comes in from the
  left, thick and in the epic's ink, as far as its last closed ticket; past
  it runs a thin gray rail. A bead is a closed ticket, a larger one with a
  halo a ticket in work, a cross on a red disc a blocked one, and a ring one
  with no file yet. At most 34 pixels stand between two stops; an epic of
  many tickets draws its stops closer and smaller. An epic with no ticket
  list yet draws a short line and a dotted rail. A key of the four marks ends
  the card.
- The engine takes at most 131,072 characters of one SVG. A run of so many
  closed tickets that its lanes pass that size draws them with no bead, and
  an epic of so many tickets draws its line and its rail with no stop; their
  words still count each ticket.
- An epic that waits or is done is one line: a ring or a check, its id and
  title, and `waiting` or its count done.
- Each epic's id and title stay text, so a person can select and copy them.

Unlike a terminal picture, an SVG holds its own words: the counts, the axis
words, the station names and the keys. Each picture's `alt` says the totals
it draws: the ticket and step counts, an hour's calls, failures and
milestones, the epics by state, and an epic's tickets done, in work, blocked
and not started. Each picture is drawn as wide as its card holds, 8.8 pixels a
column of the pane (measured in the desktop app), from 360 to 960 pixels, so
its words keep their size at any pane width; the surface fits it to the card.
`hooks/vectors.ts` draws them, and `hooks/supervisor-vectors.ts` the Supervisor
pane's Overview, pure, with no engine call, and their tests
measure each word's contrast. A Log tab draws text on these surfaces.

**The Stats and GitHub tabs, in each pane.** `hooks/tab-vectors.ts` draws
their pictures as the terminal's are, so these tabs look the same on both.

- `⏱ Run time` (`⏱ Ticket time` in the ticket pane): the red clock of
  seven-segment digits on a dark panel, each segment that is not lit drawn
  faint. It counts by itself: each digit is a CSS animation that steps
  through its figures, set to the time at the last redraw, so no poll sends
  it a picture. On a surface that plays no animation it shows the time of
  the last redraw. It keeps its own size.
- The token counts as the airport's departures board, `TOKENS`: a dark panel,
  each character on its own split-flap tile, `IN`, `OUT`, `CACHE READ` and
  `CACHE WRITE` from the left and each count with its commas to the right.
  Its tiles are from 12 to 24 pixels, so it takes its room at the most.
- Under the table, a share bar for `Output tokens` and for `Working time`,
  with its key in the picture: each part's name and its percent, on as many
  lines as the key needs. The Orchestrator pane draws them; the Supervisor pane's stay
  in the terminal until its own drawer shows them.
- GitHub: each PR's state is a tag in the ink of its time line (`MERGED`,
  `DRAFT`), and under its first line stands its life on one line, as the
  terminal draws it: a dot for each commit in its checks' ink, a ring at the
  merge or the close, and a bar for each Actions run in two lanes.

The clock and the board are things of the world, so they keep their own
colors in both themes; the share bars and the PR lines use the inks above.

## The Supervisor pane

Supervisor's tab (the session that a `supervisor-<id>.json` file names as its
`session`) opens the Supervisor pane once, the first time it finds that file.
`/supervisor-board` opens it again there, and only there. `valkyrie launch` titles
Supervisor's tab `SUPERVISOR-<n>`, `<n>` the first epic's number. It has five tabs, and
each one fits a pane of 64 columns, the width of a docked pane on a laptop,
with no count cut:

- **Overview** (`o`): a card with two questions and a short answer to each,
  the lines of the desktop's card
  ([Pictures off the terminal](#pictures-off-the-terminal)) in its order and
  colors, in a round frame with a cell of padding a side and no empty row at
  its top or bottom; one empty row parts the two questions.
  `What are we working on?`: the count of epics and the run's name in bold,
  then the count of tickets and when the run started; at the right,
  `● this run` on a green badge, or `ended` on an amber badge once the run
  ended, and then the card says how long it ran. `What is happening now?`: a
  sentence for each state's count in bold, the blocked tickets worth a look
  in amber, and the newest step of the logs. Each line wraps whole in a pane
  of 64 columns, and no line under the card says its name or counts again.
  Then the epics in groups under a line each: Blocked,
  In work, Waiting and Done, each group in the run's order and left out when
  empty. Each epic is `[<ticket>] <title>`, the id padded so every title
  starts in one column, and the title ticketctl gives, less its `EPIC:`,
  `[tag]` and `repo: ` leads, always whole: a title wider than the pane goes
  on in more rows, each under its first letter, never cut with `…`. An epic
  in work or blocked adds a line: a bar of its tickets done (8 to 24 cells,
  one width for all), then `<done> of <total> done`, `· <n> blocked` in red,
  and `· Orchestrator <state>`; with no ticket list, `no ticket list yet · Orchestrator <state>`.
  The Orchestrator's state is a badge: `queued` gray, `live` blue, `reported` green
  and `ended` amber.
  A waiting or done epic has no bar, and its title is in the dim text. Below the groups,
  each blocked ticket of each epic is worth a look, with the last line of its
  log as what it waits on.
- **Log** (`l`): the newest 50 steps of Supervisor's own log
  (`supervisor-<id>.log.jsonl`, named `Supervisor`) and of each epic's Orchestrator log
  (`run-<launch>.log.jsonl`, named `[<ticket>] <title>`), merged, newest
  first, as the Orchestrator pane's Log tab draws them. A queued epic's log is an
  earlier run's, so the tab leaves it out. Executors' steps stay in each
  Orchestrator's pane.
- **Mega stats** (`t`): the Orchestrator pane's Stats table in four columns:
  `Supervisor` (its own stats file), `Orchestrators` (each epic's
  `run-<launch>.stats.json`, added), `Workers` (each ticket's stats file,
  added) and `Whole run`. Lines, commits and PRs are the workers': the other
  two columns draw `—`; a worker's lines are the last git signal its stats
  file kept, since Supervisor reads no worktree. Under it, `By epic`: one row
  for each epic with an Orchestrator or a ticket list (a run file an earlier run left
  under its name), with its tickets done, the working time, output
  tokens and tool calls of its Orchestrator and its workers, its lines added and
  removed, and its PRs merged of PRs opened. An epic with no ticket list
  draws `—` for its tickets done, and `—` in each column when its Orchestrator has no
  counts either, never a 0. A table wider than the pane drops `calls`, then
  `output`. Then the most used tools of the whole run, the
  model and effort of Supervisor, of each Orchestrator (`Orchestrator <epic>`), and of the
  workers, one line for each pair with how many share it, the requests and
  output tokens per model, and the started tickets with no stats file. A
  ticket in two epics counts once, in the first.
- **GitHub** (`g`): every PR of every epic, from the same `gh api graphql`
  answers as the Orchestrator pane's GitHub tab, by the same rule: only while the
  pane is placed and shows the tab, one call a repo, once a minute. One ask
  serves both panes in one tab. From the top:
  - `🐙 GitHub activity`: the PRs by state, the head commits' runs, and the
    size of all PRs: `+<added> −<removed> in <n> commits`.
  - `By epic`: each epic with an Orchestrator or a PR, its PRs by state with no count of 0,
    their size, and `· ✕ <n> failing` when an open or draft PR of it has a
    failing run on its head commit. A line wider than the pane puts the size
    and the failing count on a second line. An epic with no ticket list says
    `no ticket list`, never `no PR yet`.
  - A box, `🙋 Failing checks`, of each open or draft PR with a failing run
    on its head commit, and those runs; with none,
    `🌿 No open PR has a failing check.`
  - `⚡ Latest activity`: the 15 newest events of all PRs, newest first: a
    PR that opened, merged or closed (its state word in its own color), a
    commit (its checks' mark, short id and headline), and a run that ended
    (`✓ ci #1280 passed · 1m43s`) or runs now (`● ci #1281 started`, at its
    start). Each names its ticket's id.
  - Each PR's card, as the Orchestrator pane's GitHub tab draws it, under a line for
    each epic. Select a name to open each run's jobs and the newest commits.
  - The tickets GitHub has not answered for yet, and the tickets with no PR.
- **Settings** (`s`): `maxWorkers` and `parallel` (1 to 8; a launch above 8
  keeps its value until `−` steps it down), `followUps` and `decideForMe`. A
  press writes all four, whole, to `supervisor-<id>.settings.json`. Supervisor
  reads that file before it starts each Orchestrator, and at each wake while an epic
  waits, so a raised `parallel` starts an Orchestrator at its next wake: a message
  from an Orchestrator, a line of its watch, or a message from you. No timer wakes
  it, so a raise in a quiet run waits for that wake. Under
  `This pane`, the `Pictures` row of [Pictures](#pictures); it stays on the
  tab of an ended run.

In a terminal that shows pictures, the Overview is a metro map of the same
groups, and Mega stats adds a clock and two boards: [Pictures](#pictures).
In the desktop app, VS Code and mobile, the Overview draws the same groups
as cards, with SVG pictures:
[Pictures off the terminal](#pictures-off-the-terminal).

An epic's counts come from its Orchestrator's run file (`run-<launch>.json`), or what
Supervisor's tab kept of it, and its tickets' files, as the Orchestrator pane reads
them. Its state is the first row that holds, so an Orchestrator that ended with a
blocked ticket leaves its epic `blocked`:

| State | When |
|---|---|
| `done` | every ticket of its run is `closed` |
| `blocked` | any ticket of its run is `blocked` |
| `waiting` | its Orchestrator is `queued` |
| `done` | its Orchestrator `reported` or `ended`, and its run file is gone |
| `in work` | anything else |

The Overview at 64 columns:

```
o: Overview   l: Log   t: Mega stats   g: GitHub   s: Settings

╭──────────────────────────────────────────────────────────────╮
│ What are we working on?                          ● this run  │
│ 18 epics in the run SUPERVISOR-18441                              │
│ 86 tickets so far · started 09:12, 5h31m ago                 │
│                                                              │
│ What is happening now?                                       │
│ 7 of 18 epics are done. 3 are in work. 8 are waiting.        │
│ Last step, 14:40: Lumiere video and audio: Sent a helper to  │
│ the next job.                                                │
╰──────────────────────────────────────────────────────────────╯

── In work · 3 ─────────────────────────────────────────────────

[STARK-18447] Lumiere video and audio
  ████████████████████────  10 of 12 done · Orchestrator  live
[STARK-18443] Lumiere local model runtime: upscale, ONNX and
              matting on the GPU
  ██████████████████▋─────  7 of 9 done · Orchestrator  live

── Waiting · 8 ─────────────────────────────────────────────────

[STARK-18450] Lumiere repo checks that fail closed
[STARK-4785]  Lumiere web playground: browser AI image editor
              (layers and masks)

── Done · 7 ────────────────────────────────────────────────────

[STARK-18441] Lumiere model catalog and providers
[STARK-18442] Cutouts that work on any subject
```

**An ended epic.** At its end, an Orchestrator deletes its run file and its log, and
its tab's mod deletes its run's stats file. While they exist, Supervisor's tab
keeps each epic's tickets, their titles, the text of its Orchestrator's stats file and
the newest 50 lines of its Orchestrator's log in the session's state (`supervisorMemory`),
so a reload of the mod keeps them too. Once the files are gone, the pane
reads what it kept: the epic keeps its count, its `By epic` rows, its Orchestrator's
column, its PRs and its steps on the Log tab. A tab that kept nothing (a new
session) shows an ended epic as `done`, with no count.

**An ended run.** At its end, Supervisor deletes its run file. The pane then
keeps its last board, marked `The run ended at <HH:MM>` in bold amber, its Log tab
included, reads no more files and asks GitHub no more; its Settings tab says
no one reads a change now. A
reload of the mod keeps that board, and `/supervisor-board` opens it, until a new
run of this tab's session starts.

## How a row reads

A worker's band row:

`<id> <track> <stage> <time in stage>  <timeline>  <verdict> · <n>/10 failed · +<added> −<removed>  <title>`

- **Track:** one station per stage, `ticket`, `pr`, `review`, `merged`,
  `closed`. `●` is done (the theme's `suggestion` colour), `◉` is the stage now
  (its verdict's colour), and `○` is to come. A closed ticket draws all green.
  A blocked ticket draws `✕` at `pr` when its file has a PR URL, else at
  `ticket`, since the file keeps no stage history.
- **Timeline:** the last hour in 12 cells of 5 minutes, oldest first, from the
  worker's heartbeat. A bar is the tool calls in the cell: 1–6 calls draw `▁`,
  each next 6 one step higher, and 31 or more `▆`. A bar is red when more than
  half of its calls failed. A green `◆` marks a milestone (a stage change or a
  commit) and takes the cell. `─` is a cell with no calls while one call runs,
  `·` a cell with no calls, and a blank cell a row with no heartbeat (a Codex
  worker, or a Claude worker without the mod).
- **Verdict**, the first rule that holds; the Orchestrator pane reads the same verdicts:

  | Verdict | When | Colour |
  |---|---|---|
  | `no file yet` | Orchestrator's run names the ticket, and it has no file | dim |
  | `shipped` | the stage is `closed` | green |
  | `done · waits on the ship` | the stage is `merged` and `ship` is `"deferred"` | green |
  | `blocked <time>` | the stage is `blocked` | red |
  | `held · <merge or release>` | the file's `hold` is set | yellow |
  | `idle <time>` | the heartbeat shows no call that started or ended for 15 min (`· in <tool>` when one still runs) | yellow |
  | `moving` | the last milestone is under 45 min old | green |
  | `slow <time>` | the last milestone is 45–90 min old | yellow |
  | `stalled <time>` | the last milestone is 90 min old or more | red |

  `<n>/10 failed`, in red, follows a live verdict when 5 or more of the last 10
  calls failed.
- **Diff size:** `git diff --shortstat` of the worktree against its base, with
  the commits since that base as milestones. The base is `git merge-base HEAD`
  with the first of `origin/HEAD`, `origin/main` and `main` that works. It
  counts tracked files only: a new file counts once it is added. A row whose
  worktree git cannot read shows no diff size. Git runs in the background, so
  a slow read never holds the poll.

## The state contract

The skills write the ticket, run and log files; the mod writes the heartbeat,
the stats and the settings files. The Supervisor run file,
`supervisor-<id>.json`, has its shape in
[the supervisor skill's run-file doc](../../plugins/stark-factory/skills/supervisor/references/run-file.md);
its settings file, `supervisor-<id>.settings.json`, holds `maxWorkers`,
`parallel`, `followUps` and `decideForMe`; its log, `supervisor-<id>.log.jsonl`,
holds Supervisor's own steps in the shape of every log file below (the
run-file doc has its command). Supervisor deletes both with its run file when
the run ends. The ticket, run, log and settings files are runtime-neutral: Codex
and Agy workers write and read them too, and only a Claude Code session
draws them. Every file but a log is whole JSON, written atomically: a writer writes
`<name>.json.tmp` beside it and renames it over `<name>.json`, so a poll never
reads a half-written file
([the worker spine's command](../../plugins/stark-factory/docs/worker-spine.md#progress-file)
does this for a ticket's file). The mod's own heartbeat and stats writes name
the poll round in the `.tmp`, `<name>.json.<round>.tmp`; a reader reads only
`<name>.json`. A field of the wrong type reads as absent: a
`stage` that is not one of the six draws as `ticket`.

A log is JSON Lines, one whole object a line, appended with `>>`:
`~/.cache/stark-factory/<ticket>.log.jsonl`, one per ticket, which its
worker appends to, and `~/.cache/stark-factory/run-<id>.log.jsonl`, one per
Orchestrator run, which Orchestrator appends to:

```json
{"at":"<ISO 8601>","text":"<the step, in plain words, 20 words or fewer>"}
```

[The worker spine's log command](../../plugins/stark-factory/docs/worker-spine.md#log-file)
writes each line with `jq -nc`, which writes it in one append. The mod skips
a line that does not parse (a write not yet whole), and one with no words or
no valid `at`. A worker appends at each big step, and Orchestrator at each of its own;
Orchestrator's stamps on a ticket's file add no line to that ticket's log. An Executor's
log stays after the close, as its ticket file does; a Solo agent deletes its own at its
stand-down, and Orchestrator deletes the run's log with the run file.

`~/.cache/stark-factory/<ticket>.json`, one per ticket:

```json
{ "id": "<ticket>", "title": "<ticket title>", "stage": "pr", "pr": "<PR url or null>", "hold": null, "ship": null, "updated": "<ISO 8601>", "worktree": "<absolute path or null>" }
```

`stage` is one of `ticket`, `pr`, `review`, `merged`, `closed` (the track
fills in that order) or `blocked`. `hold` is `"merge"` or `"release"` while
the ticket's settings hold that step, else absent or `null`; the stage does
not change during a hold, and a closed or blocked ticket reads no hold.
`ship` is `"deferred"` on a `merged` file whose Executor reported `done …
ship deferred`: its PR merged into the Orchestrator run's branch, and it waits on
its repo's ship. Else it is absent or `null`, and on any other stage it is
ignored. The two endings: `merged` with `ship: "deferred"` reads `DONE`, and
`closed` (written once the ship merged the run PR into the base and released it,
or once a ticket outside a run closed) reads `SHIPPED`. A file with no `ship`
field reads as it did before the field.
`updated` is when the stage was written, so
it is the stage's milestone and the start of its time. `worktree` is the folder
the spine's command ran in; git reads the folder named for the ticket that it
is or is inside, and nothing when there is none, so a stamp Orchestrator writes from its
own worktree adds no git signal. A
file with no `worktree` (contract v1) reads git in a worker's own tab from its
project root, and nowhere else.

`~/.cache/stark-factory/run-<id>.json`, one per Orchestrator run, `<id>` being Orchestrator's
launch id (the epic's, or `ORCHESTRATOR-n`):

```json
{ "epic": "<epic>", "session": "<Orchestrator's session id>", "tickets": ["<ticket a>", "<ticket b>"],
  "titles": { "<ticket a>": "<ticket title>", "<ticket b>": "<ticket title>" }, "maxWorkers": 3, "executorAgent": "claude" }
```

`session` is Orchestrator's own session id (`$CLAUDE_CODE_SESSION_ID`, or
`$CODEX_THREAD_ID` on Codex, or `$ANTIGRAVITY_CONVERSATION_ID` on Agy). `titles` is each ticket's title at launch, which
names a ticket on the Orchestrator pane until its own file does; the ticket file's
`title` wins, and a title that is not a string, or names no ticket of the run,
is skipped. `maxWorkers` and `executorAgent` are the launch's `--max-workers` and
Executor runtime. Optional `model` and `effort` fields preserve explicit Codex pins across launches.
A v1 file has none of the three, and a file written before
`titles` has no `titles`. A ticket with no file yet
draws as `no file yet`.

`~/.cache/stark-factory/run-<id>.settings.json`, the run's settings, which
the Orchestrator pane writes and Orchestrator reads before each launch and each scope change:

```json
{ "decideForMe": true, "maxWorkers": 3, "followUps": true, "executorAgent": "claude" }
```

A field that is absent or of the wrong type takes the run file's value, else
the default: `decideForMe` `true`, `maxWorkers` 3, `followUps` `true`,
`executorAgent` `claude`. `maxWorkers` is 1 to 8 in the settings file; in the
run file it is the launch's `--max-workers`, with no cap. A `*.settings.json` file is
never a run file. Orchestrator deletes it with the run file when the run ends.

`~/.cache/stark-factory/<ticket>.settings.json`, the ticket's settings,
which the ticket pane writes and the worker reads at three points of the
spine:

```json
{ "mergeOnGreen": true, "reviewDepth": "by-change", "release": "run" }
```

`mergeOnGreen` is a bool (default `true`), `reviewDepth` is `by-change` or
`deep` (default `by-change`), and `release` is `run` or `stop` (default
`run`). A field that is absent or of the wrong type takes its default. The mod
never reads this file as a ticket file. The worker deletes it when it closes
the ticket (a Solo agent at its stand-down), and Orchestrator deletes each of its run's at
the run's end.

`~/.cache/stark-factory/<ticket>.beat.json`, the heartbeat, one per ticket
whose worker is a Claude session with the mod installed:

```json
{ "id": "<ticket>", "session": "<the worker's session id>", "updated": "<ISO 8601>",
  "lastActivity": "<ISO 8601 or null>", "running": { "tool": "Bash", "since": "<ISO 8601>" },
  "minutes": [{ "at": 29872800, "calls": 6, "fails": 1 }], "recent": [false, true],
  "app": "podium", "surface": "5d4e3c2b-1a09-48f7-8654-3210abcdef12" }
```

The mod writes it in a worker's own tab, from that session's tool calls
(its subagents' included), at most once every 5 seconds after a call, and at
least once every 60 seconds with no call (the first poll writes at once), so
an `updated` under 3 minutes old says the tab is open. A poll round that
waits 20 seconds on a call to the engine that does not answer is dropped:
the next poll starts a new round, which writes the heartbeat and the stats
file again and draws each pane again, and the dropped round writes nothing
more. So a call that never answers delays them by about 20 seconds, never for
the rest of the session (before 0.3.7 it stopped them for good), and `updated`
stays under 90 seconds old. A command or a press waits on a round for at most
3 seconds at a time, so a held round never runs it past the engine's
10-second limit for a hook. Each round writes its own `.tmp`,
`<name>.json.<round>.tmp`, so a dropped round's write that answers late never
lands in a newer round's file; the dropped round removes it. A keep-alive never takes
the heartbeat from another session whose tab lives (a second session in the
worktree); that session's own calls still write it, as before 0.13.0. It writes only while the
ticket's file exists; once the file is gone the mod removes the heartbeat.

The worker writes `app: "podium"` and takes `surface` from `PODIUM_LEAF_ID`
when `TERM_PROGRAM` is `Podium`. A Podium team pane identifies itself with
`PODIUM_AGENT_TEAMS_TEAM_ID` when it has no `TERM_PROGRAM`. Other workers
write `app: "cmux"` and use `CMUX_SURFACE_ID`. A missing id or a tmux
session gives `surface: null`. The board reads an older heartbeat without
`app` as cmux. It shows no button for an unknown app or a missing or
invalid surface UUID.

A Solo agent deletes its heartbeat and stats files itself at stand-down, with its
ticket's file, since its tab can close before the mod's next poll. `lastActivity` is when a call last started or
ended, `running` the oldest call still running or `null`, `minutes` the calls
and failures per minute for the last 60 minutes (`at` is minutes since the
epoch), and `recent` the outcomes of the last 10 calls that ended, oldest
first, `true` for a failure. After a reload the mod takes back the minutes,
outcomes and last activity of a heartbeat its own session wrote.

`~/.cache/stark-factory/<ticket>.stats.json`, one per ticket whose worker
is a Claude session with the mod installed,
`~/.cache/stark-factory/run-<id>.stats.json`, one per Orchestrator run whose Orchestrator is,
and `~/.cache/stark-factory/supervisor-<id>.stats.json`, one per Supervisor run
whose Supervisor is:

```json
{ "session": "<the session that wrote it last>", "since": "<ISO 8601>", "updated": "<ISO 8601>",
  "model": "claude-opus-5-5", "effort": "xhigh", "requests": 41,
  "tokens": { "input": 10000, "output": 32000, "cacheRead": 2300000, "cacheWrite": 94000 },
  "models": { "claude-opus-5-5": { "input": 10000, "output": 32000, "cacheRead": 2300000, "cacheWrite": 94000, "requests": 41 } },
  "prompts": { "operator": 1, "peer": 2, "other": 1 }, "sent": 3, "launches": 0, "reviews": 1,
  "tools": { "Bash": { "calls": 32, "fails": 2 } }, "git": { "added": 234, "removed": 20, "commits": 3 },
  "openMs": 6660000, "busyMs": 1320000 }
```

Every session with the mod counts these in memory from its start (the Stats
tab names each source); a worker's own tab writes the ticket's file, Orchestrator's
own tab the run's, and Supervisor's own tab its run's, at most once every 5
seconds after a count changed, and only while the ticket's or the run's file
exists. Once that file is gone the
mod removes the stats file; an Executor's stays after its close, as its ticket
file does, so the Orchestrator pane still adds it in. The first write of a tab adds
its counts to the ones the file holds, so a reload or a relaunch on the same
ticket or run keeps the total, and `session` names the last writer. `since`
is when the counts began; `model` and `effort` are the main loop's at its
last request (`null` before one); `git` is a worker's last git signal for its
worktree, kept after the worktree goes, and `null` in a run's file. `openMs`
is how long the session was open and `busyMs` how long its main loop or a
subagent was in a turn, in ms, as the Stats tab's `Time` rows count them;
`since` is the session's first poll at the latest; time alone writes
the file only when one of them reaches a new minute. A file written before
0.14.0 has neither, and reads as no time. A field of the wrong type reads as
zero or absent. A `*.stats.json` file is never a run file.

## Which tab shows what

- A session that a run file names as its `session` is Orchestrator's tab, even though
  it stands in a worktree named for its launch id (the epic's own id,
  or `ORCHESTRATOR-n`): it shows that run in the Orchestrator pane, and writes the run's stats
  file. Once Orchestrator deletes the run file, the tab names that run's end and shows
  no other run until `/orchestrator-board`.
- Any other session whose project root (where it started, or the worktree it
  moved to; a shell `cd` does not move it) is a folder named for a ticket
  (`STARK-n`, `EI-n`), a worker's worktree, shows that ticket in the ticket
  pane once its file exists, its band row while the pane is not placed, and
  writes its heartbeat and its stats file. `/factory-ticket-board` opens the
  pane there, and only there.
- Such a tab reads git only while its ticket's file is listed in
  `~/.cache/stark-factory`. A stark-ops worker's tab, whose files are in
  `~/.cache/stark-progress`, reads no git here and draws no row.
- A session that a `supervisor-<id>.json` file names as its `session` is
  Supervisor's tab: it shows that run in the Supervisor pane, writes the run's
  stats file `supervisor-<id>.stats.json`, and reads its own log, each epic's run
  file, its Orchestrator's stats file and log, its tickets' files and stats files, and
  its blocked tickets' logs.
- Any session shows the Orchestrator pane after `/orchestrator-board`.
- Nothing matching draws nothing, and writes no stats file.

Each poll lists the directory and reads the run files, then only the ticket,
heartbeat, stats, settings and log files the tab draws, so old files cost a
listing and nothing more. A tab reads its own stats file once, for its first
write: its counts are in memory after that.

## Not built (add when it hurts)

- The CI and review state of each PR on GitHub.
- Activity for Codex workers, from their session files.
- A toast or a sound when a row becomes `stalled`.
- A stage history that stays when the mod reloads.
- Log lines the mod writes itself, from commits or stage changes, or words
  a model writes: the worker words its own steps. Add one when a worker's log
  proves unreliable.
- An Orchestrator run's log after the run: Orchestrator deletes it with the run file, when the
  pane has no run left to show.
- Settings Orchestrator cannot honor yet: workers on devbox (valkyrie cannot launch
  there), and a minimum worker count (Orchestrator already fills to the maximum).
- A merge hold, a review depth or a release stop for a whole Orchestrator run: each
  ticket has its own, in its worker's ticket pane.
- Activity for a Codex worker in its ticket pane (it writes no heartbeat).
- A Codex worker's ended session: it writes no heartbeat, so its row keeps its
  state, and never reads `TERMINATED`. Orchestrator learns of the death from
  the `exited` line of `valkyrie watch`.
- A button to a worker tab outside cmux and Podium, including tmux.
- A light-theme palette for the Orchestrator pane and the ticket pane in the terminal.
- Stats for a Codex Orchestrator or worker, or for a Claude session's time before the
  mod loaded: the mod counts events as they happen and reads no transcript.
  A reload in the middle of a turn counts that turn's rest as open, not as
  working, until the next turn starts.
- An epic's title when `ticketctl` is not installed: the pane shows the epic's id.
- Stats from GitHub (a PR's own line count, its review threads), or a cost in
  dollars.
- Executors' steps on the Supervisor pane's Log tab: each Orchestrator's pane shows them.
- A button on a Supervisor epic that brings its Orchestrator's tab to the front: an Orchestrator
  writes no heartbeat that names its surface.
- What Supervisor's tab kept of an ended epic, in a new session: the session's
  state holds it, and no file does.
- On the GitHub tab: commits that are not pushed, a branch with no PR, reviews
  and review threads, a GitHub tab in the ticket pane, and any write to GitHub
  (a re-run of a failed job, a merge, a comment).
- Pictures in the desktop app's Code tab, VS Code and mobile beyond each
  pane's Overview and its Stats and GitHub tabs: a Log tab and the Supervisor
  pane's epics board and share bars draw text there, since each picture needs
  a second drawer.
- The trunk of the Supervisor map in the desktop app, VS Code and mobile:
  there each epic's line stands alone under its name. A trunk must meet each
  row of text, and the surface gives a mod no height of a row.
- Pictures in the band row above the prompt.
- The size of a cell in pixels: the engine gives a mod none. A chart of
  several rows (the tickets done over the run, an hour's chart) stands in the
  middle of its box, so in a terminal whose cells are taller than 16 by 34
  its axis's words stand a little outside its top and bottom lines.
- Text forms of the graphs that only pictures draw (the run clock, the token
  board, the tickets done over the run, the share bars, the Log and GitHub
  time lines, and the Supervisor pane's run so far and epics board): a
  terminal with no pictures shows the text graphs and leaves these out.
- A probe that asks again after its first answer: the engine reads tmux once,
  at session start, so a later `tmux set` needs a new session.
- A press or a hover on a picture: the engine's `Image` takes neither.

## Develop

```
claude plugin validate mods/stark-factory-progress
claude plugin test mods/stark-factory-progress
claude --plugin-dir mods/stark-factory-progress
```
