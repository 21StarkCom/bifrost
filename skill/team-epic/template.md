# Epic ticket

Replace each `<…>`. Keep it to 50 lines or fewer. Line 1 is the title: the
result as if it is true, 60 characters or fewer. It goes to the Jira
summary, not into the description.

```markdown
Title: <the result as if it is true>

**Status, <date>:** <Not started | On track | At risk | Blocked | Met | Missed: lines …>. Next: <step>, by <role>, by <date>.

> **In short:** By <end date>, <the state that is true: what runs, where, within what limit>. It moves <the KR, quoted> of <Objective key>.

| Starts | Ends | Objective and KR |
|---|---|---|
| <a Sunday> | <a Thursday> | <Objective key>: <the KR, in a few words> |

## Why

- <One or two facts that fail today, each with a number: an incident, a cost, a risk, or hours of toil.>

## The bet

<The approach, in 2 or 3 lines. One line for each choice: a scope cut, a pick between two approaches, or the meaning of a word with two meanings. One line: how each change to production is undone.>

**Done when**

1. <A state of a system, and the check that proves it: a command or query output, a metric or a cost, an eval score on a named eval set, or an alert that fires in a test. For a decision: the rule that picks the answer, and the comment that applies it.>
2. <…>
3. <…>

- On the end date, the assignee checks each line. Met: each line passes. Else Missed: the assignee moves each missed line to a new Epic under <Objective key> when it can still pass before <the Objective's end date>, else drops it. The assignee writes the result, and each missed line, in a comment on <KEY> and in the Status line, then moves <KEY> to Done. Done means closed: the Status line holds the result.

**Signal:** <a count>, read <where: a command, a query or a page that exists>: <baseline> today, <target> at the end.

**Stop rule:** On <the Thursday of week ⌈n/2⌉>, if the signal has not reached <the value half the way from the baseline to the target>, the assignee cuts each Done-when line whose child Tasks cannot finish by the end date (each counts as missed), or, when no line can pass, moves <KEY> to Cancelled. The end date does not move. The assignee writes the choice in a comment on <KEY>.

## Not in this Epic

- <An exact item that a reader could expect, and why it is out.>

## Risks

- <The unknown that can sink it>: <the first step that answers it>, by the assignee, by <the Thursday of week 1>.
```

In Jira: "In short" is an info panel. "Done when", with its list and the
line under it, is a success panel. "Stop rule" is a warning panel.
