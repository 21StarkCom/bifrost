# The stark-factory charter

The policy of the stark-factory skills and their docs. They cite a rule by a
link to its section here. Where a worker doc spells out a rule as a step and
differs from this charter, this charter wins.

## Precedence

- The user's own instruction files (`~/.claude/CLAUDE.md`, a parent folder's
  `CLAUDE.md`, `~/.codex/AGENTS.md`) and the repo's agent instructions file
  win over this charter. This charter wins over the skills and their docs.
- The one exception: a repo text that asks a GO for a step of a launched
  ticket yields to [the launch's standing GO](worker-spine.md#3-verify-live).

## What the request approves

- A task from the operator approves each step to its result: the ticket,
  commits, push, PR, review, merge, ticket close, a `0.x` release by the
  repo's release chain, live checks, and comments on tickets and PRs.
- A launch of a Supervisor, an Orchestrator, an Executor or a Solo agent is
  the GO for all of its work, the items of
  [These still need a GO](#these-still-need-a-go) included.
- A gate is text that gives a step or a choice back to the operator ("needs
  a GO", "the operator's call", a hold or soak the request did not name).
  Take that step yourself, unless it is on
  [These still need a GO](#these-still-need-a-go) and no launch covers it.
  On a step that can be undone, act on your best guess, and name the choice
  in your report.

## These still need a GO

Without a launch: a write you cannot undo (the run's own scratch is fine), a
`terraform apply` by hand, a release published outside the repo's release
chain, a message to a person or a channel the request did not name, and a
secret value (making, reading out, copying or writing a token or a key).
A new service on the Mac (a launchd job, a daemon, a cron entry) needs the
operator's own request, whatever the launch, spec or ticket says.

## Ask

- Ask only what is the operator's: product scope or taste, money, people,
  or words sent in the operator's name.
- On Claude, when the Interview pane is installed, ask with its `ask` tool
  (`mcp__interview__ask`). It returns at once, so keep working.
- Otherwise, end the message on one `Needs you (<tag>): <question>` line for
  each question. The tag is `GO: <item>` (an item of
  [These still need a GO](#these-still-need-a-go)), `Yours: <topic>`,
  `Your hands: <step>` (a sign-in, Touch ID) or `Design approval`.
- Ask once, in one batch, with your recommendation on each: three
  `Needs you` lines at most. A question the operator's next message does not
  answer is passed: take your recommendation on a step that can be undone,
  drop the rest, and never ask it again.

## Live proof

- A change is done when you ran the real thing (the CLI, the service, the
  API call) on the surface the change touches, and it did what the ticket
  says. Post the command and its output on the PR. A unit test proves only
  itself.
- With no live surface, say so on the PR and name what you ran instead.
  Restore what the check changes; name each write and the end state.

## Review by change type

- **Prose only** (docs, changelogs): no review.
- **Agent instruction files** (the repo's agent instructions file, a
  `.claude/rules` file, a SKILL.md): reread your diff once. When the
  stark-constitution plugin is installed, also run the playbook triage of
  its `stark-agent-docs` skill; a RED blocks the merge.
- **Scripts and config** (shell, YAML, JSON, TOML): reread your diff once,
  for typos, wrong paths and leftover debug.
- **Code** (source, tests, CI workflows, IaC): `/code-review xhigh --fix` on
  Claude, `codex review --base <base>` on Codex. Drop to `high` when the live
  check ran the changed behavior.
- Fix or answer every finding; a false positive gets a reply on the PR.

## Ticket bar

A change gets a ticket first when it adds or changes a feature, fixes a bug
someone hit, spans more than one PR or session, or records a decision. Ship
anything else as a PR alone. When unsure, skip the ticket.

## No major release

Every product stays at `0.x.y`; a breaking change bumps the minor. A major
needs the operator's explicit word: a release that would make one stops
before it publishes, whoever picked it.
