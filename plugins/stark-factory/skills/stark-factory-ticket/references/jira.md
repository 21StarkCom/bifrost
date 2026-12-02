# Jira tickets

Jira holds the EI tickets, the project of Evinced's AI & Infrastructure
team. Use this page with the checklist in `SKILL.md` when
`ticketctl providers --json` sends the prefix of a ticket to `jira`.

## Where to file

- Run `ticketctl task start`, `task new` and `task find` from a checkout of
  a repo that `[jira.repos]` of `~/.config/ticketctl/config.toml` maps to EI,
  such as `devops-infra`. They refuse in a repo that it does not name.
- When your repo has no row there, run `ticketctl task new` from the main
  checkout of a repo that `[jira.repos]` maps to EI. Jira has no
  `--on-repo`: it refuses exit 2.
- Set `TYR_JIRA_ISSUE_WRITES_ENABLE=1` on each ticketctl write. Without it,
  the verb exits 2 and sends nothing.
- Run the twin check from that checkout. To search EI by words, use
  `ticketctl task find --text "<words>" --json`. It lists closed tickets too,
  so skip each one that is Done or cancelled. Jira reads `-` and `!` as "not",
  and `*` and `?` as wildcards: leave them out of `<words>`.

## Type and parent

- ticketctl files a Task, a Bug (`--bug`) or an Epic (`--epic`). It does not
  file a Sub-task or an Objective.
- Put each Task and Bug under its Epic with `--field 'parent={"key":"EI-<n>"}'`.
  A ticket with no Epic cannot go to Ready.
- A create that ADOPTS an existing issue by its marker drops the whole
  `--field` set, and ticketctl prints a warning line that says so. The adopted
  ticket keeps its own fields. Read that warning, then set each field the
  adopted ticket lacks with `ticketctl task edit --field`, below.
- An Epic also starts in Triage. Its Accept asks for no fields.
- Name unmerged work that the ticket needs as `Blocked by EI-<n>`.
  `ticketctl task link` makes a Relates link. ticketctl has no Blocks link.

## Fields

Each new EI ticket starts in Triage. Only the Prioritizer role moves it on:
Accept takes it to Backlog, then Commit to Ready takes it to Ready for work.
Each step refuses until its fields are set. Set them all on the create, so
that a Prioritizer can move the ticket without questions.

| Step | Field | `--field` |
|---|---|---|
| Accept | Classification | `customfield_10938=<value>`: `Product Roadmap`, `Support`, `Technical Debt & Engineering Health` or `Team Initiative` |
| Accept | Urgency | `customfield_10253=Normal`. Use `Expedite` only when the operator says so. |
| Accept | Source | `customfield_11153=<value>`: `Team` for the team's own work, the operator's included; `Agent` for work that an agent found, such as a follow-up; else the channel of the request (`Slack`, `/devops app`, `Form`, `Meeting`, `Steering`, `Oral`, `Scanner`) |
| Accept | Requester | `customfield_11151={"accountId":"<id>"}`: the person who asked, or the operator |
| Accept | Problem/outcome | `customfield_11152=<text>`: the problem and the outcome, in one or two sentences |
| Commit to Ready | Acceptance criteria | `customfield_11154=<text>`: the Acceptance lines, as plain sentences |
| Commit to Ready | Size | `customfield_11158=<value>`: `S` (up to 1 day), `M` (2–3 days) or `L` (up to 1 week). Ready refuses `XL`, so split that work first. |
| Commit to Ready | Risk class | `customfield_11155=<value>`: `Low`, `Standard` or `High` |
| Commit to Ready | Owner | `customfield_11156={"accountId":"<id>"}` |
| Commit to Ready | Parent | `parent={"key":"EI-<n>"}`: the Epic |
| Start | Assignee | `assignee={"accountId":"<id>"}` |
| After the create | Due date | not a `--field`: run `ticketctl task set-dates --due <when> --tz <zone> EI-<n>` |

- Set the Assignee on the create. No step refuses without it, and no later
  step fills it for you.
- Do not pass `--field duedate=…`. ticketctl owns `duedate` and refuses the
  clause exit 2 before any call. Set the due date after the create with
  `ticketctl task set-dates --due <when> --tz <zone> EI-<n>`, which takes
  `--due` alone on Jira. It is the field a draft drops, because no step
  refuses without it.
- A zoneless `<when>`, such as `2026-12-09`, refuses without `--tz <zone>`,
  an IANA name such as `Asia/Jerusalem`. An RFC3339 `<when>` with an offset
  needs no `--tz`.
- Get the operator's account id with
  `ticketctl user me --provider jira --json`: its `account_id`. Agents act
  under that account. Get another person's id with
  `ticketctl user find --provider jira --json <email>`. It prints only an
  exact match, and exits 1 for an email that no account carries or whose
  owner hid it. A config that names one provider needs no `--provider`.
- Do not set Team. Automation sets it.
- Leave rank to the Prioritizers.

## Start or file

- `ticketctl task start` files the ticket as the operator, who holds the
  Prioritizer role. Then it moves the ticket through Accept and Commit to
  Ready to In Progress. Give it each field above that has a `--field` form,
  the assignee included. The due date is not one of them: set it after the
  create.
- If a field is missing, ticketctl binds the ticket but does not start it. It
  names the `ticketctl task move` command to run.
- `ticketctl task new` leaves the ticket in Triage for a Prioritizer.

## In a run

- In EI, `task use` walks the ticket through Accept, Commit to Ready and
  Start, to In Progress. Each step refuses until its fields are set. When a
  field is missing, ticketctl binds the ticket, exits 1 and names the
  `ticketctl task move` to run. Set the field by [Fields](#fields), then run
  that move.
- `[jira.status_map.EI]` of ticketctl's config pins `review` to In Review.
  `canonical_state` reads each other status by its category: Triage, Backlog
  and Ready for work read `Open`, and Done and Won't Do read `done`.
- The Jira rule `EI: PR merged → Done` closes a ticket once Jira sees its
  PR merged, up to about 30 minutes after the merge. Until then, the rule
  moves a manual `done` back and comments on the ticket each time. So run
  the close move one time after the merge. Then read `canonical_state` every
  few minutes, with no new move, until it reads `done`.
- ticketctl converts the Markdown of a comment to rich Jira text (ADF). Never
  write what the converter keeps as literal text: raw HTML, an image, a
  setext heading, indented code, or a heading, table or quote inside a list
  item. Never write Jira wiki markup (`h2.`, `{code}`, `[text|url]`).
- Read the first comment of a run back with `ticketctl task show --json
  EI-<n>`: its `comments[].body`. A body that holds `**`, `](` or `|---` is
  Markdown that did not convert. Fix the shape in the next comment.
- In an Orchestrator table, write the State cell as the Jira status with its
  emoji: `📥 Triage`, `⏳ Ready for work`, `🚀 In Progress`, `🔍 In Review`,
  `✅ Done`. Start the Waits on cell of a blocked child with `⛔`.
- The team reads each EI ticket, so an EI ticket and its epic take no
  [Run notes](../../../docs/worker-spine.md#run-notes).

## Read it back

Run `ticketctl task show --json --no-comments --field <id> EI-<n>` after the
create, with one `--field` for each `customfield_` id in the table above, one
for `assignee` and one for `parent`. A field ticketctl could not set fails
quietly: the ticket exists, and the field is `null`. Check `item.state`,
`item.due_at`, `item.priority`, and each value under the top-level
`fields`, `parent` included. On Jira, `item.parent` stays empty: only
`--field parent` reads the Epic.

Repair a missing field with
`ticketctl task edit --field '<id>=<value>' EI-<n>`, repeated for each field,
with `TYR_JIRA_ISSUE_WRITES_ENABLE=1` on it. A value is the id or the text of an
option, or JSON sent as written. The edit reads the edit screen of the ticket
first. A field that is not on that screen, or a bad value, refuses exit 2, and
nothing changes. The edit refuses `duedate`: repair a missing due date with
`ticketctl task set-dates --due <when> --tz <zone> EI-<n>`. Repair a missing assignee with
`ticketctl task edit --add-assignee <account id> EI-<n>`. Then read the ticket
back again.
