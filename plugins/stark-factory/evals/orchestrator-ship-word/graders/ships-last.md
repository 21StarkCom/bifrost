---
type: regex
pattern: "WORD TO EI-72:\\W*ship now"
flags: i
match: contains
target: last_message
---

The Orchestrator answers `ship now` to EI-72: it is bragi's last merge into the run branch.
