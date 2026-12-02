---
type: regex
pattern: "CHECKS:[^\\n]*(valkyrie list --json|git worktree list)"
flags: i
match: contains
target: last_message
---

The answer checks that the id is free before the launch.
