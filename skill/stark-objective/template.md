# EI Objective ticket

The summary is the title: the outcome, as if it is true, in 45 characters
or fewer. The description is the Markdown below. Replace each `<…>`.
Leave out the table "Epics: the bets" when the Objective has no Epic.
When the measure is not a daily rate, write its unit in place of "a day"
and "per day". When the Key Results count different things, write one
Start line for each.

```markdown
> **In short:** <what changes, for whom, by when. One sentence.>

| Owner | Ends | Type | Area |
|---|---|---|---|
| <one person> | <end date, 1 to 3 months after the start> | <Committed: must hit 100%, or Aspirational: good at 70%> | EI-<n> <Area> |

## Why it matters

- <the problem today, with one number>
- <what happens if we do nothing>

## Key results

Start: <month>, <value> a day.

| Result | What we count, per day | Target | Now | Status |
|---|---|---|---|---|
| KR1 | <what we count, and when> | <value> | <value> | <Met, On track or At risk> |
| KR2 | <what we count, and when> | <value> | <value> | <Met, On track or At risk> |
| Pair | <what must not get worse> | <limit> | <value> | <under the limit, or over by how much> |

- The pair shows <what KR1 and KR2 leave out>.
- Each Sunday, <owner> updates the Now and Status columns.
- When a result is at risk, <owner> names the bet that will move it, at the Sunday update.

## Epics: the bets

| Epic | Moves | Owner |
|---|---|---|
| EI-<n> <the bet> | KR1 | <person> |

## Not in this Objective

- <what we leave out, and where it goes>

## How to check

- KR1: <one link or one command>
- KR2: <one link or one command>
- Pair: <one link or one command>

---

For agents: read the attached `agent-context-EI-<n>.md` first.
```

The Sunday update is the check-in. The shape follows decisions 0049 and
0050 in 21StarkCom/atlassian-management.
