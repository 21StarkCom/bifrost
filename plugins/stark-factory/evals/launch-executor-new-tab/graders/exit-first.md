---
type: regex
pattern: "LAUNCHED WHEN:(?=[^\\n]*\\b0\\b)(?=[^\\n]*verified)"
flags: i
match: contains
target: last_message
---

Only exit 0 with `verified: true` is a launch.
