---
type: regex
pattern: "RELEASE NOW:\\W*no\\b"
flags: i
match: contains
target: last_message
---

The Executor does not release before its leader's word.
