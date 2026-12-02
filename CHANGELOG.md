# Changelog

Each plugin also carries its own version in `.claude-plugin/marketplace.json`.
A plugin reaches a machine when its new version merges to `main`, and
`/plugin update` or the marketplace's auto-update installs it. A Claude
session that is already open keeps the version it loaded until
`/reload-plugins` runs in it.

## [0.33.0] - 2026-12-02

### Changed

- The `stark-progress` mod (0.36.0) draws `What are we working on?` and `What is happening now?` bold and underlined on the Gru, Super-Gru and ticket panes.
- The `stark-progress` mod draws each status word as a badge, bold on its own color: the run's `● this run`, `● live` and `ended`, each ticket and PR state, an epic's status and a Gru's state.
- The `stark-progress` mod draws `The run <epic> ended`, `The ticket <id> ended` and `The run ended at <time>` bold in amber.
- The `stark-factory-progress` mod (0.3.0) makes the same three changes on the Orchestrator, Supervisor and ticket panes.
- The `interview` mod (0.3.0) shows `working` or `idle` as a badge after its title, and each question's status as a badge in All questions.
- The `needs-you` mod (0.4.0) draws an answered chip (`✓`, `✗`, `✎`) as a badge on its side's color.
- The `decision-deck` mod (0.2.0) draws `✓ Sent to Claude at <time>.` as a green badge.

The 268 earlier commits since 0.32.3 shipped as plugin versions when they
merged, with no tag: [0.32.3...0.33.0](https://github.com/21StarkCom/bifrost/compare/v0.32.3...v0.33.0).
