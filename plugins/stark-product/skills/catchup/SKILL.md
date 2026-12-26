---
name: catchup
runtimes:
  - claude
  - codex
description: "Pull the latest code from main, summarize recent changes in product-friendly terms, and report the health of .product/ (what exists, what is fresh, what is stale, what is missing)."
argument-hint: "[since]"
---

<!-- From VGrss/Acumen (Apache-2.0), changed for stark-product. See NOTICE.md. -->

## Help

If `$ARGUMENTS` holds a standalone `--help`, `-h` or `help`, follow [standard help](../../docs/help.md), then stop.

## Arguments

- `[since]`: the start of the time range. With none: the last pull, or 7 days.

## Purpose

Product people working on top of a codebase need to stay current with what engineers shipped — without risking the product context they've built up. This skill pulls the latest code and translates recent changes into product language.

## Step 1: Protect product context

`.product/` is a part of the repo, so a pull merges it like code. Before the pull, run `git status --short .product`. When it lists files, name them to the user: they are work that no commit holds yet.

## Step 2: Pull latest code

1. **Check for uncommitted changes** with `git status`. If there are local changes to tracked files:
   - Run `git stash` to save them
   - Note that changes were stashed so you can report this later
2. **Pull from main**:
   ```bash
   git pull origin main
   ```
3. If there were stashed changes, run `git stash pop` and report any conflicts. Never settle a conflict in `.product/` by taking one side: show both versions to the user.

## Step 3: Summarize what changed

Determine the time range:
- If the user provided a `[since]` argument (e.g., "last week", "since Monday", "3 days"), use it
- Otherwise, use the last time the user could have synced — check `git reflog show --date=relative` for the previous pull, or default to **last 7 days**

### Gather changes

```bash
git log --since="<date>" --merges --oneline
git log --since="<date>" --no-merges --oneline
```

Also check for recently merged PRs if `gh` is available:

```bash
gh pr list --state merged --limit 20 --json number,title,body,mergedAt,author
```

### Write the summary

Organize changes into a product-friendly summary. Do NOT just list commits — translate them:

- **What shipped** — new capabilities, visible changes, things users/stakeholders would notice
- **What improved** — performance, reliability, UX refinements
- **What was fixed** — bugs that were resolved
- **Under the hood** — refactors, infra, CI changes (keep brief, 1-2 lines max)

Rules:
- Lead with what matters to product people, not engineers
- Skip commit-level detail — group by theme
- Name the PRs/authors where relevant so the PM knows who to talk to
- If `.product/features/` exists, reference which features were touched (match changed files against each feature's routes, tests, and events)
- Flag anything that might affect product context files (new features that need `/stark-product:features` update, changes that affect personas, etc.)

## Step 4: Snapshot product-context health

Run `product_docs.ts context` (see /stark-product:thinking). Its output is the Context health block: paste it as-is. Don't open files to summarize them, and don't recompute dates or counts. If health is FAIL, add one **Flags** line naming what failed: drift the pull introduced, a broken state machine rule, or a stale index.

## Step 5: Suggest next actions

Combine code changes and context health. Suggest at most 3, only when there's a real signal:

From code changes:
- New feature shipped, or checker reports drift → `/stark-product:features` to update the map
- Metrics-related changes → `/stark-product:diagnose` to check KPI health and surface problems/opportunities
- Major release → `/stark-product:changelog` to write release notes
- Competitive-relevant change → `/stark-product:scout` to update positioning

From context health:
- The old layout → `product_docs.ts migrate --write`, and not `/stark-product:teach`
- No `.product/product.md` → `/stark-product:teach` to set up
- Missing core file (personas/features/value) → the corresponding skill
- No `sources.md` → "Data-dependent skills (`/stark-product:diagnose`) need this"
- Most files stale → "Refresh the affected context skills before relying on them"

## Output format

```
## Sync complete

**Branch:** main
**Updated:** <previous HEAD>..<new HEAD> (<N> commits)
**Product context:** <the files of .product/ that the pull changed, or "no change">

## What changed <since>

### Shipped
- ...

### Improved
- ...

### Fixed
- ...

### Under the hood
- ...

## Context health

<product_docs.ts context output, verbatim>
Flags: <only if health is FAIL>

## Suggested next steps
- ...
```

If `product_docs.ts context` exits 2, the Context health block is one line. When it says that the repo has the old layout, print that line as it is. Otherwise: "No product context yet — run `/stark-product:teach` to set up." Keep the whole summary scannable in 30 seconds.
