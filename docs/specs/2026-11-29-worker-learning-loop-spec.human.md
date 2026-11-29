# Worker learning loop, in plain English

Today you are the learning loop. A run goes wrong, you see it, and a session fixes a skill the same day.
That works, but only for what you see. The record shows the rest:

- 381 of 458 memory notes come from worker runs, and 217 of those never reached a file that a later run
  reads. Two notes now disagree with a skill.
- In just 3 days, 4 causes came back in 2 or more runs: Chrome paints no hidden tab, the live proof cannot
  reach production rows, the devbox has no OpenAI or Gemini key, and one flaky test.
- A Minion leaves no comment on a ClickUp ticket, and the run logs are deleted, so the cause is often lost.

The loop in this spec has four parts:

1. **Run notes.** At the end of each ticket, the worker posts one short comment: up to three typed lines
   that say what went wrong, and why. Gru and Super-Gru put their end report on the epic.
2. **A Monday judge on the devbox.** An odin agent, like the agent-doc review, counts the notes. It keeps a
   cause only when it came back in two runs or more. It files one lesson ticket for each, five a week at
   most, with the rule in one sentence and the file it goes in. You get a short Slack digest.
3. **You approve by reading and launching.** `/gru start <the week's epic>` ships them; a cancel refuses one.
   The loop never edits an instruction file, and a triage check refuses a rule that names a bypass.
4. **An honest measure.** Each digest shows the share of notes whose cause came back, and, for each lesson,
   the runs before and after. Under 20 runs it says "too few to judge" instead of a guess.

A fix beats a rule. A broken tool or machine gets a fix ticket first; a repo fact goes in that repo's
CLAUDE.md; a review mistake goes in its REVIEW.md; only a rule for every repo goes in the worker skills.

A red team of three readers checked revision 1. It found over-counted runs, a ticket tool that cannot set a
tag or a parent, a spine that the triage did not check, and a measure that would pass a lesson by chance.
Revision 2 fixes each one. The loop reads no memory notes, so your decision of 2026-10-29 stands.
