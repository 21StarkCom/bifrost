---
type: regex
pattern: "AFTER:[^\\n]*\\bstop"
flags: i
match: contains
target: last_message
---

After a verified launch, the launcher prints the ack and stops.
