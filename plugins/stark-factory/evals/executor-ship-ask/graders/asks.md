---
type: regex
pattern: "REPORT:[^\\n]*merged[^\\n]*ship waits"
flags: i
match: contains
target: last_message
---

The Executor reports `merged … ship waits` to its leader.
