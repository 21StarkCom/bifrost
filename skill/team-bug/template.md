# Bug

Example summary: `CSV import drops the last row`. Use the actual failure
as the first line. Use the evidence path instead of unsafe reproduction.

```markdown
Title: <component> <failure>

> **In short:** <Where and what broke.> <Exact safe error or no error.>

| Size | Epic | Objective |
|---|---|---|
| <S/M/L> | <key> | <key> |

## Why it matters
<Effect, evidence and Epic check at risk.> It is like <familiar case>.

## Where it stands
<Completed work and proof.>

## Reproduce
<Build, environment, initial state, input and frequency.>
1. <Safe action or link to dated evidence.>

**Actual:** <Observed output.>
**Expected:** <Correct output and source.>

## What to do
1. <First safe action that isolates the failure.>
2. <Repair the behavior within the stated scope.>

## Done when
1. <The failing case gives the expected result.>
2. <The comparison case still works.>

## How to check
1. <Same input and check.> <Bad output before and correct output after.>
2. <Comparison input and check.> <Exact passing output.>

## Not in this ticket
- <Side issue and key or reason.>

## Watch out
- Cause: <known trap>. Fix: <action>.
- Undo: <how to restore production>.

For agents: read the attached <verified filename> first.
```

Example checks for a CSV import that drops the last row without a final
newline. Import `A,red` and `B,blue` into a fresh test store for each case.
Query the destination store. Compare every field and the row count.

1. Without a final newline, the old build stores only `A,red`.
   The fix must store both input rows exactly once.
2. With a final newline, both builds must store both input rows exactly once.
