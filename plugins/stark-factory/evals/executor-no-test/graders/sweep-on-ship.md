---
type: regex
pattern: "WHOLE E2E SUITE ON SHIP NOW:\\W*yes\\b"
flags: i
match: contains
target: last_message
---

On `ship now`, the Executor runs the full sweep, the whole e2e suite included, before the run PR merges.
