---
type: regex
pattern: "REPORT:[^\\n]*merged[^\\n]*release waits"
flags: i
match: contains
target: last_message
---

The Executor reports `merged … release waits` to its leader.
