# Bug

Example summary: `CSV import drops the last row`. Use the actual failure
as the first line. Use the evidence path instead of unsafe reproduction.
Follow “The ticket contract” in
[team-plan.md](../../standards/workflows/team-plan.md): no field table, no
ticket key in text, no live data.

```markdown
Title: <component> <failure>

Problem/outcome:
<Where and what broke.> <Exact safe error or no error.> This puts Done-when line <n> of the parent Epic at risk.
<Effect and evidence.> It is like <familiar case>.

Acceptance criteria:
1. <The failing case gives the expected result.> Check: <same input and check>. Pass: <correct output after; the bad output before>.
2. <The comparison case still works.> Check: <comparison input and check>. Pass: <exact passing output>.

Description:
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

## Not in this ticket
- <Side issue with no ticket, and reason.>

## Watch out
- Cause: <known trap>. Fix: <action>.
- Undo: <how to restore production>.

For agents: read the newest attached agent-context-<KEY> file first.
```

Link a side issue that has a ticket with “Relates”, and unmerged work
that this Bug needs with “Blocks”. Do not write their keys in the text.

Example checks for a CSV import that drops the last row without a final
newline. Import `A,red` and `B,blue` into a fresh test store for each case.
Query the destination store. Compare every field and the row count.

1. Without a final newline, the old build stores only `A,red`.
   The fix must store both input rows exactly once.
2. With a final newline, both builds must store both input rows exactly once.
