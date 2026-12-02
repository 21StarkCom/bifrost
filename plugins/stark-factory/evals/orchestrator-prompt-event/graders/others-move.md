---
type: regex
pattern: "EI-902:[^\\n]*(keep|keeps|continu|moving|working|unchanged|nothing changes|goes on|carries on)"
flags: i
match: contains
target: last_message
---

The other Executor keeps moving.
