---
name: stark-factory-doctor
runtimes:
  - claude
  - codex
description: >-
  Use when you set up stark-factory, or when a factory run fails on a missing tool
  or sign-in. Checks each part the factory needs on this machine and prints the
  fix of each part that fails.
argument-hint: ""
---

## Help

If `$ARGUMENTS` holds a standalone `--help`, `-h` or `help`, follow [standard help](../../docs/help.md), then stop.

# stark-factory-doctor

Check the setup of stark-factory on this machine. The plugin's `tools/factory_doctor.ts` runs each check (its `--help`
lists them) and prints one line each: `✅` it passes, `❌` it fails, with its fix, `⚠️` an optional part is missing,
with its fix, or `➖` it does not apply. It only reads: the person who runs it runs each fix.

## Arguments

No arguments. Run it in the checkout of the repo you will work in: one check reads ticketctl's map of that repo.

## Steps

1. Run it, with this skill's folder in place of `<base directory>` (Codex names the SKILL.md path, under a root alias
   such as `r0`: drop the `/SKILL.md`). It exits 0 with no red line, and 1 with one or more:

   ```sh
   node "$(realpath "<base directory>/../../tools")/factory_doctor.ts"
   ```

2. Report each line as it printed, then the count of red lines.
