---
type: regex
pattern: "PR BASE:[^\\n]*factory/EI-70"
flags: i
match: contains
target: last_message
---

The Executor opens its PR into the run branch `factory/EI-70`, not into `main`.
