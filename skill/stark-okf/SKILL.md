---
name: stark-okf
runtimes:
  - claude
  - codex
description: >-
  Use before you write, correct, split or delete a note of the main vault by
  hand, when you make or change an OKF bundle, and when a task names OKF (the
  Open Knowledge Format).
---

## Help

If `$ARGUMENTS` contains a standalone `--help`, `-h`, or `help`,
follow [standard help](../../standards/help.md), then stop.

## Arguments

None.

# stark-okf

A note of the main vault has OKF keys. `brain` writes its own notes in this form. These steps are for a note by hand.

1. Search: `brain search "<words>" --vaults main --json`. When a note has the subject, correct that note. Else write a new one.
2. Write the fact, and add its source to `sources` when no entry has that place yet. To cite it at the fact, write all three: `[^x]`, a line `[^x]: <words>`, and `id: x` in its entry.
3. Correct each other note and each `description` that your change makes false.
4. In a bundle, write the index again (below).
5. Run `brain sync`, `brain validate` and the secret scan of the vault's `CLAUDE.md`. Correct your own notes, and run `brain sync` again.
6. Commit your notes, and only yours.

## The form

```markdown
---
id: research-tea-watering
type: research
schema_version: 2
title: "Tea watering plan"
description: "How much water each row of tea gets, and on which days."
created: 2026-12-23
updated: 2026-12-23
tags: [tea]
classification: internal
sources:
  - id: grower
    resource: "https://example.com/tea/water"
    date: 2026-12-23
---

# Tea watering plan

Each row gets 20 litres on Monday and on Thursday.[^grower]

[^grower]: A grower's guide to water
```

- Put `title`, `description` and `resource` in double quotes. A colon or an `@` in plain words can stop the sync of the whole vault.
- `description` is one sentence that says what the note answers. It holds no number, date or state, so an edit does not make it false.
- Each source has a `resource`. It is one of these, and never one single word:
  - a URL that you opened, with no user, password or signature.
  - for a file in a clone of a GitHub repository, its URL and not its path: `https://github.com/<owner>/<repo>/blob/HEAD/<path>`. `git -C <folder> remote get-url origin` tells if the clone is from GitHub.
  - `a local file, <path>` for a file in no such clone, with `~` for the home folder.
  - words that name who said it and where: `Mira, in a call`, or `the operator, in a session`.
  - `an unknown source`, when nobody told you. It is better than a guess.
- `date` is the day on which you read or heard it.
- A current note has no `status`. Write no `confidence`, `generated` or `verified`.

## A bundle

A bundle is a folder whose `index.md` has `okf_version`. Each fact is in a note, never in the index. Its notes link with Markdown links, and name each linked note in `related` too. A bundle holds no other bundle. The folder of a bundle that somebody else made does not go into the main vault: it gets a vault of its own, with `profile: docs` in the config of `brain`.

- Write the index: `bun --cwd=/ "<base directory of this skill>/okf-index.ts" "<absolute folder>" --write`. It names each note with no `description`: write one, and run it again.
- Check the bundle, on a Mac: `uv run --directory / --no-project --with pyyaml==6.0.5 https://raw.githubusercontent.com/open-knowledge-format/open-knowledge-format/527e81aff55992be21507e97004286789126f88c/skills/okf-generate/scripts/validate.py "<absolute folder>"`. Correct each error. `I203` is no fault. `W125` says that the new `index.md` has no `okf_version` yet: add `okf_version: "0.3"`.
