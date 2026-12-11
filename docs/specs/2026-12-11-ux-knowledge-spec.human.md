# UI and UX knowledge, in plain English

You asked for a vault that knows how to design UI and UX, the way a strong product designer does.

Today the vault knows the UI half well. The design bible in vault-docs has 44 rule and craft cards, playbooks
for a landing page, an app page, a canvas page and Huginn's popup, and a critic. They tell an agent what a
good screen holds and how it looks.

The UX half is thin. No file tells an agent how to frame a problem, learn from users, map their journey,
structure the objects and the navigation, test with people, or measure a change after launch. The source
pages say the same: of 101 NN/g pages, none is on interviews, surveys, usability tests or metrics.

The plan, in three parts:

1. **More knowledge.** Harvest about 360 public pages on UX methods into the `design` doc set. A web survey
   picked 11 sources whose licence allows a copy: the GOV.UK Service Manual's research and measuring
   sections, 18F's 44 method cards and its UX and Product guides, the Victoria and Queensland design
   playbooks, the UK Department for Education's research guidance, digital.gov, GDS blog posts, the Open
   Practice Library, PostHog's metrics guides, and about 40 more NN/g articles. Closed sources (MeasuringU,
   the HEART paper) come in only as short summaries in our own words.
2. **Thirteen method playbooks** in `design-bible/methods/`: frame, desk research, research plan, interview, survey,
   synthesis, jobs, journey map, object model, task flow, usability test, success metrics and design review.
   Each says which steps an agent can do alone and which need real people. Each writes one file, such as
   `jobs.md` or `test-report.md`.
3. **The skill runs them.** `stark-design-bible method <name>` runs a method. The popup loop makes its own
   `jobs.md` when the task gives none.

An agent never invents research. With no people, it marks each fact as an assumption and names its source.
Agent users never give a satisfaction score; only people do.

The proof: a usability test with agent users on the old Huginn popup, with the playbook and without, 2 runs
each. The playbook must find more of the 3 faults you found by eye, or the same at a lower cost. A second
fail removes the agent version of that method.

Everything stays in vault-docs. A vault of its own for design is in "Not built", for the day it grows too
big.
