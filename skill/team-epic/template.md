# Epic

Keep the ticket to one screen and at most 50 lines. Use a result for
the summary (60 characters or fewer). Omit empty sections.

```markdown
Title: <state of the system>

**Status, <date>** <state and signal>. **Next** The owner <action> by <date>.

> **In short:** <What works, where and within which limit.> This moves “<exact Key Result>” of <Objective key>.

## Why
- <Current fact, number and source.>

## The bet
<Approach and scope. Give each choice a line.>
**Undo** <How to reverse each production change.>

## Done when
1. <State and check that proves it.>
2. <State and check that proves it.>
3. <State and check that proves it.>

**At close** When all lines pass or are cut, the owner checks each line. All pass means Met. Any cut means Missed.
The owner records the result and missed lines in Status and a comment, then marks this Epic Done.
The owner moves a missed line to a new Epic under <Objective key> only if it can still meet both deadlines.
Use the new Key Result's deadline and the Objective's end date. Drop other missed lines.

**Signal** <Count> from <source> must go from <baseline> to <target>.
Each Sunday the owner records the value in Status.

**Stop rule** After two consecutive Sundays without progress toward <target>, the owner comments on the decision.
If no line has passed and none can pass, the owner cancels this Epic. Otherwise the owner cuts only impossible lines.

## Not in this Epic
- <Item and reason.>

## Risks
- <Unknown.> The owner <first action> by <first weekly read>.
```

Use 3 to 5 checks. Put “In short” in an info panel, “Done when” through
“At close” in a success panel and “Stop rule” in a warning panel.
Use Not started, On track, At risk, Blocked, Met or Missed for Status.
