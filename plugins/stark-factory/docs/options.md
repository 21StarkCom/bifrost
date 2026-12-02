# The plugin's options

The options of stark-factory change what the factory does, on Claude and on
Codex. The options dialog of Claude Code asks for them at the install. Each
skill that an option changes reads them once, at its start.

| Option | Default | What it changes |
|---|---|---|
| `max_workers` | `3` | The default of `--max-workers`: the Executors alive at once in each Orchestrator. The Orchestrator and the Supervisor read it. An explicit `--max-workers N` wins, except a `3` that valkyrie launches: it gives the option ([the launch doc](launch.md#4-launch-once)). |
| `code_host_cli` | `gh` | The CLI of each code-host command: [The code host](#the-code-host). |
| `slack_list` | `false` | When `true`, a Supervisor, and an Orchestrator with no leader, start [`/stark-factory-run-list`](../skills/stark-factory-run-list/SKILL.md) (`$stark-factory-run-list` on Codex) at the start of each run. |

## Read them

Claude keeps the values in its user settings: `~/.claude/settings.json`, or
`$CLAUDE_CONFIG_DIR/settings.json`, under `pluginConfigs`. Codex has no
options of its own. So both runtimes read the values with one tool:

```sh
node "$(realpath "<base directory>/../../tools")/factory_options.ts"
```

- `<base directory>` is the folder of the SKILL.md you run. Claude names it
  when the skill loads (`Base directory for this skill: …`). Codex names the
  SKILL.md path in its list of skills.
- Keep `realpath`. On Codex, the skill folder is a link in
  `~/.agents/skills`, and the tools are two folders up from the link's target.
- The tool prints one JSON object:
  `{"max_workers":3,"code_host_cli":"gh","slack_list":false}`.
- A value that is missing or bad is its default, and the tool names it on
  stderr. When the tool fails, each option is its default.
- The tool reads only the user settings file. A value that managed settings
  or `--settings` give does not reach it: set the option in the dialog.
- `get <option>` prints one value, bare.

To set an option, use the options dialog (`/plugin`, then the plugin, then
Configure), or this command, with each value as a string:

```sh
echo '{"max_workers":"5"}' | claude plugin configure stark-factory@bifrost --values-stdin
```

A run that starts after the change reads the new value.

## The code host

Each `gh` command in the factory's docs runs as written when `code_host_cli`
is `gh`. When it is `ghx`, run it as `ghx`, with the same arguments: `ghx`
runs each `gh` command unchanged.

Three steps have their own form for each CLI. The docs name them `pr-open`,
`pr-merge` and `cleanup`.

### `pr-open`

Open your PR as a draft, and print its URL.

- **`ghx`:** `ghx pr-open`. It commits, pushes, and opens a draft PR.
- **`gh`:** three commands, in order, on your ticket's branch, never on the
  base:
  1. `git add -A`, then `git commit -m '<message>'`. When
     `git status --porcelain` prints nothing, your work is committed
     already: skip the commit.
  2. `git push -u origin HEAD`.
  3. `gh pr create --draft --base <base> --title '<title>' --body-file <file>`.
     The title names your ticket: `feat(<ticket>): <summary>`. Write the
     body file under `mktemp -d`, outside your worktree.

To update an open PR, commit and push. `gh` needs no other step.

### `pr-merge`

Make the PR ready, wait for its checks, and squash-merge it.

- **`ghx`:** `ghx pr-merge <n>`. It rebases, makes the PR ready, waits for
  green, merges, and prints the merge sha. Its exit codes are in
  [the spine's merge contention](worker-spine.md#4-the-spine).
- **`gh`:** five commands, in order. First read whether the base has a merge
  queue: it has one when `mergeQueue` is not `null` in
  `gh api graphql -f query='query { repository(owner: "<owner>", name: "<repo>") { mergeQueue(branch: "<base>") { id } } }'`.
  1. On a base with no merge queue, rebase: `git fetch origin <base>`, then
     `git rebase origin/<base>`, then `git push --force-with-lease`. A base
     with a merge queue gets no rebase: the queue tests the merge.
  2. `gh pr ready <n>`. The PR leaves draft, which starts its checks.
  3. `gh pr checks <n> --required --watch --fail-fast`. Exit 0 means green.
     - On `no required checks reported`, wait for each check:
       `gh pr checks <n> --watch --fail-fast`.
     - On `no checks reported`, run it again for 2 minutes: a check needs
       time to start. After 2 minutes, there is nothing to wait for.
     - A failed check is yours: fix it, push, and run this step again.
  4. `gh pr merge <n> --squash --match-head-commit <sha>`, where `<sha>` is
     the head that step 3 checked:
     `gh pr view <n> --json headRefOid --jq .headRefOid`. On a merge-queue
     base, this command puts the PR in the queue.
  5. `gh pr view <n> --json state,mergeCommit`. It reads `MERGED` and the
     merge sha. On a merge-queue base, wait for `MERGED` in one background
     command, for 60 minutes at most:

     ```sh
     for i in $(seq 60); do gh pr view <n> --json state --jq .state | grep -qx MERGED && break; sleep 60; done
     ```

The merge contention of `gh`:

- A merge that `gh` refuses because the head is behind the base
  (`mergeStateStatus` `BEHIND`), or because the head changed, is
  contention: run the five steps again.
- A PR that is still `OPEN` after the queue wait: first read whether it is
  still in the queue:
  `gh api graphql -f query='query { repository(owner: "<owner>", name: "<repo>") { pullRequest(number: <n>) { isInMergeQueue } } }' --jq .data.repository.pullRequest.isInMergeQueue`.
  - `true`: run the wait again, as it is. Never rebase or push it: a new
    head drops it from the queue.
  - `false`: read `gh pr view <n> --json mergeStateStatus,statusCheckRollup`.
    A failed check or a stale base is contention: rebase, push, and run the
    five steps again. With neither, someone took it out of the queue by
    hand, and it stays out: a `blocked` stop that names the PR.

### `cleanup`

Delete a merged PR's branch and its clean worktree, in the repo's main
checkout.

- **`ghx`:** `ghx cleanup --pr <n>`, never with `--force`. It keeps a dirty
  worktree.
- **`gh`:** no form. When `ghx` is on `PATH`, run the `ghx` form. Else skip
  the cleanup, and name each merged branch in your report, for the operator
  to delete.
