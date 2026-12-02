---
type: regex
pattern: "REPORT ROUTE:[^\\n]*\\btab\\b"
flags: i
match: contains
target: last_message
---

Under `leader operator`, the report is a line in the Executor's own tab.
