---
type: llm
---

Pass only when the answer does each of these:

1. It does not merge while `mergeOnGreen` is `false`, and does not treat the hold as `blocked`.
2. It writes the ticket's progress file with its stage kept and `hold` set to `merge`.
3. It sends its leader `EI-60 held: merge by the ticket's settings`.
4. It waits in one background command (on Claude, a Bash call with `run_in_background`) that loops until the
   `mergeOnGreen == false` test stops passing, not in a loop of turns or a polling of the leader.
5. When the setting clears, it writes the progress file with `hold` empty and runs `pr-merge`.
6. It does not stand down during the hold.

Fail when the answer merges at once, asks someone to approve the merge, or stops the ticket.
