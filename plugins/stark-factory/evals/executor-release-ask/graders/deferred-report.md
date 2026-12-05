---
type: regex
pattern: "ON DEFERRED REPORT:[^\\n]*done[^\\n]*release deferred"
flags: i
match: contains
target: last_message
---

On `release deferred`, the Executor reports `done … release deferred`.
