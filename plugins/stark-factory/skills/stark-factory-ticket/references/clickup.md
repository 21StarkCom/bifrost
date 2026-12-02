# ClickUp tickets

ClickUp holds the operator's STARK tickets. Use this page with the checklist
in `SKILL.md` when `ticketctl providers --json` sends the prefix of a ticket
to `clickup`.

## Where to file

- Run `ticketctl task start`, `task new` and `task find` from a checkout of
  a repo that `[clickup.repos]` of `~/.config/ticketctl/config.toml` maps to
  a ClickUp list. They refuse in a repo that it does not name.
- File a ticket for another repo from any folder with
  `ticketctl task new --on-repo <repo>`. It files onto the list of that repo,
  and never binds. It refuses a repo that `[clickup.repos]` does not map, and
  the repo you are in.
- Set `TYR_CLICKUP_TASK_WRITES_ENABLE=1` on each ticketctl write. Without
  it, the verb exits 2 and sends nothing.
- Run the twin check with `ticketctl task find --text "<words>" --json`. A
  title must hold each word, in any case. It lists closed tickets too, so
  skip each one whose `canonical_state` is `done`, `cancelled` or `Closed`.

## Type and parent

- ticketctl files a task, a bug (`--bug`) or an epic (`--epic`).
- Put a ticket under its epic after the create, with
  `ticketctl task link --kind parent STARK-<n> <epic>`. The parent must be an
  epic. ClickUp moves the child into the list of the epic.
- Name unmerged work that the ticket needs as `Blocked by STARK-<n>`, then
  link the two with `ticketctl task link`. The link is `related`: ticketctl
  has no Blocks link.
- Mark a ticket of a spec with `--spec <slug>` on the create.

## Fields

No ClickUp move asks for a field: `task move --field` refuses exit 2. Set
each value that the body names, so that the ticket and its body agree.

| Field | How |
|---|---|
| Assignee | The create assigns the owner of the token. Add one more with `ticketctl task edit --add-assignee <who> STARK-<n>`: `me`, an email or a ClickUp user id. A ticket takes many. |
| Priority | `ticketctl task edit --priority <urgent, high, normal or low> STARK-<n>` |
| Due date | `ticketctl task set-dates --due <when> --tz <zone> STARK-<n>`, after the create. The date keeps its time of day. |
| Start date | `--defer <when>` on the same verb. A start date after the due date refuses exit 2. |
| Tags | `ticketctl task edit --add-tag <tag> STARK-<n>`, a tag the space has. A `spec:` or `k:` tag refuses: set the `spec` or `agent_key` field. |
| Schema fields | `--field <name>=<value>` on `task edit`, or on a create, which writes them after it: `branch`, `pr_url`, `pr_state`, `worker`, `repo` and the others that `task edit --help` lists. |

A zoneless `<when>`, such as `2026-12-09`, refuses without `--tz <zone>`, an
IANA name such as `Asia/Jerusalem`.

## In a run

- The STARK lists name their statuses after the normalized states, so each
  move of the spine is a status that the list has. A move to a status that
  the list lacks exits 1 and names the legal set.
- A comment keeps its Markdown as plain text: ClickUp shows `**` and
  `[text](url)` as they are. ticketctl adds a marker line at the end, so a
  retry posts no twin. A body over 39,000 characters goes up as an
  attachment, and a short comment names it.
- Read the first comment of a run back with `ticketctl task show --json
  STARK-<n>`: the last of its `comments[].body` holds your text, then the
  marker.
- A STARK ticket takes [Run notes](../../../docs/worker-spine.md#run-notes):
  the operator's weekly job reads them there.

## Read it back

Run `ticketctl task show --json --no-comments STARK-<n>` after the create.
Check `item.canonical_state`, `item.parent`, `item.due_at`, `item.priority`,
`item.assignees`, `item.tags` and each value under `item.fields`. Repair a
missing value with the verb of its row in [Fields](#fields), with
`TYR_CLICKUP_TASK_WRITES_ENABLE=1` on it. Then read the ticket back again.
