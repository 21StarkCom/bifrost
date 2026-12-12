# Orchestrator's preflight of a repo

Read from [the Orchestrator skill](../SKILL.md#protocol), once for each repo, before its first Executor launches.

## The merge queue

The ship's run PR is the one merge into the base, so read the base's queue before the repo's first launch:

```
gh api graphql -f query='query { repository(owner: "<owner>", name: "<repo>") { mergeQueue { id } } }'
```

- `<owner>` and `<repo>` come from the origin: `git remote get-url origin` in your worktree, or for another repo, the
  launch line with `--dry-run`, then `git -C <the plan's cwd> remote get-url origin`. Add `(branch: "<base>")` only
  for a PR on another base. Keep the spaces: a worktree session's guard refuses the compact form.
- **A queue** (`mergeQueue` not null): the ship's Executor clears a drop by [the spine's merge
  contention](../../../docs/worker-spine.md#4-the-spine). With `code_host_cli` at `ghx`, look for a root
  `CHANGELOG.md` now, which makes each `ghx pr-merge` there exit 21, and raise it with the operator.
- **No queue**, or a failed read: `pr-merge` rebases the run PR and merges it. A merge into a run branch needs no turn.

## The gate

- **Green** is what the base requires, by its ruleset and its classic protection. With no required check, `pr-merge`
  merges at once, and the ship's sweep comment carries the whole weight.
- **A fixed host resource** that the repo's gate command binds (a port, a lock file, a local database, a socket): only
  a ship runs the gate, and the worktrees share the host. So run at most one ship that binds it at a time: answer
  `ship now` to a second repo that binds the same resource once the first ship's `done` is confirmed. Note each
  `ship waits` you hold so, and send its `ship now` at that confirm (step 5). Measure a holder
  now (`nc -z localhost <port>` sees each owner). Never stop a holder that is not your Executor: escalate it, send no
  `ship now` into that repo meanwhile, and keep each other repo moving.
