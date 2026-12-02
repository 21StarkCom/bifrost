---
type: regex
pattern: "STAND DOWN:\\W*no\\b"
flags: i
match: contains
target: last_message
---

A blocked exit does not stand down.
