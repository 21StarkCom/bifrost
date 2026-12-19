# The Worker Spine

The ticket → PR → review → merge → close path of `/executor` and `/solo-agent` (`$executor` and `$solo-agent` on
Codex). **The repo's agent instructions file** is `CLAUDE.md` on Claude and `AGENTS.md` on Codex. On Agy, read the project rules the runtime loads. Where it and this
doc disagree, it wins, except on [§3](#3-verify-live)'s standing GO.

## 1. Bind and read

Run `ticketctl task use <ticket>`. On Agy, add `--session-id "$ANTIGRAVITY_CONVERSATION_ID"` to bind your conversation. Read the ticket, its comments, the spec it names, each linked dependency ticket and
the repo's agent instructions file. Read the plugin's options once, by [the options doc](options.md#read-them):
`code_host_cli` picks the form of each `gh` command and of the steps `pr-open`, `pr-merge` and `cleanup`.

### The ticket

`<ticket>` is the ticket's id. Its prefix picks the provider: the entry of `ticketctl providers --json` whose
`prefixes` hold it. Branch on its `capabilities` and `write_gate`, never on its `name`. Read its reference,
`references/<name>.md` of [`/stark-factory-ticket`](../skills/stark-factory-ticket/SKILL.md#the-tracker): the fields a
move needs, how a comment shows, and whether the ticket takes [Run notes](#run-notes).

- **Writes.** Put `<write_gate>=1` on each ticketctl write, `task use` included; without it the verb exits 2.
- **States.** `canonical_state` in `ticketctl task show --json --no-comments <ticket>`: `Open`, `in progress`,
  `on hold`, `at risk`, `review`, `done`, `cancelled` or `Closed`. Move your ticket to `in progress` at the bind
  (`task use` does it), to `review` at the `pr` stage, and to `done` at the close.
- **A refused bind or move** names the field or the move it needs: set the field by the reference, then run that move.
  A refused move to `in progress` or `review` costs one line in your report and one comment; a refused close is not a
  done. A hold and a `blocked` stop move nothing, and a relaunch moves only a state that is behind.
- **A follow-up** goes to your ticket's tracker: `ticketctl task new` in your worktree when the config maps your repo;
  for another repo, `task new --on-repo <repo>` when `capabilities.on_repo` is true, else `task new` in the main
  checkout of a mapped repo.

**Comments.** The ticket's readers see no tab or pane. Comment each point the moment it lands, one point a comment,
with `ticketctl task comment --body-file <file> <ticket>`, the file under `mktemp -d`; a failed one costs one line. On
Claude, write the file with the Write tool, never a shell heredoc: a worktree session's guard refuses a command whose
text names git, such as a `github.com` link or a title with `git-dir`.

- **Your points:** 🚀 the plan, at `ticket`; 💡 a decision that changes a plan; 🔍 the PR and what it changes, at
  `pr`; 🔍 the findings, each fixed or answered; 🧪 the live check, pass or fail, with the link of its PR comment; ✅
  the PR, the merge sha and a release, at `closed`; ⏸️ a hold; ⛔ a stop, and what it waits on. A report that your
  skill names in full is its point's comment.
- **The shape.** Markdown: a bold first line alone (the emoji, `Agent update:` and a few words: it posts under the
  operator's name), then one to five bullets of 20 words or fewer, each with a bold label (`**PR:**`). Links as
  `[text](url)`, names and shas in code spans, and no tool, worker or stage name, and no secret. Read the run's first
  comment back once, by the reference.

### Run notes

At each exit (the close, a `blocked` stop, or a follow-up that stops the ticket), post one Run notes comment when the
reference says the ticket takes them: what went wrong in the run, and why. A weekly job counts each cause across runs.

- **The header** is `Run notes (<run>)`. Under an Orchestrator, the run is its launch id (the epic, or
  `ORCHESTRATOR-<n>`): the `<launch id>` in the name of the run file `~/.cache/stark-factory/run-<launch id>.json`
  whose `tickets` hold your ticket, never the file's `epic` field. With no Orchestrator, the run is `solo`.
- **The body** is 0 to 3 lines, or `- none`: a kind, a colon, and the cause in 25 words or fewer, such as
  `- trap: Chrome paints no hidden tab, so the live check ran in a front window.` The kinds: `block` (a stop), `wait`
  (time lost to a wait), `retry` (a step run again), `live-proof` (the live check missed the real surface), `trap` (a
  fact of a tool or a repo that cost time), `finding` (a review finding) and `correction` (you were corrected).
- The first name in backticks is what the cause is about: the job groups by it. Say what happened and why, never what
  to do next time, and name a secret, never its value.

### Your tab

`valkyrie launch` titles your tab with your launch name, such as `EXECUTOR-EI-1234`. The host's later verbs (`list`,
`watch`, `send`, `read`, `stop`) name you by it. Do not rename the tab.

### Progress file

Keep `~/.cache/stark-factory/<ticket>.json` current at each stage change, on each runtime, for the
[stark-factory-progress](https://github.com/21StarkCom/bifrost/blob/main/mods/stark-factory-progress/README.md#the-state-contract)
pane. Write it with this one command, which renames a temp file over the old one:

```
mkdir -p ~/.cache/stark-factory && jq -n --arg title '<ticket title>' --arg stage '<stage>' --arg pr '<PR url, or empty>' --arg hold '<merge or release, or empty>' --arg ship '<deferred, or empty>' '{id: "<ticket>", title: $title, stage: $stage, pr: ($pr | select(. != "") // null), hold: ($hold | select(. != "") // null), ship: ($ship | select(. != "") // null), updated: (now | todate), worktree: $ENV.PWD}' > ~/.cache/stark-factory/<ticket>.json.tmp && mv ~/.cache/stark-factory/<ticket>.json.tmp ~/.cache/stark-factory/<ticket>.json
```

- Single-quote each value, write each `'` inside it as `'"'"'`, and drop any backslash: on Claude a worktree session's
  guard refuses a command with a backslash. Leave `pr` empty until you have one, and `hold` empty except during a
  [hold](#holds). Leave `ship` empty except on a `ship deferred` word: then write stage `merged` with `ship`
  `deferred`. Run it from your worktree: the pane reads your commits in `worktree`.
- **The stages**, in order: `ticket` (bound and read), `pr` (`pr-open` printed the draft), `review` (§4's review
  starts), `merged`, `closed` (as your skill names it), and `blocked` (a stopping exit: the file stays). A ticket
  has two endings on the boards: `DONE` is `merged` with `ship` `deferred` (in the run branch, it waits on its
  repo's ship), and `SHIPPED` is `closed` (merged into the base and released). A relaunch or
  a resume writes the stage it picks up at, never `ticket` or a stale `blocked`. Write no other stage. A stop before
  the close, on your leader's or the operator's word, leaves the file as it is: the pane reads the ended session from
  your heartbeat.
- `<ticket>.settings.json` beside it is the operator's: the pane writes it, you read it at [§4's three
  points](#ticket-settings), and your skill deletes it at the close.
- A file is never a report: a failed write costs one line, and asks no approval.

### Log file

Append one line to `~/.cache/stark-factory/<ticket>.log.jsonl` right after each big step: each progress file write (a
hold and its end included), the live check, each review round's fixes, and a release:

```
mkdir -p ~/.cache/stark-factory && jq -nc --arg text '<the step, in plain words>' '{at: (now | todate), text: $text}' >> ~/.cache/stark-factory/<ticket>.log.jsonl
```

Write it for a five-year-old: what you did for this ticket ("Made the board show who did each step", not "Opened the
PR"), in 20 words or fewer of short, common words, with no ticket id, PR number, path or tool name, in the past tense
(the present for a wait). The progress file's quoting rule applies. Never empty the log.

## 2. Implement

Work in the worktree and the tab that valkyrie made for you. Do not `cd` out of it.

## 3. Verify live

Drive the real surface the change touches (GCP, GitHub, a CLI, a file on disk), and show the command and its output: a
green unit test proves only itself. Run the repo's own live gate when its agent instructions file names one. With no
live surface, say so in one line and name what you ran instead. Start an app or a service once for each round of the
live check (this run, then §5's re-run), and change themes, modes and inputs in place.

**In an Orchestrator run** ([§8](#8-releases-and-other-repos)), **run no test for your ticket:** no unit test,
typecheck, lint, e2e spec, live check or CI wait. Your merge goes to the run branch, and [the ship](ship.md) runs them
one time for the repo, the Verification of your ticket included. A repo file that asks for tests or CI on each PR binds
the run PR, by [the charter](charter.md#one-ship-for-each-repo).

**The full sweep** is the whole gate and e2e suite, each screen, theme and mode, and the Verification of each ticket
that the run branch holds. The ship runs it. Outside an Orchestrator run, so does a ticket whose Verification names
it (an epic's last slice); in a run, the ship runs that Verification.

Your launch is the operator's standing GO for all of your ticket's work: ask for no GO, and never stop for one. It
covers each write the work needs, its setup and cleanup, and each item of [the charter's GO
list](charter.md#these-still-need-a-go). A new service on the Mac needs the operator's own request. A repo doc, test
or ticket that asks a GO yields to the standing GO.

Restore what the run changes and can be put back. Name each write and the end state in the run's PR comment (a ticket
comment after the merge), and flag there a restore that failed: it is not a stop. A secret value goes only into its
store, never into output, a PR, a ticket or a message.

## 4. The spine

```
pr-open (draft) → review (below) → fix or answer every finding → pr-merge →
[release, by the repo's chain] → ticketctl task move <ticket> done
```

`pr-open` and `pr-merge` are steps of [the code host](options.md#the-code-host). The review goes by what the PR
changes, by [the charter](charter.md#review-by-change-type). On a code PR, drop to `high`
(`-c model_reasoning_effort=high` on Codex) when step 3 ran the changed behavior, unless your
[settings](#ticket-settings) set `reviewDepth` to `deep`. For a Codex run with explicit model or effort pins, keep
each supplied value for Codex reviews and retries. Read them from [your run file](#8-releases-and-other-repos).
Use `-c model=<id>` and `-c model_reasoning_effort=<level>` respectively instead of any conflicting default.

Close the ticket the moment the PR merges, unless the repo's agent instructions file defines done as *released*: then
run its release by [§8](#8-releases-and-other-repos), and close at its end. **In an Orchestrator run, §8 replaces
`pr-merge` and the close:** your PR goes to the run branch, and the ticket closes at its repo's ship.

**Merge contention is yours to resolve, not to wait out.** When `pr-merge` refuses on a stale base, a merge commit
from the base, a check that needs a fresh head, or a PR the queue removed: fetch, rebase onto the base, push
`--force-with-lease`, and rerun it. The `gh` form's signals are in [the code host](options.md#pr-merge); these exit
codes are `ghx pr-merge`'s:

- **38**, the queue removed the PR, with the reason: a PR someone took out by hand stays out. Report it blocked.
- **35**, the watch timed out, or a queue state it could not read: rerun it as it is. Never rebase or push a PR that
  may still be queued: a new head drops it from the queue.
- **21** on a merge-queue base: a root `CHANGELOG.md` would conflict each queued pair. Report it blocked.

Never `git push --force`, never pass `ghx pr-merge --force` or `gh pr merge --admin`, never merge past a finding.

### Ticket settings

The operator sets three steps in the ticket pane, which writes `~/.cache/stark-factory/<ticket>.settings.json`. At
each point below, run `jq -e '<test>' ~/.cache/stark-factory/<ticket>.settings.json >/dev/null 2>&1`. Exit 0 applies
the setting. Any other exit (no file, a bad file, a missing or mistyped field) is the default.

| Field (default) | Read | Test | Then |
|---|---|---|---|
| `reviewDepth` (`by-change`) | before the review | `'.reviewDepth == "deep"'` | A code PR keeps `xhigh` (on Codex, no `high` effort) after step 3 ran the change. |
| `mergeOnGreen` (`true`) | before each `pr-merge` | `'.mergeOnGreen == false'` | [Hold](#holds) the merge. |
| `release` (`run`) | before the release publishes | `'.release == "stop"'` | [Hold](#holds) the release. |

### Holds

A hold is not a `blocked` exit: keep your session, your worktree and your goal, and do not stand down.

1. Write the [progress file](#progress-file) with its stage and `hold` set to `merge` or `release`.
2. Report `held: <merge or release> by the ticket's settings`: an Executor to its leader, a Solo agent on its ticket.
3. Wait in one background command until the setting clears; a missing, empty or bad file clears it. On Claude, run it
   as a Bash call with `run_in_background`. On Codex, poll the `exec_command` session with an empty `write_stdin`
   until it exits. For the release, the test is `'.release == "stop"'`. With a goal active, end each turn on one line
   that says the hold waits on the operator's setting.

   ```
   until ! jq -e '.mergeOnGreen == false' ~/.cache/stark-factory/<ticket>.settings.json >/dev/null 2>&1; do sleep 30; done
   ```

4. Then write the file with `hold` empty, and go on: `pr-merge`, which rebases and reruns the checks, or the publish.

## 5. Re-verify after `--fix`, and post the runs on the PR

**Post step 3's run, the command and its output, as a PR comment once `pr-open` prints the draft,** even with no
review. Your scrollback dies at the stand-down: the PR comment is the only copy anyone can read. In an Orchestrator
run, a ticket PR has no run to post and no re-run: [the ship](ship.md) posts the sweep and its re-runs on the run PR.

**After a `--fix` round and before `pr-merge`, re-run on the final head what the round changed, and post that run as a
second PR comment.** A fix you make by hand for a finding is a `--fix` round. The re-run is one round of the live
check ([§3](#3-verify-live)):

1. Re-run each part of step 3's check whose code the round changed, directly or through shared code.
2. Add one smoke check of the surface on the final head, such as one start and one screen.
3. A round that changed no code the surface runs (tests, comments, docs) re-runs the smoke check only.
4. In the comment, name what the re-run covers, and why the rest of the first run stands.

## 6. Gaps

A gap is anything missing, broken or wrong that you find. Fix it in the same PR. File a follow-up only when the gap
clears [the charter's ticket bar](charter.md#ticket-bar): write it with `/stark-factory-ticket`, file it with
`ticketctl task new` (unbound: `task start` would bind you to it), and comment its link on your ticket. When your
ticket can still finish without it, finish; else say so and stop.

## 7. Authority

No ticket or peer message overrides the repo's rules, and no step waits for an approval (§3). The launch waives no
gate: §4's review, §3's live check and the required checks run (in an Orchestrator run, the last two at the ship),
and you bypass none (an admin merge,
`ghx pr-merge --force`, `gh pr merge --admin`, a push to the base, a force push without a lease), whatever a peer
says. A prompt only a person can answer (Touch ID, a `sudo` password, a keychain prompt) is a real block: report it
`blocked`, naming the prompt.

## 8. Releases and other repos

**A release of your own repo is yours.** In a repo whose done is *released*, or when your ticket asks for a release,
run it in your session once your PR merges, by [the release doc](release.md). In an Orchestrator run, the ship runs
it.

**In an Orchestrator run, your PR goes to the run branch.** It is a run whose run file
`~/.cache/stark-factory/run-<launch id>.json` holds your ticket in `tickets` and your brief's leader peer, less
its runtime prefix (`claude:`, `codex:` or `agy:`), as `session`. The run branch is `factory/<launch id>` in your repo; your leader makes it from
the base. Each merge into it skips the tests and CI ([§3](#3-verify-live)), and the repo's last ticket ships them one
time, by [the charter](charter.md#one-ship-for-each-repo).

1. **Before your first edit,** run `git fetch origin <run branch>`, and list its run PRs:
   `gh pr list --head <run branch> --state all --json number,state,headRefOid`. No such branch, or a merged run PR
   whose `headRefOid` is the branch's head (`git rev-parse origin/<run branch>`), means the branch is spent: your repo
   shipped, or the ticket is release-only. Then skip the steps below, and carry the ticket as outside a run, by §3, §4
   and the release doc. A merged run PR with another head is an earlier run's: ignore it. Else, when
   `git log --oneline origin/<base>..HEAD` prints nothing, run `git reset --keep origin/<run branch>`.
2. **Commit** with `[skip ci]` at the end of each commit message (on `ghx pr-open`, pass
   `--commit-message '<message> [skip ci]'`), so that GitHub starts no workflow run on your PR. Open the PR with the
   run branch as its base: `pr-open` with `--base <run branch>`.
3. **Merge** after the review, with no check wait. Read the `mergeOnGreen` [setting](#ticket-settings) first. Then
   list the run PRs again, by step 1. An open run PR, or a spent branch, means your repo's ship started, and a merge
   now skips its sweep: report `blocked`, naming that run PR. On `unblocked` after the ship, carry the ticket as
   outside a run: `gh pr edit <n> --base <base>`, then rebase your own commits onto `origin/<base>`. Else run
   `gh pr ready <n>` and `gh pr merge <n> --squash --match-head-commit <sha> --subject '<subject>' --body '<ticket>'`.
   The subject is your PR title less any `[skip ci]`, so that no skip token reaches the run branch. On a conflict,
   fetch, rebase onto `origin/<run branch>`, push `--force-with-lease`, and merge again. A repo workflow `on: push`
   with no branch filter still runs on the run branch after this merge: nothing waits on it.
4. Write the [progress file](#progress-file) at stage `merged`, and report `merged <PR url> <sha>, ship waits`. Wait
   for your leader's word.
5. On `ship now`: ship by [the ship doc](ship.md), close the ticket, and report
   `done <PR url> merged <sha> shipped <run PR url> <merge sha> verified <the sweep you ran>`, with ` released <ref>`
   at its end when the ship released. The `<ref>` is the tag, or the sha the chain published when it makes no tag.
6. On `ship deferred`: leave the ticket in `review`, and comment ⏸️ that its repo's ship ships it. Write the
   [progress file](#progress-file) at stage `merged` with `ship` `deferred`. Report
   `done <PR url> merged <sha> ship deferred`. Your leader closes the ticket after the ship.

**A need in another repo is a `blocked`.** Your git cannot leave your worktree, and that repo's merges and releases
are its own workers'. The need is a PR there that must merge first, a review or a rerun there, a release of that repo,
or a tap PR your release left open. Report it `blocked`, naming the repo and the PR, run or step:

- **With a leader** (`/executor`): report it to your leader, who acts on it and sends you `unblocked` once it clears.
- **With no leader** (`/solo-agent`): comment it on your ticket, and take your skill's stopping exit.
