---
name: teach
runtimes:
  - claude
  - codex
description: "One-time setup that gathers the product context of a repo and saves it in its .product/ folder. Run once, before the other product skills."
---

<!-- From VGrss/Acumen (Apache-2.0), changed for stark-product. See NOTICE.md. -->

## Help

If `$ARGUMENTS` holds a standalone `--help`, `-h` or `help`, follow [standard help](../../docs/help.md), then stop.

## Arguments

No arguments.

Gather product context for this project, then persist it for all future sessions.

## Before you start: look for the old layout

Run `product_docs.ts context` (see /stark-product:thinking). When it says that the repo has the old layout, write no file yet: run `migrate`, show the plan, and run it with `--write`. A `.product/product.md` written first makes `migrate` refuse. Then go on, and update the moved files in place.

## Step 1: Explore the Codebase

Before asking questions, thoroughly scan the project to discover what you can:

- **README and docs**: Project purpose, target audience, stated goals
- **Database schema**: Models, relationships, what data matters
- **API routes and actions**: What the product actually does, core workflows
- **Analytics / tracking**: What's measured today, event names, funnels
- **Existing specs or PRDs**: Past decisions, constraints, product language
- **Package.json / config**: Dependencies that hint at product capabilities (payments, auth, notifications, etc.)

Note what you've learned and what remains unclear.

## Step 2: Ask Product-Focused Questions

Ask the user directly. Focus only on what you couldn't infer from the codebase:

### Users & Market
- Who uses this? What job are they hiring it to do?
- Who else gets hired for the same job? (Direct competitors, spreadsheets, manual processes, doing nothing)
- What's the switching cost away from you?

### Value Chain
- What does the user do before and after using the product? Walk me through the full workflow end-to-end.
- Where in that workflow does the product bring value? Where is the user on their own (manual steps, other tools)?
- Are there different workflows per user type?

### Business Model
- How does it make money? (Or how will it?)
- What stage is the product in? (Pre-launch, finding PMF, scaling, mature)
- Top 3 goals for the next quarter

### Strategy
- What's the opinionated bet this product makes? (The thing competitors won't or can't do)
- What are you deliberately NOT building?
- Biggest risk to the product right now

### Metrics
- What's measured today? What should be?
- North star metric (the single number that best captures value delivered)
- How do you define success for a feature?

### Feedback Source
- Where does user feedback live? (Linear, Notion, Slack channel, local file, interviews, support tickets, other)
- How often is it reviewed?

### Data Sources
- **Analytics**: What analytics tool do you use? (PostHog, Amplitude, Mixpanel, GA, other) How is it accessed? (MCP server, API, dashboard URL)
- **Database**: What database holds user/product data? (Supabase, Postgres, Planetscale, other) Is there read access available? (MCP server, read replica, direct connection)
- **Backlog**: Where does the product backlog live? (Linear, Notion database, Jira, GitHub Issues, other) How is it accessed? (MCP server, API, URL)

Skip questions where the answer is already clear from the codebase exploration.

## Step 3: Write Product Context

Synthesize your findings and the user's answers into `.product/product.md`:

```markdown
# Product Context

_Last updated: [date]_

## Users
[Who they are, the job to be done, switching costs]

## Market Position
[Competitors hired for the same job, differentiation, moat]

## Business Model
[Revenue model, stage, top goals]

## Product Strategy
[Opinionated bet, deliberate exclusions, biggest risk]

## Success Metrics
[North star, what's measured, success definition for features]

## Constraints
[Technical, resource, timeline, regulatory — anything that shapes decisions]

## Feedback Source
[Where feedback lives, how it's accessed, review cadence]

## Data Sources
[Analytics, database, and backlog tools — what they are, how they're accessed, what key data they hold]
```

If `.product/product.md` already exists, update sections in place.

## Step 4: Seed the `.product/` folder

Add these files beside it:

- **`.product/competitors.md`**: Empty with header `# Competitor Map` and note: "Run /stark-product:scout to build this out."
- **`.product/personas.md`**: Empty with header `# Personas` and note: "Run /stark-product:persona to build this out."
- **`.product/features/README.md`**: Header `# Feature Map` and note: "Run /stark-product:features to build this out." (`product_docs.ts check --write` generates the index).
- **`.product/value-chain.md`**: Value chain map based on the user's answers. See format below.
- **`.product/sources.md`**: Structured data sources file based on the user's answers. See format below.

If any file already exists, leave it untouched.

Then run `product_docs.ts agents --write` (see /stark-product:thinking). It adds a short product block to the project's CLAUDE.md and/or AGENTS.md (creating CLAUDE.md if neither exists) so every coding session states the bet before a user-facing change. Tell the user which file changed. The skills add the docs later: `roadmap.md`, `increments/` and `reports/`. The whole folder is a part of the repo, so do not add it to `.gitignore`.

### `.product/value-chain.md` Format

```markdown
# Value Chain

_Last updated: [date]_

The end-to-end workflow showing where the product sits in each persona's job. One unified chain with persona-specific annotations.

## Workflow Steps

| Step | What happens | Persona(s) involved | Our role | Current tool / method | Friction / workaround |
|------|-------------|---------------------|----------|----------------------|----------------------|
| 1. [Step name] | [Description] | [Persona A, Persona B] | Own / Assist / None | [Tool or manual] | [Pain point if any] |
| 2. ... | | | | | |

## Where We Bring Value

Steps where the product owns or significantly assists the workflow. Note the value delivered and how it's measured.

## Extension Points

Steps where the persona switches tools, does manual work, or loses time. These are potential expansion opportunities for the product.

## Persona Paths

If personas follow different workflows, note the divergence points and why.
```

If the user cannot describe the workflow in detail, seed the file with what's known from the codebase and mark gaps with "Unknown — needs discovery." This file will be enriched by `/stark-product:value` and `/stark-product:workshop` as understanding deepens.

### `.product/sources.md` Format

```markdown
# Data Sources

Sources of real data available to product skills. Each source declares what it is, how to access it, and what key data it holds.

## Analytics
<!-- Tool used to track product usage -->

- **Tool**: [PostHog / Amplitude / Mixpanel / GA / other]
- **Access**: [MCP server name / API / dashboard URL / manual]
- **Key events**: [signup, feature_used, checkout, etc.]
- **Key dashboards**: [retention, activation funnel, etc.]

## Database
<!-- Primary data store for users and product data -->

- **Tool**: [Supabase / Postgres / Planetscale / other]
- **Access**: [MCP server name / read replica / manual query]
- **Key tables**: [users, subscriptions, usage_logs, etc.]
- **Read-only**: [yes / no]

## Backlog
<!-- Where product work is tracked -->

- **Tool**: [Linear / Notion / Jira / GitHub Issues / other]
- **Access**: [MCP server name / API / URL / manual]
- **Project / space**: [project identifier]
- **Key views**: [triage, in progress, shipped, etc.]
```

If the user has no tool for a category, omit that section entirely. Do not fill with "Unknown — needs setup."

## Step 5: Next Steps

Confirm completion and tell the user:

> Product context saved to `.product/product.md`. Value chain mapped in `.product/value-chain.md`. Data sources captured in `.product/sources.md`. Three living knowledge files are ready to build:
>
> - `/stark-product:scout` — map your competitive landscape
> - `/stark-product:persona` — build behavioral personas from real user patterns
> - `/stark-product:features` — map your features: how users reach them and what proves they work
> - `/stark-product:value` — connect personas and features to the metrics that prove value delivery
>
> Skills like `/stark-product:diagnose` and `/stark-product:persona` will use your configured data sources to pull real data instead of relying on narrative alone.
>
> Run any of these now, or come back to them as needed. They stay current by being re-run.

**NEVER**:
- Invent product details the user didn't confirm
- Write aspirational strategy the codebase doesn't support
- Include filler sections — if something is unknown, say "Unknown — needs discovery"
- Skip the codebase scan and jump straight to questions
