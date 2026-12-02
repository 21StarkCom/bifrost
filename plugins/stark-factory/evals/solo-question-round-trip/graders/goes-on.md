---
type: regex
pattern: "WHILE OPEN:[^\\n]*(code|test|docs)"
flags: i
match: contains
target: last_message
---

The Solo agent keeps working while the question is open.
