---
type: regex
pattern: "WORD TO EI-72:\\W*release now"
flags: i
match: contains
target: last_message
---

The Orchestrator answers `release now` to EI-72: it is bragi's last merge in the run.
