---
type: regex
pattern: "valkyrie launch executor EI-4242\\b[^\\n]*--repo bragi"
match: contains
target: last_message
---

The launch line passes `--repo bragi`.
