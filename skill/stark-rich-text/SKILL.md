---
name: stark-rich-text
runtimes:
  - claude
  - codex
description: >-
  Use before you write a Slack message, a Jira description or comment, or
  GitHub text (a PR body, an issue, a comment), and when a task names Block
  Kit, ADF or mrkdwn. Write Markdown and run the fleet command that converts
  and sends it. Do not write code that builds Block Kit or ADF.
argument-hint: "[slack | jira | github]"
---

## Help

If `$ARGUMENTS` contains a standalone `--help`, `-h`, or `help`,
follow [standard help](../../standards/help.md), then stop.

## Arguments

- `slack`, `jira` or `github`: the surface. With none, use the surface that
  the request names.

# stark-rich-text

Write the text as Markdown in a file. Then run one command of the table. The
command converts the Markdown to the format of the surface and sends it.

## The rule

Do not write code that builds Block Kit or ADF: no script, no one-time
converter, no JSON made by a program. When the commands below cannot make a
result, name the gap and the command of the table in your report.

## The commands

| Surface | Write | Command |
|---|---|---|
| Slack message | Markdown | Check: `slackctl preview --file <md>`. Send: `slackctl send (--channel\|--dm\|--mpim) <target> --file <md> --confirm` |
| Slack, past Markdown: a real mention `<@Uxxx>`, a button | raw blocks, a JSON array | `slackctl send (--channel\|--dm\|--mpim) <target> --blocks <file> --fallback <text> --confirm` |
| Jira description | Markdown | `frigg atlassian issue create --project <P> --type <T> --summary <S> --markdown-file <md> --confirm`, or `frigg atlassian issue update <KEY> --markdown-file <md> --confirm` |
| Jira comment | Markdown | `frigg atlassian issue comment <KEY> --markdown-file <md> --confirm` |
| A Jira ticket through ticketctl: a panel, a mention, a status and the rest of Jira's own nodes included | Markdown with [Jira directives](#jira-directives) | `ticketctl task new --desc-file <md> <title>`, `ticketctl task edit <KEY> --desc-file <md>`, or `ticketctl task comment <KEY> --body-file <md>`. It needs ticketctl 0.118.0 or later |
| Jira through frigg, past Markdown: a mention, a panel, a status | raw ADF, a JSON document | `--adf-file <file>` in place of `--markdown-file`, on `issue create` and `issue comment`. On `issue update`: `--fields-json <file>`, a JSON map with a `description` key |
| A ticket through alfred | Markdown, as it is | `alfred task new --desc-file <md> <title>`, or `alfred task edit --desc-file <md> <id>`. alfred converts it for Jira |
| GitHub text: a PR body, an issue, a comment | Markdown, as it is | `ghx pr-open --body-file <md>`, or `ghx pr comment <n> --body-file <md>`, `ghx issue create --title <T> --body-file <md>` |

## What each surface needs

- **Slack.** `slackctl send` refuses, `--dry-run` included, while its switch
  is off. Set `TYR_SLACK_WRITES_ENABLE=1` in the environment of that one
  command; with `--as-user`, set `TYR_SLACK_USER_WRITES_ENABLE=1` instead.
  `slackctl preview` needs no switch and no token, and sends nothing.
  - The owner of the write token is the author. A user token (`xoxp-`) posts
    in that person's name, with or without `--as-user`, and the dry run reads
    no token, so it prints `as bot`. Words in the operator's name are the
    operator's: send them only when the request names them.
  - `--dry-run` in place of `--confirm` prints the target and the blocks.
  - `--thread <ts>` replies in a thread.
  - A mention in Markdown stays literal text. Use the raw blocks row for a
    mention that notifies.
  - `--channel` takes `#name` or an id. `--dm` takes an email or a `Uxxx` id.
    `--mpim` takes a list with commas.
  - Exit 4 with `--json` means that the message landed but its result was
    lost. Do not send it again.
  - On exit 3 or 7, run `slackctl doctor`: it names the missing config file,
    token or scope.
  - `frigg slack send` and `frigg slack preview` take the same flags. Use them
    only on a machine with no `slackctl`.
- **Jira.** Each write, `--dry-run` included, needs
  `TYR_JIRA_ISSUE_WRITES_ENABLE=1`. The Markdown flags need frigg 0.80.0 or
  later.
  - `--dry-run` in place of `--confirm` prints the request and sends nothing.
  - `issue update` has no `--adf-file`. For raw ADF, give `--fields-json <file>`
    with the ADF document as the value of its `description` key.
  - `--markdown-file -` and `--adf-file -` read stdin. `--markdown <text>`
    takes a short text inline.
  - For an EI ticket, use `/stark-ticket` first: it names the required fields.
  - Only ticketctl converts the [Jira directives](#jira-directives). frigg and
    alfred send a directive as plain text: use raw ADF there.
- **GitHub.** GitHub renders Markdown. Give the file as it is, and use no
  converter.

## Jira directives

ticketctl changes each directive to its Jira node, and `ticketctl task show`
writes each node back as the same directive. So an edit from a read keeps
each node.

| Jira node | Markdown |
|---|---|
| Panel | `:::info` … `:::`; also `note`, `tip`, `success`, `warning`, `error` |
| Expand block | `:::expand[Title]` … `:::`; an outer block takes more colons than an inner block |
| Checklist | `- [ ] item`, `- [x] item` |
| Mention | `:mention[@Ada Lovelace]{email=ada@example.com}`, or `{id=<accountId>}` |
| Status lozenge | `:status[BLOCKED]{color=red}`: `neutral`, `purple`, `blue`, `red`, `yellow`, `green` |
| Date | `:date[2026-12-13]` |
| Smart link | `:card[https://…]` |
| Emoji | `:emoji[:smile:]` |
| Any other node: a text color, a layout | a fenced block with the language `adf` that holds the ADF JSON of the block |

- A mention by email takes the account id of the Jira user search. An email
  that no account shows stays as text, and a warning on stderr names it.
- An unknown directive name, and a container with no closing line, stay as
  text.

## Raw blocks and raw ADF

Write the JSON file by hand, for the one element that Markdown cannot say.
Keep the rest of the message in Markdown where a second send can carry it.
`slackctl preview --blocks <file> --fallback <text>` checks a file of
blocks before you send it.
