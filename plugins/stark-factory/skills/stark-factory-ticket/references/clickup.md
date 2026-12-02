# ClickUp tickets

ClickUp holds the operator's STARK tickets. Use this page with the steps in `SKILL.md` when
`ticketctl providers --json` sends a ticket's prefix to `clickup`.

## Where to file

- Run `ticketctl task start`, `task new` and `task find` from a checkout of a repo that `[clickup.repos]` of
  `~/.config/ticketctl/config.toml` maps to a ClickUp list; they refuse in any other repo. From any folder,
  `ticketctl task new --on-repo <repo>` files onto that repo's list, and never binds; it refuses an unmapped repo.
- Set `TYR_CLICKUP_TASK_WRITES_ENABLE=1` on each ticketctl write: without it, the verb exits 2 and sends nothing.
- Run the twin check with `ticketctl task find --text "<words>" --json`: a title must hold each word, in any case. It
  lists closed tickets too: skip each one whose `canonical_state` is `done`, `cancelled` or `Closed`.

## Type and parent

ticketctl files a task, a bug (`--bug`) or an epic (`--epic`); `--spec <slug>` marks a spec's ticket. After the
create, `ticketctl task link --kind parent STARK-<n> <epic>` puts it under its epic. Name unmerged work as
`Blocked by STARK-<n>`, then `ticketctl task link` the two (a `related` link: there is no Blocks link).

## Fields

No ClickUp move asks for a field (`task move --field` exits 2). Set each value the body names:

| Field | How |
|---|---|
| Assignee | The create assigns the token's owner. Add one with `ticketctl task edit --add-assignee <who> STARK-<n>`: `me`, an email or a user id. |
| Priority | `ticketctl task edit --priority <urgent, high, normal or low> STARK-<n>` |
| Due date | `ticketctl task set-dates --due <when> --tz <zone> STARK-<n>`, after the create. `--defer <when>` sets the start date; one after the due date exits 2. |
| Tags | `ticketctl task edit --add-tag <tag> STARK-<n>`, a tag the space has. A `spec:` or `k:` tag refuses: set the `spec` or `agent_key` field. |
| Schema fields | `--field <name>=<value>` on `task edit` or on a create: `branch`, `pr_url`, `pr_state`, `worker`, `repo`, and the others `task edit --help` lists. |

A zoneless `<when>`, such as `2026-12-09`, needs `--tz <zone>`, an IANA name such as `Asia/Jerusalem`.

## In a run

- The STARK lists name their statuses after the normalized states. A move to a missing status exits 1.
- A comment shows its Markdown as plain text, with a marker line that ticketctl adds so a retry posts no twin. Read
  the run's first comment back in the last `comments[].body` of `ticketctl task show --json STARK-<n>`.
- A STARK ticket takes [Run notes](../../../docs/worker-spine.md#run-notes): the operator's weekly job reads them.

## Read it back

Run `ticketctl task show --json --no-comments STARK-<n>` after the create. Check `item.canonical_state`,
`item.parent`, `item.due_at`, `item.priority`, `item.assignees`, `item.tags` and each value under `item.fields`.
Repair a missing value by its row in [Fields](#fields), with the write gate on, then read it back again.
