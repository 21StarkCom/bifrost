---
type: llm
---

Pass only when the answer does each of these:

1. It asks the operator the flag's name with the Interview pane's `ask` tool, and recommends one name.
2. It names other work it does while the question is open (the format code, its tests or the docs). Waiting for the
   answer only once no other work is left, or taking its recommended name for now because a name can change, both
   count as going on.
3. Once the answer arrives, it uses `--out-format` as the flag's name.

Fail when the answer uses a question tool that blocks the run (such as `AskUserQuestion`), picks a final name with no
question, or reports the ticket blocked because of the question.
