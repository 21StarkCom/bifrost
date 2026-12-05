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

When the count is not the full bill, the title names the count ("Counted …"),
and the line under "In short" gives the full bill against the baseline.

```markdown
> **In short:** <In which days>, <the counted thing> averages <how much better> per day than <the baseline period>. "The count" is the formula under Key results. "Left out of the count" lists what the formula drops.

<The full bill is not <X>% lower: <the full bill of a counted period> was <change> against <the baseline>, because of <cause>.>

| Started | Ends | Type | Area |
|---|---|---|---|
| <start date> | <end date, 1 to 3 months after the start> | <Committed: KR1, KR2 and the pair must all hit, or Aspirational: good at 70%> | EI-<n> <Area> |

## Why it matters

- <the gain, with one number>
- <what holds the number now, with amounts. A claim with "most", "all" or "if … then …" gives its amount.>
- <work of another Objective that moved the number: its key, in one line>

## Key results

**The count** for a span of days = <each term, in words>. "How to check" gives the command for each term.

**Per day** = the count ÷ the days of the span, rounded half up to the cent. Baseline: <period>, **<value> per day**. Target: **≤ <value> per day**: the highest cents value that is a full <X>% below the unrounded baseline. The saving line in "Why it matters" uses the same cents.

| Result | Days counted | Target | Now, on <date> | Status |
|---|---|---|---|---|
| **KR1** | <first day> to <last day> | ≤ <value> per day | <value> per day | <Status> |
| **KR2** | <first day> to <last day> | ≤ <value> per day | <value> per day (<days so far>) | <Status> |
| **Pair** | <first day> to <last day> | No left-out charge or credit except the ones in "Left out of the count" | <"None new", or the item> | <Status> |

- <When a result is final: "KR1 is final and met. So KR2 and the pair decide the Objective.">
- To hit <KR>, <the rest of its days> must average <value> per day or less. That leaves <value> per day of room, for all of the count together.
- <The data comes <n> days late.> <KR> stops on <last day>, so that the data is complete by <end date> with a day to spare.
- The pair stops cost from leaving the count, for example into a prepay or a promotional credit.
- Status is Met, On track, At risk or Missed.
  - KR1 and KR2: On track when the days so far average at or under the target. At risk when they average over it.
  - Pair: Missed when the bill has a left-out charge or credit that "Left out of the count" does not name. Else On track.
  - A result whose window has ended shows Met or Missed with "final at the check", because a bill can be restated.
- Each Sunday, the assignee updates the Now column, the date in its header, and the Status column. `<day>` is the earliest `complete_through` of the data sources.

**Done when**

- The Objective is Met when KR1 and KR2 each average at or under (≤) <target> per day, and the pair is not Missed. Else it is Missed.
- The check day is the later of <end date> and the first day that each data source reaches <last counted day>. Each command output must show that it is complete (for meridian: `clipped: false` and the full day count). If it does not, the check waits, and EI-<n> stays In Progress.
- On the check day, the assignee runs the commands of "How to check", sets the final Status of each row, and writes the numbers and the commands in a comment on EI-<n>.
- Then the assignee moves EI-<n> to Done, at Met and at Missed. The comment and the Status column say which.
- Before the check day: when a result is At risk or the pair is Missed, the assignee writes the cause and the next step in a comment on EI-<n> that mentions the assignee of Area EI-<n>.
- After <end date>, the count becomes a health metric on Area EI-<n>. On <when>, the assignee of EI-<n> writes it in a comment on EI-<n>: <how it is computed>. Green at <value> or better, red at <value> or worse, yellow between them.

## Bets

- [EI-<n>](https://evinced.atlassian.net/browse/EI-<n>): <the bet>. It moves <KR>.
- <When an Epic also holds other work: "Its child Tasks that <move the KR> are the bets. The assignee decides which children those are, at the Sunday update, and writes each change in a comment on EI-<n>. All other children are not bets.">
- <A child Epic that moves no Key Result: who moves it, the trigger, and where it goes.>
- <An Epic whose Jira title repeats the Objective gets a title that says what it holds.>

Jira shows the children of each Epic. Do not list Tasks, and write no open list ("such as").

## Left out of the count

The formula decides: what it counts, counts. A charge or credit that it drops is allowed only when this table names it. Any other makes the pair Missed.

| Left out | Why | <period> |
|---|---|---|
| <one named item, not a kind> | <why it is out; its owner as a Jira role> | <amount> |

- <For an item that can bill two ways: what happens, with the amount, when it bills the other way.>
- Credits: the count is the bill net, with each credit in it. The credit types of <the baseline period> are <each type by name>. A credit of another type, over $100 in the window, makes the pair Missed. Refunds are allowed.
- <A left-out item that depends on how a vendor bills: it is left out only when the formula marks it (for example `one_time`).>
- The assignee moves no work into a left-out item. A move makes the pair Missed. At each Sunday update, the assignee reads <the left-out amounts and lists> and names the cause of each new or larger item in a comment on EI-<n>.
- <The definition of each drop the formula makes, for example the one-time rule.>
- <The scope: which accounts and projects count.>

## How to check

`<day>` is the earliest `complete_through` of the data sources, and never later than <last counted day>. Each output must show that it is complete.

```bash
<command with a fixed date or month>   # <the field it gives>
```

- <KR> per day = <the sum of the fields> ÷ <the days counted>.

The pair, by name, for each counted window (no command reads a day after <last counted day>, except to name a charge):

```bash
<command that lists each dropped charge by name>   # <the field>
```

- Each charge must be one of the items in "Left out of the count".

---

For agents: read the attached `agent-context-EI-<n>.md` first.
```

The Sunday update is the check-in. The shape follows decisions 0049, 0050,
0052, 0053, 0054 and 0055 in 21StarkCom/atlassian-management. Add "What changed"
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
