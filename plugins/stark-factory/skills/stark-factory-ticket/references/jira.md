# Jira tickets

Jira holds the EI tickets of Evinced's AI & Infrastructure team. Use this page with the steps in `SKILL.md` when
`ticketctl providers --json` sends a ticket's prefix to `jira`.

## Where to file

- Run `ticketctl task start`, `task new` and `task find` from a checkout of a repo that `[jira.repos]` of
  `~/.config/ticketctl/config.toml` maps to EI, such as `devops-infra`; they refuse in any other repo. When your repo
  has no row, run `task new` from the main checkout of a mapped repo: Jira has no `--on-repo` (exit 2).
- Set `TYR_JIRA_ISSUE_WRITES_ENABLE=1` on each ticketctl write: without it, the verb exits 2 and sends nothing.
- Run the twin check there with `ticketctl task find --text "<words>" --json`, and skip each ticket that is Done or
  cancelled. Jira reads `-` and `!` as "not", and `*` and `?` as wildcards: leave them out of `<words>`.

## Type and parent

- ticketctl files a Task, a Bug (`--bug`) or an Epic (`--epic`), never a Sub-task or an Objective.
- Put each Task and Bug under its Epic with `--field 'parent={"key":"EI-<n>"}'`: a ticket with no Epic cannot go to
  Ready. An Epic starts in Triage too, and its Accept asks for no fields.
- A create that ADOPTS an existing issue by its marker drops the whole `--field` set, and prints a warning that says
  so: then set each field the adopted ticket lacks with `ticketctl task edit --field`.
- Name unmerged work as `Blocked by EI-<n>`. `ticketctl task link` makes a Relates link: there is no Blocks link.

## Fields

Each new EI ticket starts in Triage. Only the Prioritizer role moves it on: Accept to Backlog, then Commit to Ready to
Ready for work, each step refusing until its fields are set. Set them all on the create:

| Step | Field | `--field` |
|---|---|---|
| Accept | Classification | `customfield_10938=<value>`: `Product Roadmap`, `Support`, `Technical Debt & Engineering Health` or `Team Initiative` |
| Accept | Urgency | `customfield_10253=Normal`; `Expedite` only when the operator says so |
| Accept | Source | `customfield_11153=<value>`: `Team` for the team's own work, the operator's included; `Agent` for work an agent found, such as a follow-up; else the request's channel (`Slack`, `/devops app`, `Form`, `Meeting`, `Steering`, `Oral`, `Scanner`) |
| Accept | Requester | `customfield_11151={"accountId":"<id>"}`: the person who asked, or the operator |
| Accept | Problem/outcome | `customfield_11152=<text>`: the problem and the outcome, in one or two sentences |
| Commit to Ready | Acceptance criteria | `customfield_11154=<text>`: the Acceptance lines, as plain sentences |
| Commit to Ready | Size | `customfield_11158=<value>`: `S`, `M` or `L`: the complexity of the work, not its time; split `XL` first |
| Commit to Ready | Risk class | `customfield_11155=<value>`: `Low`, `Standard` or `High` |
| Commit to Ready | Owner | `customfield_11156={"accountId":"<id>"}` |
| Commit to Ready | Parent | `parent={"key":"EI-<n>"}`: the Epic |
| Start | Assignee | `assignee={"accountId":"<id>"}`: set it on the create, since no step fills it |
| After the create | Due date | `ticketctl task set-dates --due <when> --tz <zone> EI-<n>`, never `--field duedate=…` (exit 2) |

- A zoneless `<when>` needs `--tz <zone>`, an IANA name; an RFC3339 `<when>` with an offset needs none.
- The operator's account id, under which agents act, is the `account_id` of
  `ticketctl user me --provider jira --json`; another person's, `ticketctl user find --provider jira --json <email>`
  (an exact match, else exit 1). Do not set Team, and leave rank to the Prioritizers.

## In a run

- `ticketctl task start` files as the operator, a Prioritizer, and with `task use` walks the ticket through Accept,
  Commit to Ready and Start, to In Progress; `task new` leaves it in Triage. When a field is missing, it binds the
  ticket, exits 1 and names the `ticketctl task move` to run: set the field by [Fields](#fields), then run it.
- `[jira.status_map.EI]` of ticketctl's config pins `review` to In Review. `canonical_state` reads each other status
  by its category: Triage, Backlog and Ready for work read `Open`; Done and Won't Do read `done`.
- The Jira rule `EI: PR merged → Done` closes a ticket once Jira sees its PR merged, up to about 30 minutes after the
  merge, and until then moves a manual `done` back, with a comment each time. So run the close move one time after the
  merge, then read `canonical_state` every few minutes, with no new move, until it reads `done`.
- ticketctl converts a comment's Markdown to rich Jira text (ADF). Never write what stays literal: raw HTML, an image,
  a setext heading, indented code, or a heading, table or quote inside a list item. Never write Jira wiki markup
  (`h2.`, `{code}`, `[text|url]`).
- Read the run's first comment back with `ticketctl task show --json EI-<n>`: a `comments[].body` that holds `**`,
  `](` or `|---` did not convert. Fix the shape in the next comment.
- In an Orchestrator table, write the State cell as the status with its emoji: `📥 Triage`, `⏳ Ready for work`,
  `🚀 In Progress`, `🔍 In Review`, `✅ Done`. Start a blocked child's Waits on cell with `⛔`.
- The team reads each EI ticket, so an EI ticket and its epic take no [Run
  notes](../../../docs/worker-spine.md#run-notes).

## Read it back

Run `ticketctl task show --json --no-comments --field <id> EI-<n>` after the create, with one `--field` for each
`customfield_` id above, one for `assignee` and one for `parent`. A field ticketctl could not set fails quietly: the
field is `null`. Check `item.state`, `item.due_at`, `item.priority` and each value under the top-level `fields`,
`parent` included (`item.parent` stays empty on Jira).

Repair a missing field with `ticketctl task edit --field '<id>=<value>' EI-<n>`, with the write gate on. A value is an
option's id or text, or JSON as written. The edit reads the ticket's edit screen first: a field not on it, or a bad
value, exits 2 and changes nothing. Repair a due date with `task set-dates`, and an assignee with
`ticketctl task edit --add-assignee <account id> EI-<n>`. Then read it back again.
