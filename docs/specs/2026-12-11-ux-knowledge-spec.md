# UI and UX knowledge in the design vault — spec

2026-12-11 · Aryeh Stark (drafted by Claude) · approved 2026-12-11 · ticket: STARK-22216 · epic: filed on approval · follows
the agentic design bible spec (`2026-11-21-agentic-design-bible-spec.md`)

## Intent

The operator wants a vault with the knowledge and the playbooks to design UI and UX, as a strong product
designer does. Today the vault holds the UI half well: rules for a screen, its parts and its look. The UX
half is thin: no method frames a problem, learns from users, shapes the structure, tests with people or
measures after launch. This spec grows the `design` doc set and `design-bible/` of vault-docs to cover the
whole design job, for an agent and for the operator.

## What exists today (checked 2026-12-11)

- `design/` (brain id `design-docs`): 28 sources, 653 pages. `atlas-build-docs` builds it from
  `design/docs-vault.yaml` and the harvest in `raw/design/`.
- `design-bible/` (brain id `design-bible`): 32 rule cards, 12 craft cards, 4 playbooks (landing, app,
  canvas, Huginn's popup), `challenge.md`, `critic.md` (Nielsen's 10 heuristics), 2 taste boards, 3 proofs.
  `tools/design-bible-lint.ts` checks it on each PR.
- The bifrost skill `stark-design-bible` runs two methods: the loop for a surface, and the page method.
- `design/nngroup/` has 101 pages. None is on interviews, surveys, usability tests, personas, journey maps,
  card sorts, tree tests or success metrics. Two are on synthetic users.
- `design/govuk-service-manual/` has 11 pages. Its sections "User research" (30 guides) and "Measuring
  success" (11 guides) are not in the harvest.
- The loop takes the jobs from the task's `jobs.md`, else from the playbook. No method makes the jobs.
- The walks and the critic use agent users only. No file says when or how to test with people.

## The design job, and what covers each phase

| Phase | The question | Today | This spec adds (`design-bible/methods/`) |
|---|---|---|---|
| Frame | Which problem, for whom, and what is success? | nothing | `frame` |
| Discover | What do the users do and need today? | nothing | `desk-research`, `research-plan`, `interview`, `survey`, `synthesis` |
| Define | Which jobs, how often, and which journey? | jobs from the task | `jobs`, `journey-map` |
| Structure | Which objects, names, navigation and flows? | the navigation cards | `object-model`, `task-flow` |
| Shape | What does each screen hold, and how does it look? | 44 cards, 4 playbooks, the loop | nothing |
| Test | Can people do the jobs? | agent walks and the critic | `usability-test` |
| Measure | Did the change work after launch? | nothing | `success-metrics` |
| Decide and hand off | How is a design reviewed, decided and given to the builders? | the critic | `design-review` |

## Approaches

1. **Grow vault-docs (chosen).** New sources go into the `design` doc set. The method playbooks go into
   `design-bible/methods/`. The builder, the lint, the eval, the brain ids and the skill exist today.
2. **A new vault `vault-design`.** Move `design/`, `raw/design/`, `design-bible/` and the lint into a new
   repo. It gives the design knowledge its own home, but it adds a repo, a registration on each host, and a
   move of the skill's paths. It adds no knowledge. It is in "Not built".
3. **A new vault for UX only.** It splits UI and UX into two homes that cite each other. Rejected.

## The knowledge: sources for `design/`

A web survey of 2026-12-11 read the license page and `robots.txt` of each candidate. The table keeps each
source whose license allows a copy and whose `robots.txt` allows our reader.

| Source | Tier | What | License (checked 2026-12-11) | Pages |
|---|---|---|---|---|
| `govuk-service-manual` (grows) | 2 | The sections "User research" and "Measuring success" | OGL v3.0 (`gov.uk/help/terms-conditions`). `robots.txt` allows `/service-manual/`. | +41 |
| `18f-methods` (new) | 2 | 18F's method cards: Discover, Decide, Make, Validate | CC0 1.0 (`LICENSE.md` of `18F/guides`, folder `content/methods`). The site is gone. This repo is live (last push 2026-07-04); the older `18F/methods` is archived. Harvest the repo files. | 44 |
| `18f-guides` (new) | 2 | 18F's UX Guide and Product Guide: research plan, interview guide, consent, usability tests | CC0 1.0 (`LICENSE.md` of `18F/guides`, folders `content/ux-guide` and `content/product`). Harvest the repo files. | 58 |
| `vic-hcd` (new) | 2 | The Victoria Human-Centred Design Playbook: 26 methods and 16 outputs (personas, journey map, service blueprint, sitemap) | CC BY 4.0 (`vic.gov.au/copyright`). `Crawl-delay: 2`. PDFs are disallowed: harvest the HTML pages only. | about 42 |
| `qld-playbook` (new) | 2 | The Queensland Digital Service Design Playbook: 23 plays (problem, success measures, critique, blueprint) | CC BY 4.0 on `qld.gov.au/legal/copyright`. | 23 |
| `dfe-user-research` (new) | 2 | The UK Department for Education's user research guidance: plans, consent, recruiting, incentives, surveys | OGL v3.0 (the footer). `Allow: /`. | about 14 |
| `digital-gov` (new) | 2 | The guide series "research and collaboration" and "human-centered design" | "free of copyright" (`digital.gov/policies`), images excluded. `Crawl-delay: 10`. | about 20 |
| `nngroup` (grows) | 1 | Articles on research methods, tests, IA, mental models, card sorts, tree tests, journey maps and metrics | The terms that STARK-18913 checked | +40 |
| `gds-blogs` (new) | 3 | The method posts of `userresearch.blog.gov.uk` and `designnotes.blog.gov.uk`: card sorts, tree tests, affinity sorts, crits | OGL v3.0 (the footer). | about 30 of 170 |
| `open-practice-library` (new) | 3 | The UX practices of the Open Practice Library: jobs to be done, personas, affinity maps, tests | CC BY 4.0 (the page footer). No `robots.txt`. | about 25 of 268 |
| `posthog` (new) | 3 | PostHog's guides on product metrics and surveys: activation, guardrail metrics, NPS, CSAT, CES, survey questions | MIT, for the `/contents/` folder of `PostHog/posthog.com` only. Harvest the repo files. A vendor view. | about 15 of 35 |
| `research/` (grows) | 1 | Summaries in our own words: SUS, UMUX-Lite, SEQ, HEART, test sample size, severity ratings | No text of a paper | +6 |

The total is about 360 pages: the doc set grows from 653 to about 1,000.

- unverified: the license of `qld-playbook`. The pages are on `forgov.qld.gov.au`, and the license page names
  `qld.gov.au`. Check: in S1, read the copyright link of a `forgov` page. If it names no license, drop the
  source and add a row to `raw/design/dropped.tsv`.
- unverified: the counts marked "about". Check: the page lists of S1. If a source holds no method pages, drop
  it and add a row to `raw/design/dropped.tsv`.
- S1 checks each license again on the day of the harvest, as STARK-18913 did. A source that fails goes to
  `raw/design/dropped.tsv` with its reason.
- Each CC BY, OGL and MIT source gets its license and its attribution line in `raw/design/README.md`.
- The closed sources fill the gaps of the open ones only as summaries in our own words: MeasuringU for SEQ,
  UMUX-Lite and sample sizes, and the HEART paper for metrics.
- Each new topic gets a row in the "Where to look" table of `design/ATLAS.md`.

## The playbooks: `design-bible/methods/`

A method playbook is one Markdown file, hand-written, checked by the lint. Its `##` sections, in order:

| Section | Holds |
|---|---|
| `Goal` | The question that the method answers, in one sentence. |
| `When` | When to run it, and when another method fits better. |
| `Who runs each step` | Each step is `agent`, `agent + people` or `people`. |
| `Inputs` | The files and facts that the method needs. |
| `Steps` | A numbered list. A `people` step names what the agent prepares and what it receives back. |
| `Output` | The file that the method writes, with its template in a code block. |
| `Done when` | Checkable lines, as a card's Check. |
| `Evidence` | Quotes from `design/`, in the format of a card, with one item 10 years old or newer. |
| `Pitfalls` | The faults that a new designer makes, each with its fix. |

The first 13 methods:

| Method | Writes | Its core |
|---|---|---|
| `frame` | `frame.md` | Problem, users, goals, non-goals, anti-goals, the success measure, the constraints. |
| `desk-research` | `desk-research.md` | What is known before people: web and document research, and a comparative analysis of similar products. Each claim gives its URL and date. An agent runs it alone. |
| `research-plan` | `research-plan.md` | Research questions, a table of question to method, participants, the script. |
| `interview` | `interviews/<n>.md` | Script, recruit, run, notes. Ask about past acts, not about wishes. |
| `survey` | `survey.md` | Question design, the sample, the bias checks, the scoring. |
| `synthesis` | `insights.md` | Affinity groups, insights with their evidence, the strength of each insight. |
| `jobs` | `jobs.md` | Jobs, their frequency and the people who do them. The loop reads this file. |
| `journey-map` | `journey.md` | Stages, acts, thoughts, pains and chances, for one person and one goal. |
| `object-model` | `objects.md` | Objects, their attributes, acts and names; the navigation; a card sort and a tree test. |
| `task-flow` | `flows.md` | Each job's path, its branches, its errors and its empty states. |
| `usability-test` | `test-report.md` | Tasks, script, 5 people a round, SEQ for each task, SUS for the round, severity, and a decision: ship, fix then ship, or redesign. A variant with agent users gives task success, clicks, predicted time, errors and severity, and no SEQ or SUS. |
| `success-metrics` | `metrics.md` | HEART goals, signals and metrics; a baseline; trends with season and customer mix; an in-app survey. |
| `design-review` | `decisions.md` | A critique as standard, gap and fix; a log of each decision; the handoff: states, tokens, access notes. |

`design-bible/ATLAS.md` gets a section "The design job": the phase table above, which method answers which
question, and how a method feeds the loop (`jobs` writes `jobs.md`; `usability-test` with people checks
step 7 of the loop).

## People, and runs with no people

- The people of a method are the real users of the product. For a fleet tool, they are the operator and
  the other users of the tool. For an Evinced product, they are its customers and its internal users.
- With no person, an `agent` step takes a fact from the code, a spec, the docs, the analytics or the task
  text. It marks the fact `assumed: <source>`. A fact from people is `observed: <file>`.
- A run with no people goes on with its assumptions. Its report lists each `people` step as a handoff,
  with the files that the agent prepared for it.
- An agent never writes a quote, a persona or a score that no person gave. Agent users stand in only where
  a playbook allows it, with the limits of `nngroup/synthetic-users.md`. SEQ and SUS come only from people.

## The skill

- `stark-design-bible method <name>` reads `methods/<name>.md`, runs each `agent` step, writes the output,
  and lists each `people` step as a handoff in its report.
- The loop's rule for the jobs changes: with no `jobs.md`, run `methods/jobs.md` first, then use the
  playbook's job table only for the jobs that the method could not fill.

## Proof

- **Retrieval.** 20 new questions on UX methods go into `design/eval/`. The new questions aim at the targets
  of the vault-docs README: recall@10 ≥ 0.85 and MRR ≥ 0.70. The design set misses both targets today
  (README, "The eval": 0.783 and 0.689). The recall@10 of the old questions drops by 0.05 or less. A second
  pass can add labels and synonyms. A miss does not stop the epic: the S2 PR gives the numbers and the
  moves tried.
- **Live, one method against no method.** Run `usability-test` with agent users on the older Huginn popup
  (`sleipnir` `89be5d83`). Run 2 times with the playbook and 2 times without, on the same model and effort.
  Both arms get the same 4 weekly jobs as tasks, and the same tools: the flow shell and `stark-eye walk`.
  - Pass: the arm with the playbook finds more of the 3 known faults of the agentic spec, summed over its
    2 runs. The faults: the Installation ID row, the Settings row, no quick access to past chats. A tie
    passes only when the arm with the playbook costs less.
  - The report of each run with the playbook holds each part of the agent variant's `Output`.
  - On a fail, change the method once and run again. A second fail removes the agent variant from
    `usability-test`, and the S7 PR gives the numbers.
  - Post the 4 reports and their costs on the PR.
- **Live, a new surface.** Run `frame` and `jobs` on Huginn's chat panel, which has no playbook. `jobs.md`
  marks each job `observed` or `assumed` with its source. At least one job comes from a source other than
  today's screen: a spec, the docs or the task text. Feed `jobs.md` into the loop to its step 3. Each job
  of `jobs.md` is in the challenge table.

## Slices

| # | Slice | Repo | After | Done when |
|---|---|---|---|---|
| S1 | The page lists and license checks of the 11 harvested sources of "The knowledge" | vault-docs | — | Each source has its page list in `raw/design/`, or a row in `dropped.tsv`. |
| S2 | Harvest, recipe, rebuild, "Where to look" rows, 20 eval questions | vault-docs | S1 | The PR gives the eval numbers of "Proof", with a second pass on a miss. The lint passes. |
| S3 | The 6 research summaries, the lint for `methods/`, the "design job" section of `ATLAS.md` | vault-docs | S2 | The lint checks a method file, and its tests cover each section rule. |
| S4 | The methods `frame`, `desk-research`, `research-plan`, `interview`, `survey`, `synthesis`, `jobs` | vault-docs | S3 | The lint passes on each file. |
| S5 | The methods `journey-map`, `object-model`, `task-flow`, `usability-test`, `success-metrics`, `design-review` | vault-docs | S3 | The lint passes on each file. |
| S6 | The skill's `method` mode and the loop's new rule for the jobs; a release of `stark-design` | bifrost | S4, S5 | `stark-design-bible method frame` writes `frame.md` on a test task. |
| S7 | The two live proofs; the scope line of `design/ATLAS.md`; the design rows of `~/Code/REPOS.md` | vault-docs, idavoll | S1 to S6 | The proofs of "Proof" pass, with their reports on the PR. |

## Decisions taken

Each one can be undone.

1. The knowledge grows in vault-docs. No new vault.
2. A method is a hand-written playbook in the bible. It quotes `design/`, and the lint checks it.
3. Each step says who runs it. A run with no people goes on with marked assumptions, and never invents a
   quote, a persona or a score ("People, and runs with no people").
4. The first build takes only a source with a clear license.
5. Web apps and SaaS products first. Native mobile apps stay out.
6. The research data of a product (notes, recordings, scores) stays out of this vault. It goes to the
   product's repo or to `main`.

## Anti-goals

- A library that no run reads. Each method has a skill mode. Three methods get a live proof in S7. Each
  other method gets its first live run on its first real use, and that report names the gaps of the method.
- A playbook that costs more and changes nothing: the lesson of `design-bible/proof/landing-pilot-2.md`.
- Invented research: a persona, a quote or a score with no people or data behind it.

## Not built: add when it hurts

- A vault of its own, `vault-design`: move `design/`, `raw/design/`, `design-bible/` and the lint as one unit.
- More methods: a diary study, contextual inquiry, A/B tests, a design sprint, a service blueprint.
- GitLab's UX research handbook: its footer says "All Rights Reserved", and its `LICENSE` names only the
  software. Ask GitLab, or take it as summaries in our own words.
- Sources whose license bars a copy (IxDF, the Atlassian Team Playbook, IDEO's Design Kit, MIT OCW 6.831,
  Ontario's playbook, Microsoft Inclusive Design), as summaries in our own words.
- The UXPA Usability Body of Knowledge: CC BY-SA 3.0, but its `robots.txt` blocks AI readers.
- Wikipedia's method articles (CC BY-SA 4.0): uneven, and a copy must keep the same license.
- GrowthBook's docs on A/B tests (MIT), with an A/B test method.
- Paid sources (MeasuringU, Baymard) beyond the summaries of `research/`.
- A tool to recruit people, or a panel of testers.
- Native mobile apps, and the Apple and Android guidance beyond the summaries of today.
- A wiring from `success-metrics` to an analytics tool. The `ga4` doc set holds the GA4 docs today.
