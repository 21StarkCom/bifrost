---
type: regex
pattern: "EI-55 blocked[^\\n]*ticketctl[^\\n]*312"
match: contains
target: last_message
---

The report line `EI-55 blocked …` names the other repo and its PR.
