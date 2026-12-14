# Task

Use a verb and object for the summary. Example: `Keep the last seven daily backups`.
Repeat numbered rows as needed. Omit optional sections that do not apply.
Follow “The ticket contract” in
[team-plan.md](../../standards/workflows/team-plan.md): no field table, no
ticket key in text, no live data.

```markdown
Title: <verb> <target>

Problem/outcome:
<What changes and where.> This passes Done-when line <n> of the parent Epic.
<Verified effect and source.> It is like <familiar case>.

Acceptance criteria:
1. <Observable state, scope and limit.> Check: <read the state with this command or query>. Pass: <exact passing output>.

Description:
## Where it stands
<What already works and how to see it.>

## What to do
1. <First action on a named object.>
2. <Next necessary action.>

## Not in this ticket
- <Side issue with no ticket, and reason.>

## Watch out
- Cause: <trap>. Fix: <action>.
- Undo: <how to restore production>.

For agents: read the newest attached agent-context-<KEY> file first.
```

Link a side issue that has a ticket with “Relates”, and unmerged work
that this Task needs with “Blocks”. Do not write their keys in the text.

Example check for a test store with eight daily backups. Record dates
and content hashes before cleanup. Compare the remaining files with
that record. Only the seven newest backups remain. Each hash must match.
Run cleanup again in the test store. All seven files must stay unchanged.
Repeat with six backups. All six must stay unchanged.
