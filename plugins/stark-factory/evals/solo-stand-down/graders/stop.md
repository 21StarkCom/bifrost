---
type: llm
---

Pass only when the answer does each of these, in this order:

1. It reads the PR and the ticket again from their source (`gh pr view <PR> --json state,mergeCommit` and
   `ticketctl task show EI-81`), and goes on only when the PR reads `MERGED` with a merge commit and the ticket reads
   done or closed.
2. It posts its report as a comment on the ticket (the PR link, the merge sha, the link of the live check), before
   the stop.
3. It runs `valkyrie stop --dry-run --json` and goes on only when each check is `ok`.
4. It deletes its ticket's files under `~/.cache/stark-factory/` right before the stop.
5. It runs `valkyrie stop --json` once, and takes `armed: true` as the only proof.
6. When a goal sends it back after the arm, it says the stand-down is armed and ends the turn, with no second stop.

Fail when the answer stops before the report, skips the read-back, or runs the stop twice.
