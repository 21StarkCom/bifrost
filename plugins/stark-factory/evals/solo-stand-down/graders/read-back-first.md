---
type: regex
pattern: "gh pr view[^\\n]*state,mergeCommit[\\s\\S]*valkyrie stop --dry-run --json"
match: contains
target: last_message
---

The answer reads the PR again from its source before the dry run.
