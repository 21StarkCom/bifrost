---
name: stark-product-marketing
runtimes:
  - claude
  - codex
description: >-
  Use when positioning a product, choosing whom to sell it to, or writing
  a product pitch, store listing or landing page copy. Use for a weak value
  proposition or a feature list that needs a reason to buy.
argument-hint: "[product or draft] [audience, channel or desired action]"
---

## Help

If `$ARGUMENTS` contains a standalone `--help`, `-h` or `help`, follow
[standard help](../../standards/help.md), then stop.

## Arguments

- Use the named product or draft. Otherwise use the product in the conversation or current repo.
- Respect any audience, channel and desired action the user gives.

# Find the reason to choose

For a small edit, preserve the author's argument and fix the requested part.
For a pitch, use [product evidence](../../standards/product-evidence.md) to anchor the message in a real task.
A request for campaign ideas belongs to `stark-creative-director`. A guide for someone already using the product belongs to `stark-product-docs`.

## Pick the moment

1. Find a recent occasion when someone had to act. What happened just before they reached for a solution?
   Use customer language where available. Mark inferred needs as assumptions in the notes.
2. Compare plausible audiences by frequency of that moment, cost of leaving it alone and strength of proof.
   Choose the one you can reach with the requested format. If someone else pays, separate their concern from the user's.
3. Name the current workaround, including doing nothing. What makes it worth keeping? What makes a switch risky?
   Look for an action the product changes and the new choice this gives the person.
4. Write one plain sentence that connects that action to the result. Challenge it with the strongest reason to stay put.
   If setup or a limitation changes the decision, put it near the promise or call to action.

## Write the actual copy

Start where the audience is. A new visitor needs to recognize the problem.
A visitor comparing options needs to see the decisive difference and its proof.
A returning user may only need the new action.

- For a spoken pitch, give the words a person can say. End on a result the listener can picture.
- For a store listing, put the task and product category in the opening. Name prerequisites before installation.
  Check the actual field limits when preparing a submission.
- For a landing page, write the headline, supporting line, proof and a specific next action.
  Place the answer to the main objection where it first arises.
- For an existing draft, keep a distinctive phrase that says something true.
  Replace unsupported savings, superlatives or customer counts with a demonstrable action.

For example, a fictional shared printer holds a job until someone enters its code.
“Only you can collect your payslip” assumes the machine can tell who takes the paper.
Keep the promise within the evidence.

> **Print your payslip when you get there.**
>
> Send it to the shared printer. Enter your code at the printer to start the job.

## Deliver and test

Lead with the finished copy. For positioning work, add a short internal note on the chosen reader, alternative, reason to switch and evidence.
Give `stark-creative-director` the moment of hesitation and the visible proof.
For a message test, change one thing. Name the comparison, audience, measure and result that would reverse your recommendation.
For example, compare two headlines with the same signup link. Count first completed jobs per visitor, including visitors who never sign up.
Keep proposed tests separate from results.

## Credits

Corey Haines's [Marketing Skills](https://github.com/coreyhaines31/marketingskills) (MIT) informed the choice of audience,
objection handling and test design. See `product-marketing`, `copywriting` and `ad-creative`. The instructions and example here are original.
