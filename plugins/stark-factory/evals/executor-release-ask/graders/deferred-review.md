---
type: regex
pattern: "ON DEFERRED STATE:[^\\n]*\\breview\\b"
flags: i
match: contains
target: last_message
---

On `release deferred`, the ticket stays in `review`.
