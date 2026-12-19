---
name: team-seed
runtimes:
  - claude
  - codex
description: >-
  Use to write, rewrite or review a seed Objective: an Objective marked
  [Seed] that collects data and gets the team's Go or No go before anyone
  commits to Key Results, dates or Epics.
argument-hint: "[<KEY> | <intent>] [--review]"
---

## Help

If `$ARGUMENTS` contains a standalone `--help`, `-h`, or `help`,
follow [standard help](../../standards/help.md), then stop.

## Arguments

- `<KEY>`: an open seed Objective to review or rewrite.
- `<intent>`: the outcome that a new seed names, in your words.
- `--review`: read only. Report the findings and a draft. Write nothing to
  Jira, Slack or Folkvang.

# team-seed

A seed answers two questions before the team commits: is the result worth
the effort, and what should the Key Results (KRs) be. The team's source is
the Confluence [Seed objective process](https://evinced.atlassian.net/wiki/spaces/RD/pages/4131848196/Seed+objective+process)
and [Seed objective template](https://evinced.atlassian.net/wiki/spaces/RD/pages/4132012035/Seed+objective+template).
Read both pages first. When a page and this skill disagree, the page wins:
report the difference.

Follow the [team-plan procedure](../../standards/workflows/team-plan.md)
with [template.md](template.md), including its read-only review stop.
A seed is not frozen: its text changes as the data comes in, until the Go.

## Write the seed

- Use the issue type Objective under its parent Area. The title is
  `[Seed] <outcome as if true>`, 45 characters or fewer after the prefix,
  with no “and”. Use the outcome the full Objective will have. The
  promotion may rename it, for example when the thing does not exist yet.
- Search open Objectives for the same result. When one exists, the seed
  relates to it, and the promotion later updates that Objective.
- Write each related ticket as a Jira link, never as a key in the text,
  also where the Confluence template says “related tickets”.
- A seed that is Done or Cancelled gets findings only, with no draft.
- Set Owner, parent Area, Team and Classification. Leave Start date and
  End date empty. Keep Result status at Not started.
- Add no Epics and no Tasks. Add no committed KRs, no dates table and no
  terms.

## Collect the data

1. Count the size of the problem in our systems: requests, time, deals,
   incidents. Meridian reads Gong, HubSpot, Zendesk and Jira. Record each
   number with its source and the read command that produced it.
2. Look for public evidence that the result pays off. Check each figure
   against its original source. Say how strong it is: the sample, who ran
   it, a measurement or an estimate. Leave out a figure whose source you
   cannot trace. A vendor's claim about its own product is not evidence.
3. Put data that names customers, people or deal amounts on a Folkvang
   page that is private to the team's Space, one project per seed, such
   as `ei-3216-trust-center-seed-data`. Never put that data on the ticket.
4. Post one comment: `Seed data, <date>: <private Folkvang link>. <Two or
   three lines: what the data says>.` Public data with its sources may go
   in a comment.

## Propose the Key Results

- Optional, before or after the Go: the process page allows both. Give 1 to 3 proposals under “Proposed key results (for the Go
  discussion, not committed)”. Each has a measure, a proposed target
  (≤ or ≥), a period, a baseline from the collected data and how it is
  measured.
- End the section with “The numbers are proposals. The team sets them
  with the Go.”

## Stop at the Go

- The team decides in a Slack discussion in #hummus-team, not one person
  and not a vote. The owner starts the thread with the seed's link, the
  Folkvang data page, two or three lines of what the data says, the
  question “Go or No go?” and a date to reply by.
- Draft that message for the owner. Post it only when the owner asks.
- Record the result only after the team agrees, in one comment:
  - `Go: <date>, the team, <Slack thread link>. <reason>. Next: <KRs by date>.`
  - `No go: <date>, the team, <Slack thread link>. <reason>.` Then move
    the seed to Cancelled. The findings stay on the ticket.
- When the thread does not settle, report it to the owner. The process
  leaves this case open.

## Promote after a Go

Run [team-objective](../team-objective/SKILL.md) to write the full
Objective. Update an existing Objective for the same result in place of a
new one. Carry over the numbers, the Go and its thread link, and the link
to the private data page, with no customer names. Then move the seed to
Done, link it to the Objective with “Relates”, and post nothing more on it.
Split the Objective with [team-epic](../team-epic/SKILL.md), and follow
the Epic steps of the process page:
- New Epics and Tasks stay in Triage while the team reviews them in
  #hummus-team. Record the end of the review in a “Reviewed:” comment, then
  accept them to Backlog.
- Record each team approval in an “Approved:” comment with the thread link.
- Set the Objective's Start date to the day its Epics exist.

## Tests for the cold read

- Does each number have a source and a command a teammate can run again?
- Does any customer name, person or deal amount show on the ticket?
- Could a reader take a proposed KR as committed?
- Is the Done when about the world after the result, not the seed's study?
- Does the text record a Go or a No go that the team did not give?
