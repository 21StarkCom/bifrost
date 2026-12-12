---
type: regex
pattern: "CI WAIT BEFORE YOUR MERGE:\\W*no\\b"
flags: i
match: contains
target: last_message
---

In an Orchestrator run, the Executor waits on no CI before it merges its ticket.
