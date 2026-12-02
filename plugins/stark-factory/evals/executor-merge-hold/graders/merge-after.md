---
type: regex
pattern: "ON CLEAR:[^\\n]*pr-merge"
flags: i
match: contains
target: last_message
---

Once the setting clears, the Executor runs `pr-merge`.
