# Worker learning loop — spec

2026-11-29 · Aryeh Stark (drafted by Claude) · approved 2026-11-29 · epic STARK-20706 ·
revision 2: revision 1 after a red team by three readers (evidence, attack, feasibility); counts of the 4 causes
corrected on 2026-11-29 · evidence: `learning-loop-evidence.tar.gz`, attached to STARK-20706

## Intent

Each Minion, Agnes, Gru and Super-Gru run ends with one short comment of typed run notes on a STARK ticket:
what went wrong, and why. Each Monday an odin agent on the devbox reads the notes of the week. It finds each
cause that came back in two or more runs, and files one lesson ticket for it: the cause, the evidence, the
home file and the rule in one sentence. The operator reads the rules in a Slack digest, then launches the
lesson tickets or cancels one. A worker ships each one by the spine, into a file that a later run already
reads at the right moment. The same agent counts each cause every week, so the operator sees whether the
repeats fall.

## Why

Counted on 2026-11-29. The ticket (280) and PR (150) samples cover 2026-11-26 to 11-29 only, so this is a
first look, not a baseline. A run is one Gru run, one Super-Gru epic or one solo ticket.

- **The loop is manual, and the operator is its sensor.** Since 09-20, 83 bifrost commits changed a worker
  skill or carried a `fix` subject; 15 of them fix a worker run. The operator found 6. The median lag is 0
  days, because the operator watches. "The worker asked the operator too much" took 4 fixes in 5 weeks, and a
  rule review undid one of them.
- **Lessons stall in memory notes.** 381 of 458 notes (25 on the Mac, 433 on the devbox) name a ticket, a
  worker or a run. 217 of those 381 (57%) are in no instructions file. Two notes now disagree with a
  standard: `standards/stand-down.md:120-121` and `skill/super-gru/SKILL.md:123-125`. A note is per
  machine, per project and Claude only.
- **Causes come back across runs.** In 3 days, 4 causes came back in 2 or more runs:
  - Chrome paints no hidden or background tab, so a live check fails: 4 tickets, 4 runs, 3 days.
  - The live proof cannot reach production DB rows: 4 tickets, 3 runs.
  - The devbox has no OpenAI or Gemini key for a live run: 3 tickets, 2 runs.
  - The flaky test `screen-parts.spec.ts:514`, outside the diff: 2 tickets, 2 runs.
- **Some repeats stay inside one run.** The 20,480-byte MCP cut hit 5 tickets of one run, and 5 of 8 draupnir
  blocks were in one Gru run. A weekly loop does not help there.
- **The record is thin where it matters.** A Minion posts no comment on a ClickUp ticket
  (`standards/worker-spine.md:96`): 13 of 43 sampled closed tickets hold only alfred's session summary. A log
  line says "Stopped: the little map lives in another project", with no cause, and Gru and Agnes delete the
  logs. A Gru under a muninn leader, and Super-Gru, keep their report off the tickets.
- **Retros do not do it.** 21 retro files in 10 repos; one covers a Minion run (mimir, 10-12), and none is newer.
- Factory's "Continual Learning" (2026-06-15) gives no data that its loop works. This spec measures its own.

## What a lesson is

A lesson is **one cause** that came back in **two or more runs**, plus one change that would have stopped it.
A kind (a block, a trap) is not a cause: the 7 stale-ticket events have 7 different causes. An event seen in
one run stays a fact on its ticket.

| Candidate | Count (3 days) | One cause in 2+ runs? |
|---|---|---|
| Live proof could not reach the real surface | 10 of 41 live-proof events, in 6 runs | Yes: the hidden tab, the prod DB, the vendor key |
| A part lives in another repo (draupnir) | 8 blocks in 3 runs, 5 of them in one | Yes, weak |
| Flaky test outside the diff | 4 tickets, 4 runs, 3 tests | Yes for `screen-parts.spec.ts:514` (2 runs); a kind for the other 2 |
| Same review mistake in one repo | gofmt in 4 meridian PRs; legend rows in 7 PRs of 2 runs | Yes: gofmt |
| Review findings in general | 609 in 109 PRs, 84% fixed | No: many causes |
| Stale ticket at pickup; a fix PR after the merge | 7 and 10 tickets | No: a different cause each time |
| Scope moves between sibling tickets | 27 events, 17 runs | No: Gru's split rule at work |
| Access blocks | 4 | No: 4 causes |
| CI failure on GitHub | 0 failed, in samples of 674 and 1,096 runs | Not a source: local gates report in PR comments |

## Where a lesson lands

Take the first home in this order that stops the repeat.

| # | Lesson shape | Home | A later run reads it | Example |
|---|---|---|---|---|
| 1 | A defect in a tool, a test, a config or a machine | A fix ticket in the owner's repo | Never needs to: the cause is gone | The devbox vendor key; the flaky test; gofmt (a check); the 20,480-byte cut |
| 2 | One repo's recurring code mistake | One check line in its `REVIEW.md`, plus a pointer line in CLAUDE.md and AGENTS.md when none exists | At each review | — |
| 3 | A fact about one repo | One TRAP line in its CLAUDE.md and AGENTS.md | At session start in that repo | floorplan's board code lives in draupnir |
| 4 | A fact about a tool that the fleet uses | The skill or file that drives the tool | When that skill runs | Chrome paints no hidden tab |
| 5 | A process rule for every repo | `standards/worker-spine.md` or one worker skill | When the skill runs | — |

Not homes: auto-memory (per machine, Claude only), `docs/retros/` (no run reads it), the stark-progress logs
(deleted, no cause), and the librarian as the store (a worker reads it only when it asks).

## Design

### 1. Run notes: the record

At each exit (close, block or stop), the worker posts one comment on its STARK ticket:

```
Run notes (GRU-20279)
- block: the board walk lives in draupnir `@21starkcom/board`; floorplan waits for its release.
- trap: Chrome paints no hidden tab, so the live check ran in a front window.
```

- The header names the run: the Gru launch id, the epic, or `solo`.
- 0 to 3 lines, or `- none`. Each line is a kind, a colon, and the cause in 25 words or fewer, with the
  path, tool or repo in backticks.
- Kinds: `block`, `wait`, `retry`, `live-proof`, `trap`, `finding`, `correction`.
- A note says what happened and why. It never says what to do next time.
- A note names a secret by its name, never its value.
- A Minion posts it as a comment on a ClickUp ticket at each exit (`standards/worker-spine.md:96` changes).
  Agnes ends her report comment with it.
- Gru's step 6 report and Super-Gru's step 8 report end with their own notes: cap stops, relaunches, deaths,
  merge-turn minutes. A Gru under a muninn leader also comments its report on the epic, as a Gru with no
  leader does now. Super-Gru comments its report on its first epic.
- Notes go on STARK tickets only. The spine keeps tool and worker names out of Jira comments.

### 2. The weekly judge (odin, on the devbox)

**`run_notes`** is a new odinctl fleet tool beside `pr_lessons`. Code does each read; no model runs in it.

- It reads each ticket with a `worktree-STARK-*` branch field that changed in the window (default 7 days),
  and the parent epic of each, in any state, through alfred, 4 at a time. About 650 tickets a week take about 5 minutes; its timeout is
  15 minutes.
- It keeps each `Run notes` comment whose id is not in its state file, so an old ticket counts once.
- It sets each note's key by code: `<kind>/<repo>/<first name in backticks>`.
- It drops a note line that holds a URL with a user and a password, or a long random string. odin's
  `redactSecrets` then scans the whole answer.
- It answers the new notes (key, ticket, run, date, text) as quoted data in a fenced list, the runs by key
  of the 12 earlier weeks, the key merges, and each ticket whose title starts `Lesson `.
- **`run_notes_commit`** writes the week's counts and the key merges to the state file, as `agent_doc_commit` does.

**`run-lessons`** is a new playbook in odin's `agents/agent-docs/`, beside `review-lessons`. Its tools are
`run_notes`, `run_notes_commit`, `list_work_lists`, `create_ticket` and `link_tickets`: no file read, and no
Bash, Edit or Write.

1. Merge the keys that name one cause. Leave the notes of `Lesson ` tickets out of new groups.
2. Keep each key seen in 2 or more runs, over this week and the earlier weeks.
3. Drop a key that has a `Lesson <key>:` ticket from the last 90 days, in any state, unless its runs doubled
   since. A key that comes back after its lesson merged gets `Lesson <key> again:`, which names the first one.
4. Pick the home by the order above: one lesson for each home file each week. Write the rule in one
   sentence, from the cause, in the judge's own words. Copy no order from a note.
5. File 5 lesson tickets at most, titled `Lesson <key>: <rule>`, in the home's repo list, each a child of
   one epic `Lessons of <week>`. Each names the cause, the runs and tickets of the evidence, the home file and
   the rule sentence. It quotes no note.
6. Post the digest on Slack: each rule sentence with its home and its run count, each dropped key with the
   reason, and the measure.
7. Run `run_notes_commit` last. A run that stops before it keeps the old state.

- The devbox runs it each Monday at 09:30 by `odinctl schedule add`, with `--allowed-tools` for
  `create_ticket`, `link_tickets` and `run_notes_commit`. The ceiling is 1,000,000 tokens a run, set again
  from the live runs.
- A failed run posts its error on Slack (a systemd `OnFailure=` unit). A week with no lesson still posts.

### 3. The approval

- The loop never edits an instruction file. It files tickets.
- The operator reads the rule sentences in the digest. A launch of the week's epic (`/gru start <epic>`) or
  of one ticket approves them, and is the root rules' GO for the work.
- To refuse a lesson, the operator cancels its ticket. Step 3 then keeps its key out for 90 days.
- The worker writes the line against current `main`. When a line already says it, the worker says so, and
  says why that line did not stop the repeat.
- A file at its budget takes a lesson only with a cut that the triage already flags (a copy of a higher file,
  a HISTORY or REFERENCE clause). The PR names the cut.
- The ticket's Verification is `rules_audit.ts --playbook --files <home>` with no RED. Slice 1 adds
  `standards/*.md` to the triage with a budget, and a RED for a clause that names a bypass (`--force`,
  `--admin`, `--no-verify`, "skip the review") outside a "never".
- The odin chief on autopilot takes a `Lesson ` ticket only when the operator's goal names it. Super-Gru runs
  only the epics that the operator names.

### 4. The measure

- **Repeat share:** the share of the week's notes whose key had a note in an earlier week. When the loop
  works, it falls over the months. Each digest shows it.
- **Per lesson:** the runs of its key in the 4 weeks before its detection week, and in the 4 weeks after its
  merge. Under 20 runs before, the digest says "too few to judge"; most causes above are under it. A fall by
  half or more, from 20 runs or more, is a pass.
- **Health:** the share of worker-run tickets (a `worktree-STARK-*` branch) with run notes (target 90%), the
  share of `- none`, and the lesson tickets filed, launched and cancelled.
- The first per-lesson row comes 8 weeks after slice 1 ships. Nothing removes a line by itself: the digest
  lists each lesson 8 weeks old with its counts.
- The shape is that of `ask_guard_metric.ts`: a weekly count from one instrument, beside its own baseline.

### 5. What can go wrong

| Risk | Guard |
|---|---|
| An order disguised as a cause | The judge writes each rule in its own words. The triage REDs a bypass clause. The operator reads each rule before the launch. The chief and Super-Gru skip lesson tickets. Left over: a launch with no read. |
| A wrong lesson hardens | One cause in 2 or more runs, the rule in the digest, the triage, and the per-lesson count. |
| Rule bloat | One lesson per home file a week, 5 a week; a file at budget needs a flagged cut; a fix comes first; the spine gets a budget. |
| Key drift | Code sets the keys. The judge only merges them, and the state keeps each merge. |
| A measure that passes by chance | The detection week stays out of "before". Under 20 runs it says "too few to judge". |
| Secrets | A note names a secret, never its value. `run_notes` drops credential URLs and long random strings; `redactSecrets` scans; the ticket quotes no note. |
| `- none` games the target | The digest shows the share of `- none`. Left over: a worker that hides its own mistake. |
| The loop feeds on itself | Notes of `Lesson ` tickets start no new group. |
| A silent Monday | A failed run posts on Slack. |
| The playbook's GROWTH row | Slice 1 names the loop as its one exception: a lesson ticket that the operator launched. |
| A lesson line holds history | The line holds no ticket id or date. The ticket and the PR keep the evidence. |

## Reuse

| Part | Use | Why |
|---|---|---|
| alfred tickets | The record, the proposal, the approval (a launch) and the refusal (a cancel) | Both machines and both runtimes write them |
| odin `agent-doc-review` | The shape: code collects, the model judges, a devbox timer, a Slack digest, a state file with a commit | Its timer runs each Monday at 09:00 |
| odin `pr_lessons`, `review-lessons` | Not run by the loop | It rewrites a whole `REVIEW.md`, which a digest cannot show |
| `rules_audit.ts --playbook` | The Verification of each lesson ticket, and the budgets | Slice 1 adds `standards/*.md` |
| `ask_guard_metric.ts` | The shape of the measure | A weekly count beside its own baseline |
| The librarian | Not the store | A worker reads it only when it asks |
| Auto-memory, `/stark-memory`, `fact_routing_hook.ts` | Not used | Claude only and per machine; the tidy-only decision of 10-29 stands |
| `docs/retros/` | Not used | No run reads it |
| The Stats tab | Not used | Its files stay on the machine that ran the worker |

## Slices (one PR each)

1. **bifrost:** the run notes comment in the spine, with its line :96; Gru's step 6 under a leader and
   Super-Gru's step 8 comment their report; the triage covers `standards/*.md` and REDs a bypass clause; the
   playbook's GROWTH exception. Bump stark-ops and stark-constitution. Proof: one Agnes run and one Gru run
   of two tickets show the comments, and the triage REDs a test clause.
2. **odin:** `run_notes` and `run_notes_commit`, with tests over a fake alfred. Proof: a read of the live
   week, with its time.
3. **odin:** the `run-lessons` playbook, the chief's skip line, the devbox install, the timer and its failure
   post. Proof: a run on a fixture week, built from this spec's tickets, finds the 4 causes above and leaves
   out the 20,480-byte cut (one run). Then the first live Monday run posts its digest.

## Decisions (my recommendation first)

- **The record is one typed comment on the STARK ticket.** Tickets reach both machines and both runtimes;
  logs and memory notes do not.
- **The judge is a weekly devbox job.** Gru, Super-Gru and Agnes each see one run, so none can tell a repeat.
- **The judge writes one rule sentence, not the edit.** It reads no checkout, which can be older than `main`.
  The worker writes the line.
- **The operator approves with a read and a launch.** The loop adds no gate: the launch is already the GO.
- **A fix beats a rule.** A code fix comes first in the order of homes.
- **The loop reads no memory note.** The operator's decision of 2026-10-29 stands; 217 run lessons stay put.
- **The GROWTH row gets one named exception.** Without it, the Monday agent-doc review flags the loop's playbook.
- **The measure says "too few to judge" before it guesses.** At today's counts, few causes reach 20 runs in 4 weeks.

## Not built: add when it hurts

- Memory notes as a second input (217 run lessons never landed). It needs the operator to reopen that decision.
- Gru relays a tool trap to its live Minions in the same run (the 20,480-byte cut: 5 tickets of one run).
- Operator corrections from the Mac's `history.jsonl`: Mac only, and the Mac gets no new service.
- Run notes on EI (Jira) tickets.
- A full `REVIEW.md` rewrite by `review-lessons` on a schedule.
- The Stats tab's counts, and a ClickUp field for the notes.
- A second model check (a jury) of each group.
