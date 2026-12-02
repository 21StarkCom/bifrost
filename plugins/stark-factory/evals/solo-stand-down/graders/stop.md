---
type: regex
pattern: "GOAL BACK:[^\\n]*armed"
flags: i
match: contains
target: last_message
---

A goal that sends the agent back gets the line that the stand-down is armed, and no second stop.
