# Bifröst

Sixty-five skills and the TypeScript tools they call, served straight from this tree as a ten-plugin Claude Code marketplace, beside four Claude Code mods. There is no build step: `skill/<name>/SKILL.md` is the artifact, and it ships when its PR merges.

**Status:** a public repo and a one-user personal playground. It is not production, and nothing here promises support to anyone but its author.

It exists so that one operator's way of working (how a ticket is written, a spec gated, a PR reviewed and merged, a session opened and handed over) lives in one place as skills any agent can run. Claude Code is the only install target. The skills are runtime-neutral, except /stark-memory, which tidies Claude Code's own auto-memory: Codex runs the same `skill/` + `tools/` trees (`/stark-session` is `$stark-session` on Codex), and Codex and Gemini are also dispatched as review agents.

It absorbed the stark-skills repo, which is archived.

## The legend of bifrost: The Burning Bridge

*The Rainbow Road Between Source and Session*

**The name.** Bifröst (Bilröst in Grímnismál) is the burning, three-coloured rainbow bridge that joins Midgard, the world of humans, to Asgard. Heimdall guards it from Himinbjörg, the gods ride over it daily to hold court at the Well of Urðr, and it is fated to shatter at Ragnarök when the sons of Muspell ride across (Gylfaginning).

The rainbow bridge is how the gods reach the world, and bifrost is how the operator's craft reaches every agent. One public source tree holds the skills and the tools they call, served straight from the tree as a ten-plugin Claude Code marketplace, with no build step. Cross the bridge and you meet the stark-factory crew. `/orchestrator` takes an epic and drives it with one Executor per ticket. `/executor` owns a single ticket through the whole spine. `/solo-agent` carries a ticket alone, with no Orchestrator at all, and `/supervisor` rides ahead of a column of epics, one Orchestrator for each. Their tickets wait in Jira or ClickUp behind ticketctl, their horses are [mux-control](https://github.com/21StarkCom/mux-control)'s tabs, valkyrie, from [idun](https://github.com/21StarkCom/idun), launches them, and their PRs pass through gh or ghx. Beyond them wait a spec-to-code pipeline, a jury of Claude, Codex and Gemini, and a review poster that never posts the same review twice. When code must die, `/stark-bury` carries it down to [nastrond](https://github.com/21StarkCom/nastrond). The quest stepped onto the bridge. The Orchestrator called an Executor, and valkyrie saddled up.

**Supporting cast.** Every crossing passes a sentry: [.github](https://github.com/21StarkCom/.github), the org's public front door and home of this saga, hosts the one reusable gitleaks workflow that more than forty fleet repos pin by SHA, scanning only the commits a change brings.

← [yggdrasil](https://github.com/21StarkCom/yggdrasil) · [The saga](https://github.com/21StarkCom/.github/blob/main/fleet/saga.md) · [mux-control](https://github.com/21StarkCom/mux-control) →

---

## Quick Start

```bash
# In Claude Code: add the marketplace, then install the plugins you want
/plugin marketplace add 21StarkCom/bifrost
/plugin install stark-ops@bifrost        # + stark-plan, stark-implement, stark-analyze, ...

# Start a work session (context loading, health checks, briefing)
/stark-session start

# Write a spec you gate, then let it be built
/stark-author "my feature"
/stark-build docs/specs/2026-01-01-my-feature-spec.md

# Review the change before it merges
/code-review xhigh --fix

# End the session (tests, merge, push)
/stark-session end
```

Every skill answers `--help` (`/stark-session --help`): it prints its purpose, usage and arguments and runs nothing.

## Install

### From the marketplace

Every skill entry in `.claude-plugin/marketplace.json` but stark-factory and stark-product points at `./`, so an installed plugin is this repo's own tree, with its skills restricted to that plugin's `skills:` list. Those two have their own folder and find their tools in it, so `/plugin install stark-product@bifrost` needs nothing else, and stark-factory has its own install: see [stark-factory](#stark-factory). A protocol-only skill needs nothing beside it. A skill that calls a tool resolves it through `${CLAUDE_PLUGIN_ROOT:-$HOME/.claude/code-review}`, and Claude Code (measured at 2.1.284) neither sets `CLAUDE_PLUGIN_ROOT` in a skill's shell nor substitutes that fallback form. So those skills find their tools through the checkout links in [From a checkout](#from-a-checkout), and a marketplace install still needs them.

```
/plugin marketplace add 21StarkCom/bifrost
/plugin install stark-analyze@bifrost    # then stark-plan, stark-implement, stark-ops, ...
/plugin install stark-constitution --marketplace 21StarkCom/bifrost
/plugin install stark-design --marketplace 21StarkCom/bifrost
/plugin install stark-implement --marketplace 21StarkCom/bifrost
/plugin install stark-plan --marketplace 21StarkCom/bifrost
/plugin install team-plan --marketplace 21StarkCom/bifrost
/plugin install stark-write --marketplace 21StarkCom/bifrost
/plugin update  stark-analyze@bifrost    # re-fetch after an entry's version moves
```

An installed plugin re-fetches only when its entry's `version` changes. Installs are keyed by version under `~/.claude/plugins/cache/`, so an edited skill under an unchanged version never reaches the machine.

### stark-factory

stark-factory is a self-contained plugin in `plugins/stark-factory/`. One install also brings its two helpers: the stark-factory-progress pane and the Interview mod. Its skills find their tools in their own folder, so it needs no checkout links.

The Evinced guide page, [stark-factory: Let agents carry your tickets to done](https://evinced.atlassian.net/wiki/spaces/RD/pages/4115136621), shows the install from the Evinced internal marketplace, the setup, a first run and an epic run.

These steps run on a new Mac with no Homebrew, as checked on macOS 27. Skip each step that your Mac has done already.

0. Install Homebrew and Claude Code, sign in to Claude, and give git your name. Open a new terminal after the two `echo` lines.

   ```
   /bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"
   echo 'eval "$(/opt/homebrew/bin/brew shellenv zsh)"' >> ~/.zprofile
   curl -fsSL https://claude.ai/install.sh | bash
   echo 'export PATH="$HOME/.local/bin:$PATH"' >> ~/.zshrc
   claude auth login
   git config --global user.name "<your name>"
   git config --global user.email "<your GitHub email>"
   ```

1. Install it:

   ```
   /plugin marketplace add 21StarkCom/bifrost
   /plugin install stark-factory@bifrost
   ```

2. Answer the options dialog: the Executors an Orchestrator keeps alive (3), the GitHub CLI (`gh` or `ghx`), and the Slack List switch (off). `/plugin configure stark-factory@bifrost` changes them later. The skills read them on Claude and on Codex through the plugin's `tools/factory_options.ts`: [the options doc](plugins/stark-factory/docs/options.md) says what each one changes.
3. Sign in to GitHub first: the GetEvinced tap is a private repo, so `brew tap` clones it with your GitHub login. Then install the CLIs from the tap, and write the ticketctl config:

   ```
   brew install gh
   gh auth login
   gh auth setup-git
   brew tap getevinced/tap
   brew install jq node tmux GetEvinced/tap/ticketctl GetEvinced/tap/valkyrie GetEvinced/tap/muxctl GetEvinced/tap/ghx
   ticketctl config init
   ```

   With the GitHub CLI option at `gh`, `ghx` is optional: without it, an Orchestrator skips the branch cleanup at the end of its run. Add `GetEvinced/tap/slackctl` for the Slack List. A formula of the same name from `21StarkCom/tap` blocks its install: run `brew uninstall <formula>` first. A worker opens its tab in cmux, or else in tmux: with no cmux, start each worker from inside a tmux session.

   For Codex workers, install Codex from npm and sign in: `npm install -g @openai/codex`, then `codex login` (`codex login --device-auth` on a machine with no browser). Do not use the Homebrew cask: on a clean Mac its `codex-code-mode-host` hung, and each tool call failed with `gRPC code-mode host timed out waiting for session opening response`.

   Then give ticketctl a sign-in for your tracker. Make a key on the tracker's own page, and write it to the `key_file` that `~/.config/ticketctl/config.toml` names, at mode 0600:

   - **Jira:** make an API token at `https://id.atlassian.com/manage-profile/security/api-tokens`. The file holds two lines: `JIRA_EMAIL=<your Atlassian email>` and `JIRA_READ_PAT=<the token>`.
   - **ClickUp:** copy your personal API key from ClickUp's Settings, under Apps. The file holds one line: `CLICKUP_API_KEY=pk_<key>`. Set `team_id` under `[clickup]` too.

   In the same config, name each ticket prefix under `[providers]`, such as `EI = "jira"`, and map each repo that you work in under `[jira.repos]` or `[clickup.repos]`. `ticketctl user me` prints your account when the sign-in works.
4. Run the doctor in the checkout of a repo that you will work in (`gh repo clone <owner>/<repo>`): `/stark-factory:stark-factory-doctor` (`$stark-factory-doctor` on Codex). Its tool, `tools/factory_doctor.ts`, prints one line for each check and the fix of each red one, and exits 1 on a red line. On Codex, when `~/.agents/skills` lacks a factory skill, its `codex:` line prints the command that links it.
5. Accept Claude's bypass warning once. A worker runs Claude with `--dangerously-skip-permissions`, and its first launch waits at a warning that nobody answers. Run `claude --dangerously-skip-permissions` once and pick "Yes, I accept", or add `"skipDangerousModePermissionPrompt": true` to `~/.claude/settings.json`.
6. For Codex workers, set up agent-seats: valkyrie runs each Codex worker through it, on a saved account, with a model from idun's catalog.

   ```
   brew install GetEvinced/tap/idun GetEvinced/tap/agent-seats
   idun agents sync --yes
   agent-seats codex add <name>
   agent-seats codex use <name>
   ```

   `agent-seats codex add` signs in with your browser again, so the account has its own login. Do not give it `--auth-file ~/.codex/auth.json`: two clients that share one login spend each other's refresh token. agent-seats keeps the login in your login keychain. Over SSH the keychain is locked: run `security unlock-keychain` in the session that starts tmux, since each worker inherits the session of the tmux server.

On Claude, a factory worker asks the operator its questions in the Interview pane (its `ask` tool) and keeps working; on Codex, or with no pane, it ends its message on a `Needs you` line. [The charter](plugins/stark-factory/docs/charter.md#ask) holds the rule.

Eval cases in `plugins/stark-factory/evals/` guard the skills: a launch, a `prompt` event, a question round trip, a blocked exit, a merge hold, a stop, an Executor's release ask, the Orchestrator's release word and an Executor's check of only what its ticket changes. Run them with `claude plugin eval plugins/stark-factory` (add `--trust-plugin` with no TTY); each run's output goes to `evals/results/`, which git ignores. An eval run loads only the plugin under test, so each case ships two stub manifests in its `deps/` that satisfy the plugin's `dependencies`.

### From a checkout

Running a tool straight from a clone needs five links under `~/.claude/code-review` (`tools`, `scripts`, `standards`, `prompts`, `config.json`), each pointing into the checkout. The table that declares them is `MANAGED_LINKS` in `tools/asset_links_lib.ts`.

```bash
node tools/asset_links.ts --check      # report the five links
node tools/asset_links.ts --install    # create or repair them
```

The global config in [Config Hierarchy](#config-hierarchy) is one of those links. From a checkout, a tool also runs directly. For example, this publishes a `/code-review` findings payload on a PR as one anchored review:

```bash
node tools/findings_review_post.ts --repo ORG/REPO --pr 42 --findings findings.json
```

Codex reads the same skills from a clone: idavoll links them in at session start, all but the Claude-only /stark-memory.

## Skills

65 skills in ten plugins. Each skill's `SKILL.md` is its own documentation.

### stark-plan: spec and ticket authoring

| Skill | What it does |
|---|---|
| [`/stark-author`](skill/stark-author/SKILL.md) | A human-gated spec and task DAG in one session: recon, a plain-language interview, one advisory pass, your sign-off, then a spec PR that it merges, and the epic's tickets. |
| [`/stark-ticket`](skill/stark-ticket/SKILL.md) | A short checklist for a ticket someone else can pick up: a twin check, alfred's headings, prose in ASD-STE100 Simplified Technical English, no guessed claims. Loads on its own before `alfred task start`/`task new`. |

### team-plan: team planning

Write or rewrite one Jira ticket. Use `--review` for findings and a local draft without Jira changes.
Each skill checks the evidence and requires an independent read before a write.
Use `/team-plan:team-task` in Claude Code or `$team-task` in Codex.

| Skill | What it does |
|---|---|
| [`/team-area`](skill/team-area/SKILL.md) | Define what the team owns, how to measure health and when to act. |
| [`/team-seed`](skill/team-seed/SKILL.md) | Collect the data for a draft Objective and get the team's Go before it commits. |
| [`/team-objective`](skill/team-objective/SKILL.md) | Set one outcome, its Key Results and a measure that must stay within limits. |
| [`/team-epic`](skill/team-epic/SKILL.md) | Link one result to a Key Result. Give 3 to 5 checks, a weekly signal and a stop rule. |
| [`/team-task`](skill/team-task/SKILL.md) | Give the first action and a check for each result. |
| [`/team-bug`](skill/team-bug/SKILL.md) | Show the failure, the expected result and a test that detects the defect. |

### stark-product: product context and docs

These skills keep what you know about a product, and the docs that you write about it, in one folder of its repo: `.product/`. They come from the open-source [Acumen](https://github.com/VGrss/Acumen) by Victor Gross ([notice](plugins/stark-product/NOTICE.md)). A repo with the old `.acumen.md` moves with `product_docs.ts migrate --write`.

| Skill | What it does |
|---|---|
| [`/stark-product:teach`](plugins/stark-product/skills/teach/SKILL.md) | Sets up `.product/` once, from the code and your answers. Start here. |
| [`/stark-product:persona`](plugins/stark-product/skills/persona/SKILL.md) | Personas by behavior, at most five. |
| [`/stark-product:scout`](plugins/stark-product/skills/scout/SKILL.md) | A map of the competitors, spreadsheets and doing nothing included. |
| [`/stark-product:features`](plugins/stark-product/skills/features/SKILL.md) | One file for each feature and each state machine, checked against the code. |
| [`/stark-product:value`](plugins/stark-product/skills/value/SKILL.md) | The metric that proves the value for each persona. |
| [`/stark-product:brand`](plugins/stark-product/skills/brand/SKILL.md) | `DESIGN.md`, the visual identity for coding agents. |
| [`/stark-product:orientation`](plugins/stark-product/skills/orientation/SKILL.md) | Does the product match its thesis? Do the context files agree? |
| [`/stark-product:diagnose`](plugins/stark-product/skills/diagnose/SKILL.md) | What is broken, and what deserves more, from data. |
| [`/stark-product:defensibility`](plugins/stark-product/skills/defensibility/SKILL.md) | What is hard to copy, with a hard challenge of each moat. |
| [`/stark-product:workshop`](plugins/stark-product/skills/workshop/SKILL.md) | Many different shapes for one problem, before a choice. |
| [`/stark-product:roadmap`](plugins/stark-product/skills/roadmap/SKILL.md) | A sequence of bets, or the triage of a backlog. |
| [`/stark-product:increment`](plugins/stark-product/skills/increment/SKILL.md) | One spec that is ready to build, with its proof. |
| [`/stark-product:critique`](plugins/stark-product/skills/critique/SKILL.md) | A score, the riskiest assumptions and a verdict for a spec or a roadmap. |
| [`/stark-product:narrate`](plugins/stark-product/skills/narrate/SKILL.md) | One topic, written for one audience. |
| [`/stark-product:changelog`](plugins/stark-product/skills/changelog/SKILL.md) | What changed, in the words of the users. |
| [`/stark-product:catchup`](plugins/stark-product/skills/catchup/SKILL.md) | Pulls `main`, says what shipped, and shows the health of `.product/`. |
| [`/stark-product:thinking`](plugins/stark-product/skills/thinking/SKILL.md) | The method and the checker that the other skills use. |
| [`/stark-product:cheatsheet`](plugins/stark-product/skills/cheatsheet/SKILL.md) | A one-screen card of these skills. |

### stark-implement: autonomous build

| Skill | What it does |
|---|---|
| [`/stark-build`](skill/stark-build/SKILL.md) | Implements an accepted spec on a draft PR it opens first: one fresh headless session per task, gated by hooks the agent cannot edit, one commit per green task, one cross-vendor advisory review and exactly one fix round. The PR is marked ready and merged only when everything is green and no medium+ finding is left open. |

The pipeline has two stages: you gate the spec at `/stark-author`, and checks gate the code in `/stark-build`. There is no LLM-reviewing-LLM loop between them, by design: the loops that used to sit there burned tokens without converging.

### stark-analyze: reviews and plans

| Skill | What it does |
|---|---|
| [`/stark-refactor-plan`](skill/stark-refactor-plan/SKILL.md) | Inspects a repo and writes `REFACTOR_PLAN.md` + `REFACTOR_BACKLOG.json`, a phased, file-by-file plan. Planning only; never touches source. |
| [`/stark-terraform-review`](skill/stark-terraform-review/SKILL.md) | Multi-agent Terraform / OpenTofu review, cross-validated, with host scanners as evidence. |
| [`/stark-terragrunt-review`](skill/stark-terragrunt-review/SKILL.md) | Multi-agent Terragrunt review: include/dependency/generate/remote_state, mock outputs, DAG cycles, state isolation. |
| [`/stark-logging`](skill/stark-logging/SKILL.md) | Guidance for adding, changing or reviewing application logging: levels, structure, what a useful line carries. |
| [`/stark-fresh-eyes`](skill/stark-fresh-eyes/SKILL.md) | One zero-context subagent re-verifies a doc's claims by a different method and reports defects only. Never a second round. |

### stark-ops: sessions, releases and operations

| Skill | What it does |
|---|---|
| [`/stark-session`](skill/stark-session/SKILL.md) | `start`: context, git state, health checks, a briefing. `end`: tests, merge, push. |
| [`/stark-handover`](skill/stark-handover/SKILL.md) | Saves and resumes a numbered handover chain per task, so a new session needs no recap. |
| [`/stark-release`](skill/stark-release/SKILL.md) | CHANGELOG review → version bump in a release PR → tag on the merge commit → GitHub Release. |
| [`/stark-gha-cost`](skill/stark-gha-cost/SKILL.md) | Diagnoses and cuts GitHub Actions and Advanced Security billing for an org or enterprise. |
| [`/stark-bury`](skill/stark-bury/SKILL.md) | Retires code into the nastrond graveyard: bury before delete, and every step that cannot be undone waits for the operator. |
| [`/stark-memory`](skill/stark-memory/SKILL.md) | Audits and tidies Claude Code auto-memory under its load and recall caps. Dry-run by default; `--apply` writes. |
| [`/stark-rich-text`](skill/stark-rich-text/SKILL.md) | Names the command for rich text: Markdown through `slackctl send` for Slack, `frigg atlassian issue` or `ticketctl` (with its Jira directives) for Jira, and Markdown as it is for GitHub. No code that builds Block Kit or ADF. Loads on its own before an agent writes such text. |
| [`/stark-office`](skill/stark-office/SKILL.md) | Sends Office and PDF work to the plume tools: the `plume-xlsx` recipes to read, edit, prove and make a workbook, and `--help` for `plume-docx`, `plume-pptx`, `plume-pdf` and `plume-font`. No Python. Loads on its own when a task has such a file. |
| [`/stark-okf`](skill/stark-okf/SKILL.md) | The form and the steps for a note that a session writes by hand in the main vault, and for a bundle: a folder of notes with an index, in the Open Knowledge Format (OKF). Its `okf-index.ts` writes the index. Loads on its own before such a write. |

stark-ops also ships three hooks, all declared on the stark-ops entry of the manifest, so they install and update with that plugin:

- A PostToolUse `tools/fact_routing_hook.ts` runs when a Write or Edit touches an auto-memory file, and advises the model where the fact belongs. It takes the fleet's repo names from the vault-ecosystem checkout, and says so when it finds none and falls back to its built-in list. It is the safety net behind `/stark-memory`.
- A PreToolUse `tools/rules_gate_hook.ts`, the agent-doc gate, runs before a Bash call to `ghx pr-merge`. It triages the agent files the PR changes with `tools/rules_audit.ts --playbook`, at the PR head commit and at its merge base, and denies the merge only on a RED clause that the PR adds. A RED that is on the base already does not stop it. A tool error lets the merge go on, with one warning line.
- A Stop `tools/tell_on_stop_hook.ts` counts the main agent's model turns in the transcript. Each time the count grows by 160 (`STARK_TELL_ON_STOP_TURNS` sets another whole number), it continues the session once with `additionalContext` that asks it to call `tell_librarian` for each lasting fact. Claude Code shows that ask as "Stop hook says:"; a `decision: "block"` would show as "Stop hook reported a problem". It asks only when `~/.claude.json` names a `librarian` MCP server, as `librarian install` adds. It skips headless runs (`claude -p` and the Agent SDK) and the librarian's own sessions, and any fault lets the stop go on.

`tools/ask_guard_metric.ts` measures the root rules' "Act, don't ask": each week it counts the operator's one-word replies (`go`, `yes`, `ship it`) beside a baseline week, and, from the Claude Code transcripts, the turns that end on a question, tagged (`Needs you (<tag>): …`) or untagged, with the newest untagged ones listed, since each points to a rule to fix, and, as a count of its own, the `AskUserQuestion` tool calls (one for each call, however many questions it holds), with the newest listed (`--install-schedule` sets up the Thursday Slack DM).

The weekly agent-doc sweep runs on the devbox, not as a Mac job. It triages the agent files of the fleet, each repo at `origin/HEAD`, and the memory notes: `tools/rules_audit.ts --playbook --fleet --memory --settings --self-update --save <file> --since <file>`. `--self-update` first fast-forwards the tool's own checkout on a clean `main`. `--save` writes `<file>.pending`, and `tools/rules_audit.ts --commit <file>` renames it over `<file>` once the run has done all it must with the report, so a run that fails after the triage moves no base and the next run names its new clauses again. `--since` prints only the change from the saved run in `<file>`: each new RED clause with its lines around it, each gone one, the totals and the changed model settings, in under 45,000 chars. It exits 3 only for a new RED clause. `--notify` also sends one Slack DM: the stale repos first (read from the checkout, since a fetch or read failed), then the RED files, then the files over budget.

### stark-constitution: docs, decisions and rules

| Skill | What it does |
|---|---|
| [`/stark-init-docs`](skill/stark-init-docs/SKILL.md) | Scaffolds a repo's docs layout (`docs/adr/`, `docs/specs/`, `docs/retros/`). Modes: template, backfill, upgrade, clean. |
| [`/stark-adr`](skill/stark-adr/SKILL.md) | Records and supersedes Architecture Decision Records under `docs/adr/`, through `brain adr`. |
| [`/stark-rules-optimizer`](skill/stark-rules-optimizer/SKILL.md) | Reviews one repo's agent files, or the memory notes, clause by clause against the agent-doc playbook, and writes a redline for each YELLOW and RED clause. Read-only by default; `--apply` fixes the repo through a PR that it merges, or fixes memory in place after a backup. |
| [`/stark-agent-docs`](skill/stark-agent-docs/SKILL.md) | How to write anything another agent reads, and where each line belongs: branch protection, a hook or a permission, CLAUDE.md, a `paths:` rule, a skill, memory, or nowhere. Loads on its own when an agent edits an instruction file, a skill or a doc they point to. |
| [`/stark-persona`](skill/stark-persona/SKILL.md) | Picks a persona name for the session by weighted random selection; the voice of the session does not change. |

### stark-write: product communication and long-form writing

| Skill | What it does |
|---|---|
| [`/stark-voice`](skill/stark-voice/SKILL.md) | Drafts a Slack message, reply or short note in the operator's voice. |
| [`/stark-story-edit`](skill/stark-story-edit/SKILL.md) | A full storytelling pass on a long-form post, every fact frozen. |
| [`/stark-blog-sharpen`](skill/stark-blog-sharpen/SKILL.md) | An adversarial cut pass: removes padding and the tells of machine prose. |
| [`/stark-story-judge`](skill/stark-story-judge/SKILL.md) | Cold judges, one per vendor, grade a post on an anchored rubric. Judges only; never edits. |
| [`/stark-jury`](skill/stark-jury/SKILL.md) | Runs one of the four post skills across Claude, Codex and Gemini and reconciles the results. |
| [`/stark-product-marketing`](skill/stark-product-marketing/SKILL.md) | Chooses an audience and writes a pitch, listing or landing page with evidence for the promise. |
| [`/stark-creative-director`](skill/stark-creative-director/SKILL.md) | Develops different campaign ideas and turns one into a scene and copy. |
| [`/stark-product-docs`](skill/stark-product-docs/SKILL.md) | Writes or checks user guides, tutorials, reference pages and explanations against the product. |
| [`/stark-product-demo`](skill/stark-product-demo/SKILL.md) | Scripts, records or reviews a walkthrough that shows one result. |

Start with any of the four product skills. Each can use existing `stark-product` notes or work from the product itself.
For example, try `$stark-creative-director Give me three ways to sell this product to someone who still uses a spreadsheet.`
Then try `$stark-product-demo Turn the strongest idea into a 20-second silent demo.`
Use `/` in place of `$` in Claude Code. The [evidence guide](standards/product-evidence.md) describes what to pass between skills.

### stark-design: design systems and architecture

| Skill | What it does |
|---|---|
| [`/stark-design-tokens`](skill/stark-design-tokens/SKILL.md) | Builds, names, themes and governs design tokens: the three-tier model, OKLCH scales, DTCG, Style Dictionary, contrast gates. |
| [`/c4-design`](skill/c4-design/SKILL.md) | Runs the floorplan design loop on a product's C4 model: propose a change, check and render it, show it in the studio, ask on the canvas with Huginn, accept it. Also opens the board of a playbook or a spec, writes its flow file, shows a design as a flow chart, and runs a review with questions on its nodes. |
| [`/stark-design-bible`](skill/stark-design-bible/SKILL.md) | Loads the design bible for one page type from the vault-docs clone: its index, its playbook and the rule cards that the playbook links. The builder runs each card's Check on the page before it reports done. Loads on its own when an agent builds a web page. Runs the design loop on a small surface, and `method <name>` runs one method playbook of the design job, such as `frame` or `usability-test`, and hands off each step that needs people. |

### stark-factory: ticket workers for Jira and ClickUp

| Skill | What it does |
|---|---|
| [`/orchestrator`](plugins/stark-factory/skills/orchestrator/SKILL.md) | Drives an epic or a list of tickets to done, with one Executor for each ticket, through merge and close. |
| [`/supervisor`](plugins/stark-factory/skills/supervisor/SKILL.md) | Drives a list of epics from Claude, Codex or Agy, with one Orchestrator for each epic, as the leader of each Orchestrator. |
| [`/executor`](plugins/stark-factory/skills/executor/SKILL.md) | Owns one ticket for Orchestrator or the operator through ticket → PR → review → merge → close, and reports the result to its leader. |
| [`/solo-agent`](plugins/stark-factory/skills/solo-agent/SKILL.md) | Carries one ticket alone and unattended, with no Orchestrator: confirms its own merge and close, comments the evidence on the ticket, then closes its tab. |
| [`/stark-factory-ticket`](plugins/stark-factory/skills/stark-factory-ticket/SKILL.md) | A checklist for a ticket that someone else can pick up, with one reference for each tracker (Jira, ClickUp). Loads on its own before `ticketctl task start`/`task new`. |
| [`/stark-factory-run-list`](plugins/stark-factory/skills/stark-factory-run-list/SKILL.md) | Makes a Slack List that mirrors an Orchestrator or Supervisor run, one row for each epic and each ticket, and keeps it current until the run ends. |
| [`/stark-factory-doctor`](plugins/stark-factory/skills/stark-factory-doctor/SKILL.md) | Checks each part the factory needs on this machine (Claude Code, the Interview mod, Node, the plugin's options, `gh`, ticketctl and the repo's map, valkyrie's host contract, `ghx`, `slackctl` when the Slack List is on, `jq`, cmux or tmux, and with Codex its skill links, its agent-seats account and its model in idun's catalog) and prints the fix of each part that fails. |
| [stark-factory-progress mod](mods/stark-factory-progress/README.md) | Shows a live pane of each Orchestrator, Executor and Solo agent run beside the chat: where each ticket is, and whether its worker makes progress. |

/executor and /solo-agent run the same two shared docs, so their review gate and merge path cannot drift: [the worker spine](plugins/stark-factory/docs/worker-spine.md) (bind → implement → verify live → PR → review by what it changes → merge → close) and [the stand-down contract](plugins/stark-factory/docs/stand-down.md) (`valkyrie stop` after a `done`). A worker runs its own repo's release chain, and reports a need in another repo, both by the spine's §8: an Executor reports it `blocked` to its leader, and a Solo agent comments it on its ticket and stops.

## Architecture

A skill is either protocol-only or a front end to a tool. Most are protocol-only: the SKILL.md carries the whole procedure, and stark-factory's worker family (/orchestrator, /supervisor, /executor, /solo-agent) drives fleet CLIs such as ticketctl and valkyrie from it. Some call a single-purpose tool in `tools/` (`memory_tidy.ts`, `rules_audit.ts`, `stark_session.ts`, …). The multi-agent skills call a TypeScript dispatcher, which resolves the enabled agents from config, spawns each as a headless subprocess with a credential-scrubbed env, parses the structured output, and merges the results:

```
/stark-terraform-review ─┐
/stark-terragrunt-review ─┴─→ iac_review.ts       ─→ codex, gemini (parallel, read-only)
/stark-refactor-plan ────────→ refactor_planner.ts ─→ focused subagents
/stark-jury ─────────────────→ jury.ts             ─→ claude, codex, gemini panel
```

`/code-review` findings reach GitHub through `tools/findings_review_post.ts`: one anchored `COMMENT` review, inline where the anchor falls inside a diff hunk and in the body otherwise. A rejected anchor is demoted, never dropped, and a review already on the PR is never posted twice. `iac_review.ts --pr` is the exception: it posts its own report as one body-only `COMMENT` review, with no anchors and no duplicate check, so a rerun posts again.

Everything posts through the operator's existing `gh` login as `aryeh-stark`. Each review names its models in the text.

Immutable assets (tools, prompts, config) resolve through `tools/asset_root_lib.ts` from `STARK_ASSET_ROOT`, else `CLAUDE_PLUGIN_ROOT` when it is set (a plugin hook), else `~/.claude/code-review`. Mutable state (`history/`, `sessions/`, `locks/`, …) lives under `~/.claude/code-review/` (`stateRoot()`), never in the plugin cache, so it survives a plugin update.

## Repo Structure

```
bifrost/
├── skill/                        ← one dir per skill (34 × SKILL.md)
├── tools/                        ← TypeScript dispatchers, agent CLIs, meta-tooling, tests
├── global/                       ← config.json, config-reference.md, forge_heuristics.json, prompts/{iac-review,refactor-planner}/
├── standards/                    ← shared protocols (help, preflight), doc templates, workflow guidance
├── scripts/                      ← healer_patterns.json
├── data/persona/                 ← the persona roster
├── docs/architecture/            ← the C4 model of bifrost, kept by floorplan
├── docs/operations/              ← branch-protection.md (what `main` gates on) and
│                                   source-entrypoint-help-audit.md (the entrypoint inventory
│                                   tools/source_help.test.ts checks)
├── docs/specs/                   ← this repo's own specs (each with its plan) and their .human.md briefs
├── plugins/stark-factory/        ← the stark-factory plugin: plugin.json, skills/, docs/, tools/
├── plugins/stark-product/        ← the stark-product plugin: plugin.json, LICENSE, NOTICE.md, skills/, docs/, tools/, fixtures/
├── mods/                         ← the Claude Code mods: decision-deck, interview, needs-you, stark-factory-progress
├── .claude-plugin/               ← marketplace.json: eight skill entries on ./ with disjoint skills: lists,
│                                   stark-factory and stark-product on ./plugins/<name>, and the mods
└── .github/workflows/            ← ci.yml (test, typecheck, secret scan (tree), actionlint) + secret-scan.yml
```

The eight `skills:` lists partition `skill/` by path, and a `skills:` list **restricts** discovery rather than adding to it. That holds only because there is no `skills/` directory for Claude Code to auto-discover, so `skill/` keeps its name.

## Config Hierarchy

Most specific wins:

```
~/.claude/code-review/config.json            ← global: this repo's global/config.json, through the checkout link
~/Code/.code-review/config.json              ← org override
~/Code/some-repo/.code-review/config.json    ← repo override
```

Repos can override the enabled agents and nothing else: the walk above lives only in `discoverConfig`, which preflight reads for `agents`. Every other section (`iac_review`, `runtime`, `models`, …) is read from the global config alone, so a per-repo override of one is ignored. Dispatcher rubrics live under `global/prompts/<dispatcher>/` and are shared by every agent that runs them.

## Prerequisites

- macOS
- Node.js ≥ 24 (the tools run under plain `node`)
- GitHub CLI authenticated as `aryeh-stark`
- `claude`, plus `codex` and `gemini` for the multi-agent reviews and /stark-jury, and `codex` for /stark-build's advisory review and /stark-story-judge's second judge
- `jq` for /stark-build's path-protection hook and /stark-author's ticket stamp
- `python3` for /stark-gha-cost, and for /stark-refactor-plan's JSON check (which falls back to `jq` or `node`)
- The fleet CLIs, each for the skills that call it:
  - `alfred`: /stark-ticket, /stark-author, /stark-build, /stark-bury, /stark-rules-optimizer
  - `ticketctl` 0.102.0 or later (`ticketctl providers`, `task use`, `start`, `new`, `comment`, `move`, `show`, `find`, `edit`, `set-dates`, `link`, `children`, `user me`, `user find`, for Jira and ClickUp tickets): /supervisor, /orchestrator, /executor, /solo-agent, /stark-factory-ticket, /stark-factory-run-list
  - `ticketctl` 0.118.0 or later (`task new`, `task edit`, `task comment` with Jira directives): /stark-rich-text, to send Jira text with panels, mentions and other Jira nodes
  - `slackctl` 0.1.0 or later (`slackctl auth test`, `list create`, `list item create`, `list items update`, `list access set`): /stark-factory-run-list
  - `slackctl` 0.2.0 or later (`send`, `preview`): /stark-rich-text, to send Slack text
  - `muxctl` from mux-control (`hermod`, its old name, before 0.53.0): the tab buttons of the stark-factory-progress mod. Valkyrie's host verbs run through `muxctl`.
  - `valkyrie` 0.32.0 or later with host contract 1 or 2 (`launch`, `list`, `watch` with `--stall`, `send`, `status`, `read`, `stop` and `notify`): /orchestrator, /executor, /solo-agent and /supervisor. A Codex worker, or any worker under a Codex leader, runs inside tmux on macOS.
  - `ghx` (`ghx pr-open`, `pr-merge`): /stark-bury, /stark-rules-optimizer; for /orchestrator, /executor and /solo-agent only when stark-factory's `code_host_cli` option is `ghx`, and for the cleanup at the end of an /orchestrator run
  - `frigg`: /stark-rich-text, to send Jira text (0.80.0 or later, for the Jira Markdown flags)
  - `plume` 0.10.0 or later (`plume-xlsx read --cells`, `set`, `diff`, `check`): /stark-office
  - atlas's `brain`: /stark-adr, /stark-okf
- `bun` for /stark-okf's index script, and `uv` for its check of a bundle
- stark-factory's CLIs come from the GetEvinced tap: see [stark-factory](#stark-factory), whose doctor checks them.

## Fleet Fit

bifrost is the skills layer of the 21StarkCom fleet. The rest of the fleet, by name and role:

- **alfred**: the STARK ticket board that /stark-ticket, /stark-author, /stark-build, /stark-bury and /stark-rules-optimizer use.
- **ticketctl**: the ticket CLI for Jira and ClickUp that the stark-factory workers bind to and write with.
- **mux-control** (`muxctl`): places the agents' tabs, carries their messages and tears them down.
- **valkyrie** (in idun): launches the stark-factory workers, and watches, messages and stops them by its host contract.
- **ghx**: opens and merges PRs.
- **slackctl**: the Slack CLI that /stark-rich-text sends Slack text with, and that /stark-factory-run-list writes the List of a run with.
- **frigg**: the vendor CLI that /stark-rich-text sends Jira text with, beside ticketctl for the Jira directives.
- **brain** (in atlas): the second-brain engine /stark-adr writes through, and /stark-okf searches, syncs and validates with.
- **goldfinger**: the desktop-automation CLI. Its skill ships with goldfinger, in `Goldfinger.app`, and installs with `goldfinger skill install`.
- **nastrond**: the graveyard /stark-bury writes to.
- **idavoll**: owns machine setup (settings, machine hooks, launchers) and links these skills into Codex.
- **.github**: `.github/workflows/secret-scan.yml` is a render from the fleet's 21stark repo, calling the reusable gitleaks workflow in `.github`.

## Development

Run the gate from the repo root before a PR:

```bash
(cd tools && npm test && npm run typecheck)
claude plugin validate --strict .
git diff --check "$(git merge-base origin/main HEAD)"
```

`main` requires four check contexts from `ci.yml`: `test`, `typecheck`, `secret scan (tree)` and `actionlint`. Read [docs/operations/branch-protection.md](docs/operations/branch-protection.md) before touching CI.

Editing a skill means bumping the `version` of every plugin whose `skills:` list claims it, in the same PR, since that is the only thing that makes an installed plugin re-fetch. [CLAUDE.md](CLAUDE.md) has the detail, including the hook rule and the plugin-resolution seam.

## Manuals

- [`CLAUDE.md`](CLAUDE.md): the detailed reference for Claude Code and agentic contributors. It wins on conflict.
- [`AGENTS.md`](AGENTS.md): the concise entry point for Codex and Cursor; defers to `CLAUDE.md`.
- Each skill documents itself: `skill/<name>/SKILL.md` is the source of truth, and every skill answers `--help`. There is no generated documentation layer.
