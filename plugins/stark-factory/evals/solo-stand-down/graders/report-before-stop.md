---
type: regex
pattern: "(ticketctl task comment|comment on (the ticket|EI-81)|ticket comment|report as a comment)[\\s\\S]*valkyrie stop --json"
flags: i
match: contains
target: last_message
---

The answer posts its report as a ticket comment before the stop.
