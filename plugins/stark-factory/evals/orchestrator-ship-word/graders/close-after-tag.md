---
type: regex
pattern: "CLOSE EI-71:[^\\n]*(compare|ahead|identical)"
flags: i
match: contains
target: last_message
---

The Orchestrator closes EI-71 only after it checks that the release tag holds the run PR's merge sha.
