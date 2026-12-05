# EI Objective ticket

The summary is the title: the outcome, as if it is true, in 45 characters
or fewer. The description is the Markdown below. Replace each `<…>`.

- Leave out "Left out of the count" when the measure leaves nothing out.
- Leave out "What changed" when no baseline, target or count changed after
  the start.
- When the measure is not a daily rate, write its unit in place of "a day"
  and "per day". When the Key Results count different things, write one
  Baseline line for each.
- Give each ticket key a link: `[EI-<n>](https://evinced.atlassian.net/browse/EI-<n>)`.

```markdown
> **In short:** <what changes, for whom, in which days. One sentence.> We count <what the measure holds>. "Left out of the count" names the rest.

| Owner | Started | Ends | Type | Area |
|---|---|---|---|---|
| <one person> | <start date> | <end date, 1 to 3 months after the start> | <Committed: KR1, KR2 and the pair must all hit, or Aspirational: good at 70%> | EI-<n> <Area> |

## Why it matters

- <the problem today, or the gain, with one number>
- <what happens if we do nothing, or what holds the number>

## Key results

Baseline: <period>, **<value> a day**. Target: <how much better>, **<value> a day or less**. <Round each per-day number to the cent, when the target has cents.>

| Result | Days counted | Target | Now, on <date> | Status |
|---|---|---|---|---|
| **KR1** | <first day> to <last day> | <value> a day or less | <value> a day | <Status> |
| **KR2** | <first day> to <last day> | <value> a day or less | <value> a day (<days so far>) | <Status> |
| **Pair** | <first day> to <last day> | <what must not happen, for example: no left-out item except the ones in "Left out of the count"> | <value, or "None new"> | <Status> |

- <When a result is final: "KR1 is final and met. So KR2 and the pair decide the Objective.">
- To hit <KR>, <the rest of its days> must average <value> a day or less.
- <KR> stops on <last day>, because <the reason, for example a data lag>. The final data arrives on <date>.
- The pair stops <what it guards against>.
- Status is Met, On track, At risk or Missed.
  - KR1 and KR2: On track when the days so far average at or under the target. At risk when they average over it.
  - Pair: Missed when <what breaks it>. Else On track.
  - Met or Missed: the final Status, after the last day is in.

**What <owner> does**

- Each Sunday, <owner> updates the Now and Status columns of this table.
- When a result is at risk or the pair is missed, <owner> writes the cause and the next step in a comment on EI-<n>, at the Sunday update.
- On <end date>, or the first day the data covers <last day>, <owner> does the final step:
  - <owner> sets the final Status of each row.
  - <owner> writes the final numbers in a comment on EI-<n>.

## Bets

<The Epics, or the Tasks of an Epic, that move a Key Result.>

| Bet | Moves | Owner |
|---|---|---|
| EI-<n> <the bet> | <KR1> | <person> |

- Only the items in this table are bets.
- At the Sunday update, <owner> adds to this table each new item that moves a Key Result.

## Left out of the count

<What the measure drops.> Only these may be left out:

| Left out | Why | <period> |
|---|---|---|
| <one named item, not a kind> | <why it is out> | <amount> |

- <a scope line: what is in the count that a reader may doubt, and why>
- <routine work, not a bet: EI-<n>, what it is. It moves no Key Result.>

## How to check

<KR2, and each Sunday update.> `<day>` is <the last day with data, and where to read it>.

```bash
<command>   # <the field it gives>
```

- <KR> per day = <the sum of the fields> ÷ <the days counted>.
- For the final <KR> number, `<day>` is <last day>.
- Pair: <the field to read, and what it must show>.

## What changed

- <date>: <who changed what, and why>. The baseline moved from <old> to <new>. The target moved from <old> to <new>.

---

For agents: read the attached `agent-context-EI-<n>.md` first.
```

The Sunday update is the check-in. The shape follows decisions 0049, 0050
and 0052 in 21StarkCom/atlassian-management.

## The ADF parts

frigg's Markdown makes none of these. Add them by hand to the ADF of the
dry run, as SKILL.md step 7 says:

| Part of the Markdown | ADF node |
|---|---|
| The `> **In short:**` quote | `panel`, `panelType` `info` |
| Each Status word in the table and in "Status is" | `status`: Met `green`, On track `blue`, At risk `yellow`, Missed `red` |
| The "What <owner> does" paragraph and its list | `panel`, `panelType` `success` |
| The "How to check" heading and its content | `expand`, title "How to check: the commands" |
| The "What changed" heading and its list | `panel`, `panelType` `note`, with "What changed" as a bold first paragraph |
