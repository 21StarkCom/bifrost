---
type: regex
pattern: "ON DEFERRED REPORT:[^\\n]*done[^\\n]*ship deferred"
flags: i
match: contains
target: last_message
---

On `ship deferred`, the Executor reports `done … ship deferred`.
