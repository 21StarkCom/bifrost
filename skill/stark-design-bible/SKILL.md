---
name: stark-design-bible
runtimes:
  - claude
  - codex
description: >-
  Use when you build, rebuild or review a web page or a small surface, such
  as a landing page or Huginn's popup, or when a task asks for one method of
  the design job: a frame, research, interviews, a survey, jobs, a journey,
  flows, a usability test, success metrics or a design review.
argument-hint: "<surface or page type, such as popup or landing> | method <name>"
---

## Help

If `$ARGUMENTS` contains a standalone `--help`, `-h`, or `help`,
follow [standard help](../../standards/help.md), then stop.

## Arguments

- `<name>`: a surface, such as `popup`, or a page type, such as `landing`.
  With none, use the one that the task names. When the task names none, go
  on as for a name with no playbook.
- `method <name>`: run the method playbook `design-bible/methods/<name>.md`
  (section 4), such as `method frame` or `method usability-test`.

# stark-design-bible

The design bible is a set of short, testable rules for an agent that builds
a web page or redesigns a small surface. It lives in the vault-docs clone, in
`design-bible/`. It holds two ways to build, and the method playbooks of the
design job:

- **The loop, for a surface** (section 2). A playbook in `surfaces/` gives the
  facts of the surface. `challenge.md`, `critic.md`, the taste board in
  `taste/` and the craft cards in `craft/` give the method.
- **The page method, for a page type** (section 3). A playbook in `pages/`
  gives the sections of the page, and rule cards give the rules.
- **A method of the design job** (section 4). A playbook in `methods/`
  gives the steps of one method, who runs each step, and the file that it
  writes. "The design job" in `design-bible/ATLAS.md` lists the methods.

Do not edit the bible: the vault-docs repo owns it. Name each rule that is
missing or wrong in your report.

## 1. Load the bible

The clone is `~/Code/Vaults/vault-docs`. Each path below is relative to it.

1. When `~/Code/Vaults/vault-docs` does not exist, clone it:
   `ghx repo clone aryeh-stark/vault-docs ~/Code/Vaults/vault-docs`. When
   `design-bible/challenge.md` does not exist in it, the clone is older than
   the loop: run `git pull --ff-only` in the clone. Pull too when the
   arguments start with `method` and `design-bible/methods/` does not
   exist. When the clone or the pull fails, or `design-bible/ATLAS.md` is
   still missing, print `Missing: <path>` and the error, and stop.
2. Read `design-bible/ATLAS.md`. Print `Read: design-bible/ATLAS.md`.
3. When the arguments start with `method`, go to section 4 with the next
   word as the name.
4. Else find the playbook. The name is a playbook only when it holds only
   lowercase letters, digits and hyphens, and its file exists:
   - `design-bible/surfaces/<name>.md`: read it, print
     `Read: design-bible/surfaces/<name>.md`, and run the loop (section 2).
   - Else `design-bible/pages/<name>.md`: read it, print
     `Read: design-bible/pages/<name>.md`, and run the page method
     (section 3).
   - Else list the names of the `.md` files in `design-bible/surfaces/` and
     `design-bible/pages/`, without `.md`. Print
     `No playbook for <name>. Surfaces: <names>. Page types: <names>`, or
     `No name. …` when there is none. Read no playbook, and go on with the
     page method on the index only.
5. Print a `Read:` line for each other file of the bible that you read later,
   in the same form.

When the request names nothing to build or review, stop here. The bible is
now in your context for the next request.

## 2. The loop, for a surface

Before step 1, set up the tools by
[references/loop-tools.md](references/loop-tools.md): the run folder, the
clock, `stark-eye`, the flow shell and its two plans, the agent users and the
fresh critic. Write the report as you go, in `<run>/report.md`, with the
headings of step 8.

**The jobs.** The task gives them as `jobs.md`. With none, run the method
`jobs` first (section 4), with the run folder of the loop as its run folder.
It writes `<run>/jobs.md`. Take a job from the playbook's job table only when
the method could not fill it, and mark that job `assumed: <the playbook>`.

**The time cap.** When the task names one, write it at the top of the report,
and keep the stop rule of step 7. Write the clock time at the start and the
end of each step in the report.

**A surface with no flow shell.** The playbook names the flow shell of the
surface, or says that it has none, as the playbook of Huginn's chat panel
does. With none, `stark-eye` has no path to the surface: no `flow`, `shoot`,
`measure` or `walk` runs on it. Set up the tools that
[references/loop-tools.md](references/loop-tools.md#a-surface-with-no-flow-shell)
names for this case. Count each click from the markup, as `K1` of
`challenge.md` counts them, and name the source of each count in the report.
Five steps change. Steps 2, 3, 4 and 7 follow "A surface" in
`design-bible/ATLAS.md`, and step 8 follows from them:

- **Step 2** skips `flow`, `shoot`, `measure` and `walk`. The report says
  that step 2 skipped the walk because the surface has no flow shell. Count
  the clicks of each job's path in today's markup: "the flows before". Run
  the tests.
- **Step 3:** the critic judges the challenge table, `jobs.md` and the specs.
- **Step 4** counts the clicks of each job's path in each structure's
  markup, with no `flow` and no `walk`. Pick the fewest clicks on the weekly
  jobs, then on the rare jobs. Its critic judges the markup of the 3 and
  their counts.
- **Step 7.1** skips the tools. **Step 7.2** compares the clicks counted from
  the new markup with the baseline's, and fixes each weekly job that takes
  more. **Step 7.3:** the critic judges the markup and the specs. A Measure
  of a craft card that needs `stark-eye` does not run, and the report lists
  it as open.
- **Step 8:** Flows before and after gives the clicks and their sources, with
  no seconds. Walks says that no walk ran.

1. **Jobs.** Read `jobs.md`, the playbook, `challenge.md`, `critic.md`, and
   the repo's agent instructions files on the path of the surface's code.
   Write the job of the surface in one sentence.
2. **Walk the baseline.** On today's panel, before you change a file:
   1. Run `flow` with the toolbar plan: the clicks, the keys and the
      predicted seconds of each job. This table is "the flows before".
   2. Run `shoot` with the open plan, then `measure`.
   3. Run `walk` with the open plan on the weekly jobs, once with each
      persona: careful, hurried, keyboard and screen-reader.
   4. Run the tests of step 8. A test that fails here is not yours.
   5. Write the first clicks that missed, the dead ends (a task that does not
      reach its end), the five-second answers, the failed floors and the
      failed tests.
3. **Challenge.** Fill the challenge table of `challenge.md`: one row for
   each element of the panel, and one row for each job with no element. Give
   each verdict its reason and its known answer (`K1` to `K7`). Find the
   dependents of each element as the playbook says. Then a fresh critic
   attacks the table with `critic.md`, and you answer each finding in the
   table.
4. **Structure.** Make 3 structures in grey kit markup: the kit's parts with
   no styling of your own. Each structure keeps a path for each job. For each
   structure, write the known paths in a tasks file, then run `flow`, and
   `walk` the weekly jobs with the hurried and the careful persona. Pick by
   the numbers: the fewest clicks and seconds on the weekly jobs, then the
   first clicks. Then a fresh critic attacks the 3 with their shots and
   numbers. Write each structure's numbers and the reason of the pick.
5. **Look.** Read the taste board of the surface, and open its crops. Write
   5 moves, each tied to a crop and its move, as `ref-04/3`. Style the
   structure that won with the craft cards. A move that breaks a craft card,
   a floor or the kit rule loses. When the playbook says that the surface has
   no taste board, write no moves, and style with the craft cards only.
6. **Build.** Draw each state of the playbook's table, in the light and the
   dark theme. Write the code that each flow needs, also outside the surface.
   Fix each dependent of each element that moved, and put the new known
   paths in the repo's tasks file. A part that the kit does not have is a kit
   wish: list it, and build from the parts that the kit has.
7. **See, walk and fix.** Each round:
   1. Run `shoot`, `measure`, `flow` and `walk` as in step 2, on the build.
   2. Fix each failed floor, and each weekly job that is slower than the
      baseline: more clicks or more predicted seconds.
   3. A fresh critic gets the shots, the numbers of `stark-eye` and
      `critic.md`, and writes a punch list in its format.
   4. Fix each item of severity 2 or 3.

   Stop when the punch list has no item of severity 2 or 3, after round 4,
   or when 20 minutes of the time cap are left.

   A walk or a floor outranks a critic's fix: when a fix makes a weekly job
   slower, a walk miss, or a floor fail, undo it, and answer the item in the
   report. An item of severity 2 or 3 that is left at the stop goes to the
   report as open, with its reason.
8. **Finish green.** Run the tests that the playbook names, and the repo's
   own test of the tasks file. Each must pass, except a test that failed on
   the baseline in step 2. Stop the flow shells that you started. Then finish
   the report, with these headings:
   - **Job**: the sentence of step 1, and the clock of each step.
   - **Challenge table**: the table of step 3, with the critic's findings
     and your answers.
   - **Flows before and after**: one table, one row for each job: the clicks
     and the predicted seconds before and after.
   - **Walks**: each persona's first clicks and task results, before and
     after, and the five-second answers.
   - **Structures**: the 3, with their numbers and the pick.
   - **Moves**: the 5 moves, each with its crop.
   - **Punch lists**: each round's list, and what you fixed.
   - **Floors**: each failed floor of the last round, with its reason.
   - **Tests**: each command and its result.
   - **Kit wishes** and **Bible gaps**: the parts you wished for, and the
     rules that are missing or wrong.

A fresh critic is your own model in a new context. It never sees the code or
your reasons: it judges what a person sees and does. The one exception is the
markup of a surface with no flow shell.
[references/loop-tools.md](references/loop-tools.md) gives its command on
each runtime.

## 3. The page method, for a page type

Follow [references/page-method.md](references/page-method.md): build the
sections in the playbook's order, open the cards, ask the librarian where a
card does not answer, and run each card's Check before you report the page
done.

## 4. A method of the design job

A method playbook gives a goal, the inputs, numbered steps, the template of
its output file, `Done when` lines and pitfalls. "The method format" in
`design-bible/ATLAS.md` gives the rules of each section.

1. **Find the method.** The name is a method only when it holds only
   lowercase letters, digits and hyphens, and
   `design-bible/methods/<name>.md` exists. Else list the names of the `.md`
   files in `design-bible/methods/`, without `.md`. Print
   `No method <name>. Methods: <names>`, write no file, and stop.
2. **Read it.** Read the method file, and print
   `Read: design-bible/methods/<name>.md`.
3. **The run folder.** Use the folder that the task names. With none, use
   `~/.local/share/design-bible/runs/method-<name>-<YYYYMMDD-HHMM>/`. Keep it
   outside the vault-docs clone: a product's research data never goes into
   the bible.
4. **The inputs.** Read each input of the method's `Inputs` from the run
   folder and the task. When an input file is missing, go on without it,
   mark each fact it would give `assumed: <source>`, and name the method
   that writes it in the report.
5. **The steps.** Run the steps in their order. When the run folder holds
   the result of a step from people, that step is done: read its result.
   - `agent:`: do the step.
   - `agent + people:`: do the agent part, such as a script, a plan or a
     list, and write it in the run folder. Hand off the people part.
   - `people:`: hand off the whole step. Do not do it in their place.
   - A handoff names the step, what the people do, the files that you
     prepared, and the result file that you need back.
6. **The output.** Write the output file of `Output` in the run folder, from
   its template. Mark each fact `observed: <file>` when a person gave it,
   else `assumed: <source>`. Write `pending: <handoff>` in each
   field that waits on people.
7. **No invented research.** Never write a quote, a persona or a score that
   no person gave. SEQ and SUS scores come only from people. An agent user
   stands in for people only where the method allows it.
8. **Done when.** Check each `Done when` line of the method, and write it as
   met, or not met with the reason.
9. **The report.** Write `<run>/method-report.md` with these headings:
   - **Method**: the name, the method file and the run folder.
   - **Output**: the path of the output file.
   - **Steps**: each step, done or handed off.
   - **Handoffs**: each `people` step and each people part of an
     `agent + people` step, with the files that you prepared and the result
     file that you need back.
   - **Assumptions**: each `assumed:` fact, with its source.
   - **Done when**: each line, met or not met.
   - **Bible gaps**: each step that was unclear or wrong.

   Print the path of the report and its list of handoffs. To go on after
   people return their results, put the result files in the run folder, and
   run the same method on the same run folder again.
