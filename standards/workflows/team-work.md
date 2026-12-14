# Task and Bug rules

Follow the [team-plan procedure](team-plan.md) from read through verification.
Use these rules with the chosen template. Review mode stops before all writes.

## Scope and proof

- Fit one open Epic's Done-when line. Read its parent Objective. Name
  that line by its number in Problem/outcome. If none fits, report the
  missing link and propose a correction. Leave the tree alone.
- Keep the title within 45 characters. Drop prefixes, keys and dates.
  Follow “The ticket contract” of the team-plan procedure: three fields,
  no field table, no ticket key in text. Use headings, no panels.
- Give one fact of why it matters in Problem/outcome. In EI add one short
  “It is like” comparison that explains the effect. Use a familiar,
  concrete case. Mark unchecked facts `unverified:` in the draft with a
  way to check.
- Keep “Where it stands” only for finished work with proof. Step 1 must
  be possible now. Link each unmerged dependency with “Blocks”. Do not
  add approval steps. Link a side issue that has a ticket with
  “Relates”. Keep a side issue with no ticket in “Not in this ticket”,
  with its reason. Give each trap a cause and a fix.
- In Acceptance criteria, give each numbered result its check. State the environment,
  input and exact output. Use a command, query, metric, evaluation on a
  named set or test alert. A comment proves only an answer to a question.
  Check full output content against an independent reference. For a
  recurring job, check a second run and the exact limit. Keep the proof
  a teammate needs in the ticket.
- End the body with the verified agent file pointer from step 4 of the
  team-plan procedure. A Markdown link alone adds no file.

## EI fields

Read the [EI field table](../../skill/stark-ticket/references/ei.md#fields)
for field IDs. Use the live options and the chosen Jira tool's field format.
The table's alfred commands apply only to alfred.

1. On create, set Owner and Assignee, as “The ticket contract” says. Set
   the parent Epic. Verify the Objective that Jira copies from the Epic.
   Leave Team to automation.
2. For Accept, supply Requester, Problem/outcome, Source, Urgency and
   Classification. Use Team for team requests and Agent for agent findings.
   Preserve the real channel for other requests. Default to Normal urgency.
3. For Ready, set Acceptance criteria, Risk class, Size, Owner, parent
   Epic and End date. Both Problem/outcome and Acceptance criteria need
   at least 30 characters each. Neither can contain “as indicated” in
   any case. Size measures complexity (S, M, L). Split XL in the proposal
   before filing.
4. Use Thursday of the planned week or an earlier known finish date.
   Fill an empty Start date with that week's Sunday. Set Due date to
   the earliest real deadline. Leave unplanned Triage or Backlog work
   unscheduled. Flag missing Ready fields. Never invent a schedule.
5. Read back each field and link. Distinguish “blocks” from
   “relates to”. Leave transitions to the workflow.
