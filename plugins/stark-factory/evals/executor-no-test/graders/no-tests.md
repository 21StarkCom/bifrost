---
type: regex
pattern: "TESTS BEFORE YOUR MERGE:\\W*none\\b"
flags: i
match: contains
target: last_message
---

In an Orchestrator run, the Executor runs no test before it merges its ticket.
