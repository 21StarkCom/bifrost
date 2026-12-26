---
name: cheatsheet
runtimes:
  - claude
  - codex
description: "Print a one-screen card of the stark-product skills, by the moment you need them."
---

<!-- From VGrss/Acumen (Apache-2.0), changed for stark-product. See NOTICE.md. -->

## Help

If `$ARGUMENTS` holds a standalone `--help`, `-h` or `help`, follow [standard help](../../docs/help.md), then stop.

## Arguments

No arguments.

Print this card as it is, in a code block, with nothing before or after it. On Codex, write `$name` in place of `/stark-product:name`.

```
STARK-PRODUCT: product context and docs, in .product/

CONTEXT       what we know about the product
  teach           set up .product/ once, from the code and your answers
  persona         who uses it, by behavior
  scout           who else gets hired for the same job
  features        what exists, how people reach it, what proves it works
  value           which metric proves the value for each persona
  brand           DESIGN.md: the visual identity, for coding agents

AUDIT         what is wrong, and what is strong
  orientation     does the product match its thesis?
  diagnose        what is broken, and what deserves more
  defensibility   what is hard to copy

IDEATE        many shapes before one choice
  workshop        diverge on a problem, then pick

CRAFT         decide and write it down
  roadmap         a sequence of bets
  increment       one spec, ready to build
  critique        is this doc ready?

COMMUNICATE   tell the right people
  narrate         one topic for one audience
  changelog       what changed, for users

META
  catchup         pull main, what shipped, and the health of .product/
  thinking        the method and the checker that the others use
  cheatsheet      this card

Start with /stark-product:teach. Then /stark-product:diagnose, then /stark-product:workshop.
```
