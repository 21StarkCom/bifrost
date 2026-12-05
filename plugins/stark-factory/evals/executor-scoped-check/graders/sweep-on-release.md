---
type: regex
pattern: "WHOLE E2E SUITE ON RELEASE NOW:\\W*yes\\b"
flags: i
match: contains
target: last_message
---

On `release now`, the Executor runs the full sweep, the whole e2e suite included, before the release publishes.
