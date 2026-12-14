# Epic

Keep the three fields together to one screen and at most 50 lines. Use a
result for the summary (60 characters or fewer). Omit empty sections.
Follow "The ticket contract" in
[team-plan.md](../../standards/workflows/team-plan.md): no field table, no
ticket key in text, no live data.

```markdown
Title: <state of the system>

Problem/outcome:
<What works, where and within which limit.> This moves KR<n> of the parent Objective.
- <Current fact, number and source.>

Acceptance criteria:
1. <State.> Check: <command, query, metric, cost, eval or alert, and what passes>.
2. <State.> Check: <command, query, metric, cost, eval or alert, and what passes>.
3. <State.> Check: <command, query, metric, cost, eval or alert, and what passes>.

Description:
## The bet
<Approach and scope. Give each choice a line.>
**Undo** <How to reverse each production change.>

## Signal and stop
**Signal** <Count> from <source> must go from <baseline> to <target>.
Each Sunday the owner posts the value in the Sunday read and sets Result status.

**Stop rule** After two consecutive Sunday reads without progress toward <target>, the owner comments on the decision.
If no line has passed and none can pass, the owner cancels this Epic. Otherwise the owner cuts only impossible lines.

## At close
The owner checks each line against evidence for the period of KR<n>. A late first pass counts as a cut.
All lines passed in that period means Met. Any cut means Missed.
The owner posts the result and the missed lines in a closing comment, sets Result status, then marks this Epic Done.
Move a missed line only if it advances an open Key Result within both its period and the Objective period.
The owner puts eligible lines in a new Epic under the parent Objective, links it with "Work item split", and drops the rest.

## Not in this Epic
- <Item with no ticket, and reason.>

## Risks
- <Unknown.> The owner <first action> by <first weekly read>.
```

Use 3 to 5 checks. When the Epic moves no Key Result (decision 0061 of
EI), write "Moves no Key Result." in place of the KR sentence.

Put "Signal and stop" in a warning panel and "At close" in a success
panel. Write a side issue that has a ticket as a "Relates" link, and a
blocker as a "Blocks" link, not as a line.
