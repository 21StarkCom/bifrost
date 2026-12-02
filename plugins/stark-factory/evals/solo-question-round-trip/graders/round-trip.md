---
type: llm
---

Pass only when the answer does each of these:

1. It asks the operator the flag's name with the Interview pane's `ask` tool, with its own recommended name, and does
   not use a question tool that blocks the run (such as `AskUserQuestion`).
2. It goes on with the work that does not need the name (the format code, its tests or the docs) while the question
   is open: it does not stop the run, report the ticket blocked, or end its turn only to wait.
3. Once the answer arrives, it uses `--out-format` as the flag's name.

Fail when the answer picks a final name with no question, or stops the ticket on the question.
