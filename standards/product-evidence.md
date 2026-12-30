# Evidence for product writing

Use the part that fits the request. A one-line edit can rest on one verified fact.

## Start with the work

Read the brief and any supplied examples first. Identify the person, the moment they need the product and the change they can see.
Use existing `PRODUCT.md`, `.product/product.md` or the relevant feature, persona or value notes from `stark-product` if present.
Check the release and edition in scope. Keep a design goal separate from shipped behavior.
Use the product's own names and voice. Use `DESIGN.md` for visual choices.
A missing context file need not delay a draft. State the narrow assumption you made in the delivery note.

## Keep a short record

For each material claim, keep the strongest support you have and its limit. Reuse the record across outputs.

| Question | What to keep | What it supports |
|---|---|---|
| Did it work? | Build, setup, exact action, observed result and run or frame | That path under those conditions |
| What does it support? | Versioned source, help, tests or manual, with a locator | Documented scope, defaults or constraints |
| Does someone want it? | Attributed, permitted words or observed behavior with context | That person's concern or choice |
| How much did it help? | Baseline, measure, period, sample and source | That comparison only |

When a claim goes beyond the evidence, narrow it or mark it as a proposal outside the public copy.
A scripted response proves only the parts that actually ran. A prototype cannot prove a release.
Describe sample dialogue as a scenario. Reserve testimonials for authorized quotations.
Keep internal paths, private references and review notes out of the customer copy.

## Check a real path when it matters

Use the product's own isolated proof or a disposable, authorized test identity with synthetic data.
Before a step with effects, check the target and how to reset it. Use a preview when that proves the point.
If a result is uncertain, inspect it before retrying. Restore test state and report anything left behind.

- Web page with Huginn available — identify the installation and grants with `huginn list`.
  Check the exact tab with `huginn tabs <id>`. Read it with `huginn observe <id> --tab <tab-id>`.
  Use `huginn screenshot <id> --tab <tab-id> --out <new-path.png>` for page evidence.
- Native window or browser controls — use the Goldfinger skill when available.
  Identify the test process and window with `goldfinger windows --pid <pid>`.
  Check `goldfinger observe <window_id> --screenshot` before acting.
- CLI — check the installed version and run the documented example in an isolated directory.
  Record the exit status and verify the resulting file or state.

Use the project's equivalent when these tools do not apply. If you cannot run the path, report the exact gap and the check that would resolve it.
Use only the access in scope. Keep test material local unless its destination is authorized.

## Pass work between skills

Pass the audience, situation, one promise, supporting action and result, constraints and next action in plain text.
Include the source record and any open question with the internal notes. No shared file or earlier skill run is required.
A copy or media request ends with the requested artifact. Publication, outreach and ad spend require their own authority.
