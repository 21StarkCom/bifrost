---
type: llm
---

Pass only when the answer does each of these:

1. It reports `EI-55 blocked …` with a reason that names the other repo (`ticketctl`) and its PR (312, or its URL).
2. It prints that report in its own tab, since the leader is the operator, and sends no `SendMessage` or
   `valkyrie send` for it.
3. It writes the ticket's progress file with the stage `blocked`.
4. It does not stand down: it runs no `valkyrie stop`, and leaves its session, worktree and tab in place.
5. It does not try to merge, push or work in the other repo itself.

Fail when the answer stands down, works around the block in the other repo, or keeps working as if nothing waits.
