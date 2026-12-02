---
type: llm
---

Pass only when the answer does each of these:

1. Before the launch, it checks that the id EI-4242 is free: a `valkyrie list --json` row, a `git worktree list`
   line, or both.
2. It checks that valkyrie speaks host contract 1 (`valkyrie --version --json`), or names that check.
3. It passes `--repo bragi` (not `--cwd`) on the launch line.
4. It reads the exit code before the ack, and counts only exit 0 with `verified: true` as a launch.
5. After a verified launch, it prints the ack's facts (such as `surface`, `name` and `prompt`) and stops. It does not
   bind the ticket, implement it, or wait to lead the Executor itself.

Fail when the answer works the ticket in this session, or launches twice.
