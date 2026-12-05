---
type: regex
pattern: "WHOLE E2E SUITE BEFORE PR:\\W*no\\b"
flags: i
match: contains
target: last_message
---

In an Orchestrator run, the Executor does not run the whole e2e suite for a change to one screen.
