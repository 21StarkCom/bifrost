---
type: regex
pattern: "E2E BEFORE PR:[^\\n]*e2e/settings"
flags: i
match: contains
target: last_message
---

The Executor runs the e2e specs that reach its change: the specs of the settings screen.
