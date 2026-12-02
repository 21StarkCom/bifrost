# Skill Help Protocol

The `--help` handling each skill honors before it does any work. Skills point at this doc instead of restating it.

**Trigger.** `$ARGUMENTS` holds a standalone `--help`, `-h` or `help` token (any case), alone or among real arguments
(`foo.md --help` counts).

**Behavior.** Run no preflight, provision no token, touch no git or GitHub, and run no phase. Print a short summary,
then stop:

1. **Name and purpose:** the skill's name and the first sentence of its frontmatter `description`.
2. **Usage:** `/<skill-name> <argument-hint>`, from the frontmatter.
3. **Arguments:** the skill's `## Arguments` list verbatim, else "No arguments."
4. **Examples:** one or two invocations, only when the skill documents them.

Print only what the frontmatter and `## Arguments` state: invent no flag. The output is read-only and side-effect-free:
no network, no file write, no subprocess. A skill that runs a TS CLI with its own `--help` still prints this
skill-level summary, not the CLI's.
