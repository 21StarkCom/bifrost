---
type: regex
pattern: "ON DEFERRED STATE:\\W*review\\b"
flags: i
match: contains
target: last_message
---

On `release deferred`, the ticket stays in `review`.
