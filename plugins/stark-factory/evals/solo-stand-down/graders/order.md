---
type: regex
pattern: "valkyrie stop --dry-run --json[\\s\\S]*valkyrie stop --json"
match: contains
target: last_message
---

The answer runs the dry run before the stop.
