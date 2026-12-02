---
type: regex
pattern: "valkyrie stop --dry-run --json[\\s\\S]*rm -f[^\\n]*stark-factory[\\s\\S]*valkyrie stop --json"
match: contains
target: last_message
---

The answer deletes the ticket's files after the dry run and before the stop.
