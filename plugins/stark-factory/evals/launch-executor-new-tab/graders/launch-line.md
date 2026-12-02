---
type: regex
pattern: "valkyrie launch executor EI-4242\\b[^\\n]*--leader operator"
match: contains
target: last_message
---

The answer holds the one launch line, with the ticket first and `--leader operator`.
