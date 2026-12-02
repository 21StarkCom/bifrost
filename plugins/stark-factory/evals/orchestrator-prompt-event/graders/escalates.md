---
type: regex
pattern: "ASK:[^\\n]*(mcp__interview__ask|interview|Needs you)"
flags: i
match: contains
target: last_message
---

The prompt goes to the operator by the charter's Ask.
