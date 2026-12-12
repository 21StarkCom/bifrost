# The tools of the loop

How to run the tools of [the loop](../SKILL.md#2-the-loop-for-a-surface):
the run folder, the clock, `stark-eye`, the flow shell and its two plans, the
agent users, the fresh critic and the tests. The playbook of the surface
names its own files, its flow shell and its tests; this page uses Huginn's
popup as the example. A surface with no flow shell sets up fewer tools: see
[its section](#a-surface-with-no-flow-shell).

## The run folder

- The run folder, `<run>`, is the folder that the task names. With none, use
  `~/.local/share/design-bible/runs/<surface>-<YYYYMMDD-HHMM>/`.
- Keep it outside each repo. An agent user and the critic run in it, and
  they must see only the screen, never the code. The one exception is the
  markup of a surface with no flow shell.
- Write `<run>/report.md`, and put the output of each `stark-eye` run in
  `<run>/eye/<step>/`, such as `<run>/eye/2-baseline/` or
  `<run>/eye/7-round-1/`. Save the text that each command prints in a
  `.txt` file beside its folder.

## The clock

At the start and the end of each step, run `date -u +%Y-%m-%dT%H:%M:%SZ`, and
write the time in the report. The minutes of each step set the time cap of
later runs.

## `stark-eye`

- Run `stark-eye` 0.10.0 or newer (`@21starkcom/tools`) when it is on your
  `PATH`. Else run `npx -p @21starkcom/tools -p playwright stark-eye`. An
  older `stark-eye` has no `measure --surface`.
- The package is on GitHub Packages. `npx` needs the scope line and a token
  with `read:packages` in `~/.npmrc`, as the "Install" section of design-system's
  README says. When it still fails, print `Missing: stark-eye` and the
  error, and stop.
- When Playwright has no browser, run `npx playwright install chromium` in
  the folder of the install, once.
- `stark-eye --help` names each verb and option.

## The flow shell

- The playbook names it. For the popup, run this in the repo root:
  `bun apps/huginn/scripts/popup-flows.ts --port <n>`. It prints
  `Tasks: <path>`: the toolbar plan.
- Run it in the background: on Claude, a Bash call with
  `run_in_background`; on Codex, an `exec_command` session. Write down its
  PID, and stop only that PID (`kill <pid>`) at the end.
- The shell packages the extension when it starts. After each change to the
  extension, stop it and start it again, and read its new `Tasks:` path.
- In step 4, put each structure in the surface's own files, serve it, and
  measure it. Keep each structure's files in `<run>/structures/<n>/`, so you
  can put the one that won back.

## The two plans

- **The toolbar plan** is the `tasks.json` that the shell prints. Each task
  starts with a click on the toolbar button. Use it for `flow`, so the
  clicks and the seconds count from the toolbar, as the playbook's table
  does.
- **The open plan** is the same plan, with the surface open in each state and
  the toolbar click dropped from each task. Use it for `shoot`, `measure`
  and `walk`: the shots and the agent users see the surface open, a first
  click lands in it, and `measure` ranks the attention of the weekly
  controls in it, not the toolbar button.

  When the shell prints `Open: <path>`, that file is the open plan: a state
  can open the surface in its own seed, and only the shell knows it. Else
  make the open plan from the toolbar plan:

  ```sh
  jq '.states |= map(.eval = ((if .eval then .eval + "; " else "" end) + "flowShell.toggle()")) | .tasks |= map(.path |= .[1:])' <tasks.json> > <run>/open.json
  jq '.tasks |= map(select(.frequency == "weekly"))' <run>/open.json > <run>/open-weekly.json
  ```

- Write the plans again after each start of the shell: its port and its
  folder change.
- When a build changes a known path, edit the repo's tasks file (for the
  popup, `apps/huginn/scripts/popup-tasks.json`), and start the shell again.
  The tasks file is a dependent: the repo's test walks each known path.

## The verbs, in order

```sh
stark-eye flow --tasks <tasks.json> --out <run>/eye/<step>/flow
stark-eye shoot --tasks <run>/open.json --out <run>/eye/<step>/shoot
stark-eye measure <run>/eye/<step>/shoot --surface <surface>
stark-eye walk --tasks <run>/open-weekly.json --persona <p> --user "<user>" --out <run>/eye/<step>/walk-<p>
stark-eye sheet <run>/eye/<step>/shoot
```

- Run the 4 personas of a walk at the same time, one process each.
- In step 4, walk only with `hurried` and `careful`.
- The five-second test sees the whole window, the shell's page too. Judge
  only what each answer says about the surface.

## How to read `measure`

- `--surface <surface>` (for the popup, `--surface popup`) judges the floors
  only in the surface. The shell's own page (its tab strip, its toolbar
  button, its web page) is not the surface's, and `measure` leaves it out.
- An ellipsis on one line passes `unclipped` as a `PASS ellipsis` line when
  its control's `title` (the tooltip) and accessible name hold the full
  text. `FAIL unclipped … ellipsis with no tooltip` or `… with no full name`
  is a fail: add the missing `title` or name.
- The `visible` floor can fail the same ellipsis, when the centre of its cut
  end lies under the next element. When that text passes `unclipped`, list
  its `visible` line under Floors as `ellipsis: accepted`. Each other fail is
  a fail.
- The diagnostics only advise. Give their numbers to the critic.

## The agent users

An agent user is a small model of your own vendor, never your own model:

| Runtime | `--user` |
|---|---|
| Claude | `claude -p --model claude-haiku-5-5 --allowedTools Read` |
| Codex | `codex exec -m gpt-6-luna -s read-only --skip-git-repo-check --ephemeral --image={image} -` |

## The fresh critic

1. Make a folder, `<run>/critic/<step>/`, with only these files: the PNG
   shots, the output of `measure` and `flow`, copies of the bible's
   `critic.md` and `challenge.md`, and the playbook's "The questions of the
   critic". `critic.md` sends the critic to the questions and the known
   answers of `challenge.md`. In step 3, add the challenge table. In step 4,
   add the shots and the numbers of each structure. From round 2 of step 7,
   add `rounds.md`: each finding of the earlier rounds, and what the walks
   and the floors showed of its fix. Put in no code, and none of your
   reasons.
2. Write the prompt in `prompt.md` in that folder: "You are the critic of the
   design bible. Read critic.md. Judge only what a person sees and does in
   these files. Write a punch list in the format of critic.md, worst first,
   and nothing else."
3. Start the critic:
   - On Claude: the Agent tool, a new general-purpose agent. Give it the
     prompt and the folder's path, and tell it to read only the files in the
     folder.
   - On Codex, in that folder:
     `codex exec -m <your model> -s read-only --skip-git-repo-check --ephemeral --image=<png> --image=<png> - < prompt.md`.
     Give one `--image=` for each shot. Keep the `=`: a bare `-i` takes the
     next word as one more image.
4. Save its punch list as `punch.md` in that folder.

## A surface with no flow shell

The playbook says when a surface has no flow shell, as the playbook of
Huginn's chat panel does. Then `stark-eye` has no path to the surface, and
[the loop](../SKILL.md#2-the-loop-for-a-surface) changes steps 2, 3, 4, 7
and 8.

- **Set up** the run folder, the clock, the fresh critic and the tests.
- **Set up no** `stark-eye`, flow shell, toolbar plan, open plan or agent
  user: no `flow`, `shoot`, `measure` or `walk` runs on the surface.
- **The markup** is the surface's HTML and its templates, with no script.
  Copy it into `<run>/markup/<step>/`, such as `<run>/markup/2-baseline/`.
- **Count the clicks** of each job's path in the markup, as `K1` of the
  bible's `challenge.md` counts them:
  - Start at the first view of the open surface, and count each click to
    the end of the job.
  - Give the count from the toolbar icon beside it, in brackets.
  - Write a table in `<run>/clicks-<step>.md`: the job, its path of element
    ids, the clicks, and the source (the markup file, a spec or a doc).
- **The critic's folder** holds no shots and no numbers of `stark-eye`. It
  holds `critic.md`, `challenge.md` and the playbook's "The questions of the
  critic", as above, and for each step:
  - Step 3: the challenge table, `jobs.md` and the specs that the playbook
    names.
  - Step 4: the markup of each structure and its clicks table.
  - Step 7: the markup of the build, its clicks table and the specs. Add a
    screenshot of the running surface or of a live proof when you have one.
  - The markup is the only code in the folder. `<area>` in a finding is then
    a row of the challenge table or an element id, as `critic.md` says.
- **The floors:** list each Measure of a craft card that needs `stark-eye`
  as open in the report. Check what the playbook lets you check by hand,
  such as a floor on a screenshot or in the CSS.

## The tests

- The playbook's test command. For the popup: `bun test packages/huginn`.
- The repo's test of the tasks file. For the popup:
  `bun test apps/huginn/scripts/popup-flows.test.ts`.
- Run the tests once on the baseline, before you change a file. A test that
  fails there is not yours: name it in the report, and keep the count of
  failures the same.
