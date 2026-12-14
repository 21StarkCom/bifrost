# Area

Example summary: `Backup and recovery`. Use a quote and headings.
Repeat the health block for each measure. Omit unused conditions.
Follow “The ticket contract” in
[team-plan.md](../../standards/workflows/team-plan.md): no field table, no
ticket key in text, no live data. An Area is always committed, so each
edit of its text after the create is a disruption.

```markdown
Title: <lasting responsibility>

> **In short:** <What the team keeps working and for whom.>

## Scope
- **Here:** <system, service or duty and boundary>.
- **Elsewhere:** <nearby case> goes to <role, or the linked Area by name> when <rule>.

## Health
**<Measure>** · <formula, unit and scope> · <window and time zone>
- Read <source or query>. Check <proof of complete, current data>.
- **Unknown:** <data test that stops scoring>.
- **Green:** <pass range>. **Red:** <fail range>.

## Routine
<When>, the owner <action>. Record <value and status> in a comment on this Area.

## When to act
- **Red:** <who takes which first action, when and where>.
- **Unknown:** <who checks the source, when and where>.
```

Link each Area that “Elsewhere” names with “Relates”.

Example for a service that requires one verified backup per store each day.
At 09:00 UTC, the owner compares yesterday's backup log with the store
register. The owner records the number of stores without a verified
backup and the status in an Area comment. For Unknown, omit the number.

- **Unknown** applies unless both exports match yesterday's source
  manifests by record ID and content hash. Also require a nonempty
  register. On failure, the owner checks the feed immediately and
  stops scoring.
- **Green** means every registered store has a verified backup.
- **Red** means at least one store lacks a verified backup. The owner
  opens the recovery runbook immediately.
