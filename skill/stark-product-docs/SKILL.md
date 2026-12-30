---
name: stark-product-docs
runtimes:
  - claude
  - codex
description: >-
  Use when writing, testing or organizing documentation for people who use
  a product. Covers onboarding tutorials, how-to guides, troubleshooting,
  reference pages, explanations, screenshots and audits for outdated steps.
argument-hint: "[task, page or docs folder] [write, update or audit]"
---

## Help

If `$ARGUMENTS` contains a standalone `--help`, `-h` or `help`, follow
[standard help](../../standards/help.md), then stop.

## Arguments

- Use the task, existing page or documentation set in the request.
- For an audit, report findings. For a new page or an update, produce the finished content.

# Write for the person at the controls

Start with [product evidence](../../standards/product-evidence.md).
Identify the reader, where they start, what they can already do and what a successful finish looks like.
Check the supported release, platform and permissions. Keep the project's terminology and publishing format.
Leave internal feature inventories to `stark-product:features` and agent instructions to `stark-agent-docs`.

## Match the page to the question

Use the [Diátaxis framework](https://diataxis.fr/) to pick the main purpose.

| Reader's question | Page | Test of the page |
|---|---|---|
| Can I try it? | Tutorial | A newcomer follows one safe example, sees progress and can remove the sample. |
| How do I finish this job? | How-to | A user can start at the named state, choose the right path and check the result. |
| What values can I use? | Reference | A reader can find one field, its default, accepted values, limits and failure behavior without reading the rest. |
| Why does this happen? | Explanation | A reader can predict what changes in a second case and explain why. |

For a mixed README, keep a short route to the first result. Link out when a second task interrupts it.
For troubleshooting, lead with the symptom. Give a check that distinguishes likely causes, then a fix and a way to know it worked.

## Follow the steps

1. Try the task from the state the reader will have. Note every hidden prerequisite and unexpected prompt.
2. Use the exact control names. Put consequences before the action that can cause them.
   Give one action per step. Say what changes on screen or in the output when the reader needs to check progress.
3. Add a screenshot only where the reader could choose the wrong control or mistake one state for another.
   Use the real build with test data. Keep enough context to find the control. Check the target at the published size.
   Describe the relevant state in alt text. Keep the procedure usable without images, color or a mouse.
4. Start again and follow only the written instructions. Test the likely wrong turn and the recovery where safe.
   Check the result independently. A click alone proves little. Run the project's link, example and build checks where applicable.

Use Simplified Technical English for procedures. Keep instructions within 20 words and descriptive sentences within 25.
Use the same word for the same thing. Preserve commands, labels and literal output.
For example, replace “Process the changes as usual” with “Choose **Preview**. Check that the preview lists four orders.”

## Maintain the route

For a set of pages, trace one common task from the entry page through the next action.
Map each gap to the place the reader first needs it. Include missing routes, dead ends and stale cross-links.
When behavior changes, search for the old label, option or default in examples, translations, images and videos.
Update the source of generated reference pages. Preserve existing URLs or give the redirect in the migration notes.

For an audit, lead with what stops the reader. Give the location, observed mismatch, effect and exact repair for each finding.
For new prose, deliver the page first. Keep test conditions, skipped checks and the event that should trigger a recheck in separate notes.
Pass the verified steps and visible outcome to `stark-product-demo` when a walkthrough is useful.

## Credits

Daniele Procida's [Diátaxis](https://diataxis.fr/) and [Diátaxis Documentation](https://github.com/jrajasekera/diataxis-documentation)
([CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)) informed the page types and verification.
[Diátaxis Writer](https://github.com/tronghieu/agent-skills/tree/main/skills/diataxis-writer) by Hieu T. Luu
and [Guidewright](https://github.com/TurboDocx/guidewright) by TurboDocx (both MIT) informed the language and walkthrough checks.
This guide uses original questions, examples and fleet procedures.
