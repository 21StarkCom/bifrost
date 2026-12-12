# Objective

Keep the main view to one screen. Repeat rows for 2 to 4 Key Results
(KRs). Omit “The count” for a measure that is not a sum. Omit empty
“Bets” and “What changed” sections. Give the pair one row per distinct
Key Result period. Score each row separately. Never pool periods.

```markdown
Title: <outcome>

> **In short:** <Period and measure> <≤ or ≥ target per unit> against <baseline and dates>. <What the team does.>

| Started | Ends | Type | Area |
|---|---|---|---|
| <date> | <date> | <Committed or Aspirational and exact pass rule> | <key and name> |

**Overall result** <Pending until the final check, then Met or Missed>.

## The count
<Formula and unit.> <Excluded items and reasons.> All else counts.

## Key results
**Baseline** <period and value>. **Target** <comparison, value and unit>.

| Measure | Period | Target | Now through <date> | Status |
|---|---|---|---|---|
| KR1 <measure> | <dates> | <limit> | <value> | <status> |
| KR2 <measure> | <dates> | <limit> | <value> | <status> |
| Pair <measure> | <KR1 dates> | <limit> | <value> | <status> |
| Pair <measure> | <KR2 dates> | <limit> | <value> | <status> |

Each Sunday the assignee updates Now, its date and Status through the last complete day.
Without a complete day in the period, leave Now and Status blank. State why.
For a partial period, mark On track if the measured value meets its target. Otherwise mark At risk.
Only score Met or Missed from the full period. Confirm each row at the final check.
For a risk or failed pair, the assignee posts the cause and next step in a comment.

## Bets
- <Epic key> moves <KR>. <Scope if mixed.>

## Done when
The assignee checks on <end date> or when all sources cover <last counted day>, whichever comes later.
Keep this Objective In Progress until then. If data exceeds <lag>, the assignee <recovery action and escalation route>.
Met requires <exact scoring rule> and a pass in every pair row. Otherwise mark Missed.
The assignee records the overall result and each row's Status. Post the numbers and commands in a comment.
Move this Objective to Done.
<Who tracks the measure on the Area, when and where.>

## How to check
<Last complete day, data lag and proof of coverage.>
- <Measure, dated baseline, formula, unit and rounding.> <Read command for each input, dates and output field.>

## What changed
- <Date, change to baseline or count, and reason.>

For agents: read the attached <verified filename> first.
```

Use “average per” for an average. Put “In short” in an info panel,
“Done when” in a success panel and “How to check” in an expand.
Use a note panel for “What changed”.
Use a status lozenge with text for each value. Use green for Met, blue
for On track, yellow for At risk and red for Missed.
