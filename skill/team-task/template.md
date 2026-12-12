# Task

Use a verb and object for the summary. Example: `Keep the last seven daily backups`.
Repeat numbered rows as needed. Omit optional sections that do not apply.

```markdown
Title: <verb> <target>

> **In short:** <What changes and where.> <Which Epic check it satisfies.>

| Size | Epic | Objective |
|---|---|---|
| <S/M/L> | <key> | <key> |

## Why it matters
<Verified effect and source.> It is like <familiar case>.

## Where it stands
<What already works and how to see it.>

## What to do
1. <First action on a named object.>
2. <Next necessary action.>

## Done when
1. <Observable state, scope and limit.>

## How to check
1. <Read the state with this command or query.> <Exact passing output.>

## Not in this ticket
- <Side issue and key or reason.>

## Watch out
- Cause: <trap>. Fix: <action>.
- Undo: <how to restore production>.

For agents: read the attached <verified filename> first.
```

Example check for a test store with eight daily backups. Record dates
and content hashes before cleanup. Compare the remaining files with
that record. Only the seven newest backups remain. Each hash must match.
Run cleanup again in the test store. All seven files must stay unchanged.
Repeat with six backups. All six must stay unchanged.
