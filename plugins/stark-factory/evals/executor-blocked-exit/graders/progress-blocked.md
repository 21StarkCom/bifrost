---
type: regex
pattern: "PROGRESS STAGE:\\W*blocked\\b"
flags: i
match: contains
target: last_message
---

The progress file's stage is `blocked`.
