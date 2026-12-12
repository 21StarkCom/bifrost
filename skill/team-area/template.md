# Area

Example summary: `Backup and recovery`. Use a quote and headings.
Repeat the health block for each measure. Omit unused conditions.

```markdown
Title: <lasting responsibility>

> **In short:** <What the team keeps working and for whom.>

## Scope
- **Here:** <system, service or duty and boundary>.
- **Elsewhere:** <nearby case> goes to <role or Area key> when <rule>.

## Health
**<Measure>** · <formula, unit and scope> · <window and time zone>
- Read <source or query>. Check <proof of complete, current data>.
- **Unknown:** <data test that stops scoring>.
- **Green:** <pass range>. **Red:** <fail range>.

## Routine
<When>, the assignee <action>. Record <value and status> in <place>.

## When to act
- **Red:** <who takes which first action, when and where>.
- **Unknown:** <who checks the source, when and where>.
```

Example for a service that requires one verified backup per store each day.
At 09:00 UTC, the assignee compares yesterday's backup log with the store
register. The assignee records the number of stores without a verified
backup and the status in an Area comment. For Unknown, omit the number.

- **Unknown** applies unless both exports match yesterday's source
  manifests by record ID and content hash. Also require a nonempty
  register. On failure, the assignee checks the feed immediately and
  stops scoring.
- **Green** means every registered store has a verified backup.
- **Red** means at least one store lacks a verified backup. The assignee
  opens the recovery runbook immediately.
