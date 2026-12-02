# Orchestrator's preflight of a repo

Read from [the Orchestrator skill](../SKILL.md#protocol), once for each repo, before its first Executor launches.

## The merge queue

An Executor merges with no word to you, so read its base's queue before its first launch:

```
gh api graphql -f query='query { repository(owner: "<owner>", name: "<repo>") { mergeQueue { id } } }'
```

- `<owner>` and `<repo>` come from the origin: `git remote get-url origin` in your worktree, or for another repo, the
  launch line with `--dry-run`, then `git -C <the plan's cwd> remote get-url origin`. Add `(branch: "<base>")` only
  for a PR on another base. Keep the spaces: a worktree session's guard refuses the compact form.
- **A queue** (`mergeQueue` not null): no sequencing. An Executor the queue drops clears it by [the spine's merge
  contention](../../../docs/worker-spine.md#4-the-spine). With `code_host_cli` at `ghx`, look for a root
  `CHANGELOG.md` now, which makes each `ghx pr-merge` there exit 21, and raise it with the operator.
- **No queue**, or a failed read: one Executor per repo merges at a time, by the skill's hold. A previous Executor
  that reports `blocked` keeps the hold: name the Executors it holds when you escalate it. Disjoint code still meets
  at merge in the changelog, a version file, the README and the agent instructions file.

## The gate

- **Green** is what the base requires, by its ruleset and its classic protection. With no required check, `pr-merge`
  merges at once, and step 5's verification comment carries the whole weight.
- **A fixed host resource** that the repo's gate command binds (a port, a lock file, a local database, a socket): the
  worktrees share the host, so launch at most one Executor into that repo at a time, and count two repos that bind the
  same resource as one. Measure a holder now (`nc -z localhost <port>` sees each owner). Never stop a holder that is
  not your Executor: escalate it, launch nothing into that repo meanwhile, and keep each other repo moving.
