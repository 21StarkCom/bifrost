---
name: stark-factory-ticket
runtimes:
  - claude
  - codex
description: >-
  Use when about to write, file or rewrite a ticket: before `ticketctl task start`,
  `ticketctl task new` or `ticketctl task edit --desc-file`, when asked to open, file or
  spawn tickets (in Jira or ClickUp), a bug or a follow-up, or when
  turning a review finding, a plan or a request into a ticket.
argument-hint: "[<intent> | <draft-file>]"
---

## Help

If `$ARGUMENTS` holds a standalone `--help`, `-h` or `help`, follow [standard help](../../docs/help.md), then stop.

## Arguments

- `<intent>` or `<draft-file>`; neither: the request in front of you.

# stark-factory-ticket

A ticket is a work order for someone who was not in the room. Write its prose in ASD-STE100 Simplified Technical
English, so each sentence has one meaning. For a small change, write a line or two per heading.

## The tracker

The project's prefix picks the provider: the entry of `ticketctl providers --json` whose `prefixes` hold it, such as
`EI` or `STARK`. Branch on its `capabilities` and `write_gate`, never on its `name`. Put `<write_gate>=1` on each
write: without it, the verb exits 2. Read "the reference", `references/<name>.md` ([Jira](references/jira.md) or
[ClickUp](references/clickup.md)), in full before you write.

## Write the prose this way

Steps (Scope, Acceptance, Verification) in sentences of 20 words or fewer, the Goal in 25 or fewer. One instruction in
each sentence, in the imperative and the active voice. One word for one meaning, the simple word ("use", not
"utilize"), the articles and verbs kept, three nouns in a row at most, simple tenses, and one topic in a paragraph of
six sentences or fewer. Paste output, commands, paths, names and error text as they are.

## The steps

1. **Twin check.** Run the search in the reference's Where to file. When a live ticket covers it, comment there.
2. **Write** it from `ticketctl task start --template`, in a file under `mktemp -d`, never in a checkout. A bug's Goal
   names what broke, where, and the error text.
   - **Verification** is commands and what they print, or a required check by its name. A live write there names what
     it writes and how the run puts it back, or that it cannot.
   - **No gate** anywhere in the body: no text that gives a step or a choice to the operator ("needs a GO", "the
     operator's call", "ask each run"), and no hold or soak the request does not name. [The
     charter](../../docs/charter.md#what-the-request-approves) decides who takes each step.
   - **Unmerged work** it needs: `Blocked by <ticket>`, then `ticketctl task link` both.
   - **An epic's sweep:** a slice's Verification runs only the tests, e2e specs and live checks that reach what that
     slice changes. Put the epic's one full sweep (the whole e2e suite, each screen, theme and mode) in its last slice,
     `Blocked by` each other slice. Name a release only in that slice, or in a slice whose published version another
     slice installs.
3. **Order Scope IN by dependency.** A step whose answer decides whether a later step is safe comes first, and says
   what it gates ("Turn the toggle off only if that list is empty"). Read the list once from the bottom up.
4. **Carry the dates and the owner.** A ticket from a todo, a message or a calendar item keeps its source's earliest
   deadline as its due date (`ticketctl task set-dates --due <when> --tz <zone> <id>`, after the create). Set one
   owner as the assignee on the create, by the reference's Fields.
5. **Don't guess.** A claim about code or a tool comes from output you ran or source you read, never `--help`, docs or
   memory. Paste output, never retype it, and never paste credentials or auth or env output. Mark anything unchecked
   `unverified: <claim> — check: <command>`, with the next move on a failed check on the same line:
   `If none: stop, and report the ticket blocked on the missing credential.`
6. **Fresh eyes.** You cannot review your own draft. Dispatch one read-only subagent with zero shared context: the
   draft's path and this contract, never your reasoning.

   > Read <path>. You have NO other context, on purpose. This is a ticket: a work order for someone who was not in the
   > room. Verify each CHECKABLE claim by a DIFFERENT method than the ticket's own: test that named paths exist, run
   > the commands it cites, re-derive its counts and dates. Report DEFECTS ONLY, numbered: (a) a Scope IN item that
   > another item depends on but does not follow; (b) a date, owner or dependency the body names but a field does not
   > carry; (c) an `unverified:` mark with no move for a failed check; (d) an Acceptance line a reader cannot check;
   > (e) a claim you cannot verify, marked "cannot verify", distinct from wrong; (f) an instruction with two readings;
   > (g) a gate: text that gives a step or a choice to the operator, or a hold or soak the request does not name. Not
   > defects: style, scope opinions, "could say more". Severity: **blocker** (a wrong result), **defect** (a wrong
   > fact), **note** (a minor ambiguity). Cite the line. Zero findings is a valid output. Your final message is the
   > numbered list, or "zero defects".

   Give each finding a disposition (**fix**, **reject** with why, or **accept-as-known**), and apply the fixes in one
   round, with no second dispatch.
7. **File** with `--desc-file <draft>`: `ticketctl task start` (your own work), `ticketctl task new` (a follow-up,
   unbound, from where the reference says), or `ticketctl task edit <id>` (a rewrite). Set its fields on the create.
8. **Validate what you filed.** Read it back by the reference's Read it back: the due date, the assignee, the
   priority, the parent epic, each `Blocked by` link and each field of its table. Repair it as that section says, and
   read it back again. Report the id only once the read-back agrees with the draft.
