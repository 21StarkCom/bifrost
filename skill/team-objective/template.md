# Objective ticket

Title: the outcome as if it is true, 45 characters or fewer. Replace each
`<…>`. Leave out "The count" when the measure is not a sum. Keep it to one
screen: the commands go in "How to check".

```markdown
> **In short:** <In which days>, <the measure> <is at most | is at least> <target> per <unit>, against <baseline period>. <What the team does, or "No new work is needed">.

| Started | Ends | Type | Area |
|---|---|---|---|
| <date> | <date, 1 to 3 months later> | <Committed: KR1 and KR2 must both hit, or Aspirational: good at 70%> | <Area key> <name> |

## The count

Per <unit> = <the formula, each term named as its source names it> ÷ <the units counted>. Round <how>.

- Left out: <each thing the formula drops, and why, in a few words>.
- All else counts.

**Baseline:** <period>, <value>. **Target:** <≤ or ≥> <value>, as the average of the period.

## Key results

| Result | Period | Target | Now, on <date> | Status |
|---|---|---|---|---|
| **KR1** | <first day> to <last day> | <≤ or ≥ value> | <value> | <Status> |
| **KR2** | <first day> to <last day> | <≤ or ≥ value> | <value> | <Status> |

Status: On track when the days so far meet the target. At risk when they do not. Met or Missed after the check below.

**Done when**

- The check day is <end date>, or the first later day when each data source covers <last counted day>.
- On the check day, the assignee runs "How to check". <The Met condition>: Met. Else: Missed.
- The assignee writes the numbers and the commands in a comment on <this ticket>, sets the Status column, and moves the ticket to Done.
- Each Sunday before that, the assignee updates the Now and Status columns, and the date in the Now header. When a result is At risk, the assignee writes the cause in a comment.

## How to check

<The last day with complete data, and how to see that the data is complete.>

```bash
<one command per term, with the field it gives>
```

- <KR> = <the formula, with the command fields>.

---

For agents: read the attached `agent-context-<KEY>.md` first.
```

In Jira, make "In short" an info panel, "Done when" a success panel, each
Status a status lozenge (Met green, On track blue, At risk yellow, Missed
red), and "How to check" an expand.
