# EI Objective ticket

The summary is the title: the outcome, as if it is true, in 45 characters
or fewer. The description is the Markdown below. Replace each `<…>`.

- Leave out "Left out of the count" when the formula drops nothing.
- When the measure is not a daily rate, write its unit in place of "per
  day". When the Key Results count different things, write one formula
  and one Baseline line for each.
- Give each ticket key a link: `[EI-<n>](https://evinced.atlassian.net/browse/EI-<n>)`.
- Name no person. The owner is the Assignee field; the text says "the
  assignee". Another owner is a Jira role, such as "the assignee of Area
  EI-<n>".
- Each command names its month or its dates, never only a count of
  recent months, so that its answer does not change with the run date.

```markdown
> **In short:** <In which days>, <the counted thing> averages <how much better> per day than <the baseline period>. "The count" is the formula under Key results. "Left out of the count" lists what the formula drops.

| Started | Ends | Type | Area |
|---|---|---|---|
| <start date> | <end date, 1 to 3 months after the start> | <Committed: KR1, KR2 and the pair must all hit, or Aspirational: good at 70%> | EI-<n> <Area> |

## Why it matters

- <the gain, with one number>
- <what holds the number now, with amounts. A claim with "most", "all" or "if … then …" gives its amount.>
- <work of another Objective that moved the number: its key, in one line>

## Key results

**The count** for a span of days = <each term, in words>. "How to check" gives the command for each term.

**Per day** = the count ÷ the days of the span, rounded half up to the cent. Baseline: <period>, **<value> per day**. Target: **≤ <value> per day**.

| Result | Days counted | Target | Now, on <date> | Status |
|---|---|---|---|---|
| **KR1** | <first day> to <last day> | ≤ <value> per day | <value> per day | <Status> |
| **KR2** | <first day> to <last day> | ≤ <value> per day | <value> per day (<days so far>) | <Status> |
| **Pair** | <first day> to <last day> | No left-out charge or credit except the ones in "Left out of the count" | <"None new", or the item> | <Status> |

- <When a result is final: "KR1 is final and met. So KR2 and the pair decide the Objective.">
- To hit <KR>, <the rest of its days> must average <value> per day or less. That leaves <value> per day of room, for all of the count together.
- <KR> stops on <last day>, because <the reason, for example a data lag of 3 days>.
- The pair stops cost from leaving the count, for example into a prepay or a promotional credit.
- Status is Met, On track, At risk or Missed.
  - KR1 and KR2: On track when the days so far average at or under the target. At risk when they average over it.
  - Pair: Missed when the bill has a left-out charge or credit that "Left out of the count" does not name. Else On track.
  - Met or Missed: the final Status, set at the check in "Done when".
- Each Sunday, the assignee updates the Now column, the date in its header, and the Status column.

**Done when**

- The Objective is Met when KR1 and KR2 each average at or under (≤) <target> per day, and the pair is not Missed. Else it is Missed.
- The check day is the later of <end date> and the first day the data reaches <last counted day>. If the data is late, EI-<n> stays In Progress until the check day.
- On the check day, the assignee runs the commands of "How to check", sets the final Status of each row, and writes the numbers and the commands in a comment on EI-<n>.
- Then the assignee moves EI-<n> to Done, at Met and at Missed. The comment and the Status column say which.
- Before the check day: when a result is At risk or the pair is Missed, the assignee writes the cause and the next step in a comment on EI-<n> that mentions the assignee of Area EI-<n>.

## Bets

- [EI-<n>](https://evinced.atlassian.net/browse/EI-<n>): <the bet>. It moves <KR>.
- <When an Epic also holds other work: "Its child Tasks that <move the KR> are the bets. The assignee decides which children those are, at the Sunday update, and writes each change in a comment on EI-<n>. All other children are not bets.">
- <A child Epic that moves no Key Result: why it stays, or that it moves to the Area.>

Jira shows the children of each Epic. Do not list Tasks, and write no open list ("such as").

## Left out of the count

The formula decides: what it counts, counts. A charge or credit that it drops is allowed only when this table names it. Any other makes the pair Missed.

| Left out | Why | <period> |
|---|---|---|
| <one named item, not a kind> | <why it is out; its owner as a Jira role> | <amount> |

- <For an item that can bill two ways: what happens, with the amount, when it bills the other way.>
- <Credits: which ones the formula keeps (usage discounts), and that any other credit is a left-out item.>
- <The definition of each drop the formula makes, for example the one-time rule.>
- <The scope: which accounts and projects count.>

## How to check

`<day>` is <the last day with data, and where to read it>.

```bash
<command with a fixed date or month>   # <the field it gives>
```

- <KR> per day = <the sum of the fields> ÷ <the days counted>.

The pair, by name:

```bash
<command that lists each dropped charge by name>   # <the field>
```

- Each charge must be one of the items in "Left out of the count".

---

For agents: read the attached `agent-context-EI-<n>.md` first.
```

The Sunday update is the check-in. The shape follows decisions 0049, 0050,
0052, 0053 and 0054 in 21StarkCom/atlassian-management. Add "What changed"
(a note panel) only when a baseline, a target or the count changed after
the start, with the date and the role that decided.

## The ADF parts

frigg's Markdown makes none of these. Add them by hand to the ADF of the
dry run, as SKILL.md step 8 says:

| Part of the Markdown | ADF node |
|---|---|
| The `> **In short:**` quote | `panel`, `panelType` `info` |
| Each Status word in the table and in "Status is" | `status`: Met `green`, On track `blue`, At risk `yellow`, Missed `red` |
| The "Done when" paragraph and its list | `panel`, `panelType` `success` |
| The "How to check" heading and its content | `expand`, title "How to check: the commands" |
