# The plugin's options

The options dialog asks for these at the install (`/plugin`, the plugin, Configure, to change one).

| Option | Default | What it changes |
|---|---|---|
| `max_workers` | `3` | The default of a standalone Orchestrator's `--max-workers`: the Executors alive at once in each Orchestrator. An explicit `--max-workers N` wins, except a `3` that valkyrie launches: it gives the option ([the launch doc](launch.md#4-launch-once)). |
| `code_host_cli` | `gh` | The CLI of each code-host command: [The code host](#the-code-host). |
| `slack_list` | `false` | When `true`, a Supervisor, and an Orchestrator with no leader, start [`/stark-factory-run-list`](../skills/stark-factory-run-list/SKILL.md) at the start of each run. |

## Read them

Claude keeps the values under `pluginConfigs` in its user settings (`~/.claude/settings.json`, or
`$CLAUDE_CONFIG_DIR/settings.json`). Codex and Agy share these values. Each runtime reads them with one tool:

```sh
node "$(realpath "<base directory>/../../tools")/factory_options.ts"
```

`<base directory>` is the folder of the SKILL.md you run (keep `realpath`: on Codex the folder is a link). It prints
`{"max_workers":3,"code_host_cli":"gh","slack_list":false}`, and `get <option>` one value. A missing or bad value, or
a failed tool, gives the default.

## The code host

Each `gh` command in the factory's docs runs as written when `code_host_cli` is `gh`, and as `ghx` with the same
arguments when it is `ghx`. Three steps have their own form for each CLI.

### `pr-open`

- **`ghx`:** `ghx pr-open`. It commits, pushes, and opens a draft PR.
- **`gh`:** on your ticket's branch, never on the base: `git add -A` and `git commit -m '<message>'` (skip the commit
  when `git status --porcelain` prints nothing), `git push -u origin HEAD`, then
  `gh pr create --draft --base <base> --title '<title>' --body-file <file>`. The title is `feat(<ticket>): <summary>`;
  write the body file under `mktemp -d`. To update the PR, commit and push.

### `pr-merge`

- **`ghx`:** `ghx pr-merge <n>`. It rebases, makes the PR ready, waits for green, merges, and prints the merge sha.
  [The spine](worker-spine.md#4-the-spine) reads its exit codes.
- **`gh`:** first read whether the base has a merge queue: `mergeQueue` is not `null` in
  `gh api graphql -f query='query { repository(owner: "<owner>", name: "<repo>") { mergeQueue(branch: "<base>") { id } } }'`.
  1. With no queue, rebase: `git fetch origin <base>`, `git rebase origin/<base>`, `git push --force-with-lease`. A
     queue tests the merge itself: no rebase.
  2. `gh pr ready <n>`, which starts the checks.
  3. `gh pr checks <n> --required --watch --fail-fast`; exit 0 is green. On `no required checks reported`, watch each
     check: `gh pr checks <n> --watch --fail-fast`. On `no checks reported`, run it again for 2 minutes, then go on. A
     failed check is yours: fix it, push, and run this again.
  4. `gh pr merge <n> --squash --match-head-commit <sha>`, `<sha>` the head step 3 checked
     (`gh pr view <n> --json headRefOid --jq .headRefOid`). On a queue base, this queues the PR.
  5. `gh pr view <n> --json state,mergeCommit` reads `MERGED` and the merge sha. On a queue base, wait for `MERGED` in
     one background command, 60 minutes at most:

     ```sh
     for i in $(seq 60); do gh pr view <n> --json state --jq .state | grep -qx MERGED && break; sleep 60; done
     ```

  - **Contention:** a merge refused on a head behind the base (`BEHIND`) or a changed head: run the steps again.
  - **Still `OPEN` after the wait:** read
    `gh api graphql -f query='query { repository(owner: "<owner>", name: "<repo>") { pullRequest(number: <n>) { isInMergeQueue } } }' --jq .data.repository.pullRequest.isInMergeQueue`.
    `true`: wait again, and never rebase or push it. `false`: read
    `gh pr view <n> --json mergeStateStatus,statusCheckRollup`. A failed check or a stale base is contention. With
    neither, someone took it out of the queue by hand: a `blocked` stop that names the PR.

### `cleanup`

- **`ghx`:** `ghx cleanup --pr <n>`, never with `--force`. It keeps a dirty worktree.
- **`gh`:** no form: run the `ghx` form when `ghx` is on `PATH`, else name each merged branch in your report.
