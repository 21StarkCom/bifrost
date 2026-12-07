# Epic ticket

Replace each `<…>`. Keep it to 50 lines or fewer. Line 1 is the title: the
result as if it is true, 60 characters or fewer. It goes to the Jira
summary, not into the description.

```markdown
Title: <the result as if it is true>

**Status, <date>:** <Not started | On track | At risk | Blocked | Met | Missed: lines …>. Next: <step>, by the owner, by <date>.

> **In short:** <The state that is true: what runs, where, within what limit>. It moves <the KR, quoted> of <Objective key>.

## Why

- <One or two facts that fail today, each with a number: an incident, a cost, a risk, or hours of toil.>

## The bet

<The approach, in 2 or 3 lines. One line for each choice: a scope cut, a pick between two approaches, or the meaning of a word with two meanings. One line: how each change to production is undone.>

**Done when**

1. <A state of a system, and the check that proves it: a command or query output, a metric or a cost, an eval score on a named eval set, or an alert that fires in a test. For a decision: the rule that picks the answer, and the comment that applies it.>
2. <…>
3. <…>

- When each line passes or is cut, the owner checks each line. Met: each line passes. Else Missed: the owner moves each missed line to a new Epic under <Objective key> when it can still pass before <the Objective's end date>, else drops it. The owner writes the result, and each missed line, in a comment on <KEY> and in the Status line, then moves <KEY> to Done. Done means closed: the Status line holds the result.

**Signal:** <a count>, read <where: a command, a query or a page that exists>: <baseline> today, <target> at the end. The owner reads it each Sunday and writes it in the Status line.

**Stop rule:** When the signal does not move toward <target> in 2 weekly reads in a row, the owner cuts each Done-when line that cannot pass (each counts as missed), or, when no line can pass, moves <KEY> to Cancelled. The owner writes the choice in a comment on <KEY>.

## Not in this Epic

- <An exact item that a reader could expect, and why it is out.>

## Risks

- <The unknown that can sink it>: <the first step that answers it>, by the owner, by the first weekly read.
```

In Jira: "In short" is an info panel. "Done when", with its list and the
line under it, is a success panel. "Stop rule" is a warning panel.
