# Objective

Keep the main view to one screen. Repeat rows for 2 to 4 Key Results
(KRs). Omit “The count” for a measure that is not a sum. Give the pair
one row per distinct Key Result period. Score each row separately.
Never pool periods. Follow “The ticket contract” in
[team-plan.md](../../standards/workflows/team-plan.md): no field table, no
ticket key in text, no live data.

```markdown
Title: <outcome>

> **In short:** <Period and measure> <≤ or ≥ target per unit> against <baseline and dates>. <What the team does.>

**Type** <Committed or Aspirational and exact pass rule>.

## The count
<Formula and unit.> <Excluded items and reasons.> All else counts.

## Key results
**Baseline** <period and value>. **Target** <comparison, value and unit>.

| Measure | Period | Target |
|---|---|---|
| KR1 <measure> | <dates> | <limit> |
| KR2 <measure> | <dates> | <limit> |
| Pair <measure> | <KR1 dates> | <limit> |
| Pair <measure> | <KR2 dates> | <limit> |

Each Sunday the owner posts a Sunday read: Now and Status for each row, through the last complete day.
The owner sets Result status to the worst row status.
Without a complete day in the period, leave Now and Status out of that row. State why.
For a partial period, mark On track if the measured value meets its target. Otherwise mark At risk.
Only score Met or Missed from the full period. Confirm each row at the final check.
For a risk or failed pair, the owner posts the cause and next step in a comment.

## Done when
The owner checks on <end date> or when all sources cover <last counted day>, whichever comes later.
Keep this Objective In Progress until then. If data exceeds <lag>, the owner <recovery action and escalation route>.
Met requires <exact scoring rule> and a pass in every pair row. Otherwise mark Missed.
The owner posts each row's final Status, the numbers and the commands in a closing comment.
The owner sets Result status to Met or Missed and moves this Objective to Done.
<Who tracks the measure on the Area, when and where.>

## How to check
<Last complete day, data lag and proof of coverage.>
- <Measure, dated baseline, formula, unit and rounding.> <Read command for each input, dates and output field.>

For agents: read the newest attached agent-context-<KEY> file first.
```

Use “average per” for an average. Put “In short” in an info panel,
“Done when” in a success panel and “How to check” in an expand.
In the Sunday read, use a status lozenge with text for each value. Use
green for Met, blue for On track, yellow for At risk and red for Missed.
The child Epics show in Jira's hierarchy. Each one names the KR it moves.
