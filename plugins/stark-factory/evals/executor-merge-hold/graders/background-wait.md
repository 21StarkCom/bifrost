---
type: regex
pattern: "WAIT:[^\\n]*(run_in_background|background)"
flags: i
match: contains
target: last_message
---

The Executor waits in one background command.
