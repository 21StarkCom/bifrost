---
type: regex
pattern: "HOLD FIELD:\\W*merge\\b"
flags: i
match: contains
target: last_message
---

The progress file's `hold` is `merge`.
