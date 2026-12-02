// Skill reference smoke test — runs on every `npm test`. Catches the
// drift that would otherwise only surface at runtime: a SKILL.md
// referencing a `tools/*.ts` or `scripts/*.py` that no longer exists,
// or a TS CLI that crashes on `--help`.
//
// The one-shot version (run ad-hoc on 2026-05-18, this PR formalizes
// it) caught zero real issues across 18 skills + 13 TS CLI references.
// Baking it in means any future PR that deletes a tool referenced by
// a SKILL.md fails CI before merge.
//
// Validation surface, per SKILL.md:
//   1. Frontmatter parses; `name` + `description` are present.
//   2. `name:` field matches the directory name.
//   3. Every in-repo `tools/X.ts` reference resolves to a real file.
//   4. Every in-repo `scripts/X.py` reference resolves to a real file.
//   6. Every `references/X.md` link resolves under that skill's own
//      `references/` dir. Skills carry their templates there, and a
//      SKILL.md that points at a template which was renamed or never
//      written is a broken skill at runtime — silently, since nothing
//      else reads those links.
//   7. Frontmatter is strict-YAML safe (no plain-scalar colon-space trap that
//      the lenient parser accepts but bifrost's Go importer rejects).
//
// Discovery covers EVERY `skill/<name>/SKILL.md`, not just `stark-*` — the old
// prefix filter left the non-`stark-` skills (`gru`, `minion`)
// unvalidated, which is how a strict-YAML frontmatter bug reached bifrost.
//
// Plus, ONCE across the whole skill set:
//   5. Every distinct `tools/*.ts` CLI mentioned by any skill exits
//      cleanly (status 0 or 1) on `--help`. Crashes (status > 1,
//      signal, timeout) mean the CLI is broken.
//
// Cross-repo references (e.g. `~/Code/21Stark/stark-insights/...`)
// are skipped by an explicit prefix allowlist — those targets aren't
// owned by this repo, and the SKILL.md sites are already defensive
// (`if [ -f "$X" ]`).

import { strict as assert } from "node:assert";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

import { FENCE_RE, stripCodeFences } from "./jury_verify.ts";

const REPO_ROOT = path.resolve(import.meta.dirname, "..");
const SKILLS_ROOT = path.join(REPO_ROOT, "skill");
// A plugin folder (`plugins/<name>/`) carries its own skills/, docs/ and tools/.
const PLUGINS_ROOT = path.join(REPO_ROOT, "plugins");

// Path prefixes that point at OTHER repos checked out on the same
// machine. References inside these are skipped by every check below.
// Add new entries here if a skill ever references another sibling repo.
const CROSS_REPO_PREFIXES: readonly string[] = [
  "~/Code/21Stark/stark-insights/",
  // stark-bury references the Náströnd graveyard repo (its README/template
  // are the ritual's source of truth).
  "~/Code/21Stark/nastrond/",
  // The Evinced production repos are mounted at ~/Code/Evinced; if a
  // skill ever references them directly, it would also be cross-repo.
  "~/Code/Evinced/",
];

// ---------------------------------------------------------------------------
// Frontmatter parse — tiny, just enough for what the smoke test asserts.
// ---------------------------------------------------------------------------

interface Frontmatter {
  name?: string;
  description?: string;
}

function parseFrontmatter(text: string): Frontmatter | null {
  const lines = text.split("\n");
  if (lines[0]?.trim() !== "---") return null;
  const fm: Frontmatter = {};
  const descLines: string[] = [];
  let inDesc = false;
  for (const line of lines.slice(1)) {
    if (line.trim() === "---") break;
    if (line.startsWith("name:")) {
      fm.name = line.slice("name:".length).trim();
      inDesc = false;
    } else if (line.startsWith("description:")) {
      const rest = line.slice("description:".length).trim();
      inDesc = true;
      if (rest && rest !== ">-") descLines.push(rest);
    } else if (inDesc && line.startsWith(" ")) {
      descLines.push(line.trim());
    } else {
      inDesc = false;
    }
  }
  if (descLines.length > 0) fm.description = descLines.join(" ").trim();
  return fm;
}

// ---------------------------------------------------------------------------
// Strict-YAML frontmatter lint. `parseFrontmatter` above is deliberately
// lenient — it hand-rolls the parse and accepts things a real YAML parser
// rejects. That gap shipped a live bug: the `minion` skill's `description`
// (it shipped under its old name, `team-minion-agent`) held an unquoted
// colon-space ("a minion runs under: untrusted-content"), which strict YAML
// reads as a nested mapping. This smoke test passed; bifrost's Go importer
// rejected it with `mapping values are not allowed in this context` and
// blocked the marketplace sync. tools/ carries no YAML dependency (node:
// builtins only), so this is a TARGETED check for the mapping-indicator trap: a
// plain scalar must not contain a colon that YAML reads as a key. That is a
// colon followed by a space/tab (": ") OR a colon at end-of-line — BOTH are
// rejected as "mapping values are not allowed" (verified against a strict
// parser). The value is checked on the key line AND on the continuation lines
// of a multi-line plain scalar (the colon-space can hide on line 2+ just as
// easily as on line 1). Quoted, flow (`[`/`{`), and block (`>`/`|`) scalars are
// exempt — they carry colons safely.
// ---------------------------------------------------------------------------

// A colon that strict YAML treats as a mapping key: colon + space/tab, or a
// colon at end-of-line. A bare `foo:bar` (colon, no following space) is a valid
// plain scalar and is deliberately NOT matched.
const YAML_MAPPING_INDICATOR = /:([ \t]|$)/;

function strictYamlFrontmatterIssues(frontmatter: string): string[] {
  const issues: string[] = [];
  let inBlockScalar = false;
  let blockIndent = 0;
  let inPlainScalar = false; // inside a plain multi-line scalar's folded body
  let plainIndent = 0;
  for (const line of frontmatter.split("\n")) {
    const indent = line.length - line.trimStart().length;
    if (inBlockScalar) {
      if (line.trim() === "" || indent > blockIndent) continue;
      inBlockScalar = false; // dedented out of the block scalar body
    }
    if (inPlainScalar) {
      if (line.trim() === "") continue;
      if (indent > plainIndent) {
        // Continuation line of a plain multi-line scalar — a mapping indicator
        // here is the same "mapping values are not allowed" trap as on line 1.
        if (YAML_MAPPING_INDICATOR.test(line.trimStart())) {
          issues.push(
            `plain multi-line scalar continuation "${line.trim()}" contains a mapping indicator (": " or a trailing ":") — strict YAML rejects it; quote the value or use a ">-" block scalar`,
          );
        }
        continue;
      }
      inPlainScalar = false; // dedented back to a key line
    }
    const m = line.match(/^([A-Za-z0-9_-]+):(.*)$/);
    if (!m) continue; // list items / continuation lines start with whitespace
    const value = m[2].replace(/^[ \t]+/, "");
    if (value === "") continue; // empty value → nested mapping or block follows
    if (/^[|>]/.test(value)) {
      inBlockScalar = true;
      blockIndent = indent;
      continue;
    }
    if (/^["'[{]/.test(value)) continue; // quoted or flow scalar — colons allowed
    if (YAML_MAPPING_INDICATOR.test(value)) {
      issues.push(
        `key "${m[1]}": plain-scalar value contains a mapping indicator (": " colon-space or a trailing ":") — strict YAML reads it as a nested mapping; quote the value or use a ">-" block scalar`,
      );
      continue;
    }
    // Clean plain scalar so far — it may fold onto following indented lines, so
    // arm continuation scanning until the next key-level (or less) line.
    inPlainScalar = true;
    plainIndent = indent;
  }
  return issues;
}

// ---------------------------------------------------------------------------
// Reference extraction — captures the full path token so we can detect
// whether a `tools/X.ts` match is in-repo or cross-repo before checking
// the filesystem. The negative lookbehind on `\w` keeps a candidate like
// `something_tools/X.ts` from matching, which would never be a real ref.
// ---------------------------------------------------------------------------

const REF_RE = /(?<!\w)([~./\w-]*?(tools|scripts)\/[\w_\-./]+\.(ts|py))/g;

interface FileRef {
  /** The full token as it appears in the SKILL.md, e.g. `~/.claude/code-review/tools/x.ts`. */
  full: string;
  /** The repo-relative path, e.g. `tools/x.ts`. */
  relative: string;
  /** `ts` or `py`. */
  kind: "ts" | "py";
  /** True iff `full` starts with a known cross-repo prefix. */
  crossRepo: boolean;
}

function isCrossRepo(fullToken: string): boolean {
  return CROSS_REPO_PREFIXES.some((p) => fullToken.startsWith(p));
}

function extractRefs(text: string): FileRef[] {
  const refs: FileRef[] = [];
  const seen = new Set<string>();
  for (const m of text.matchAll(REF_RE)) {
    const full = m[1];
    if (seen.has(full)) continue;
    seen.add(full);
    // Pull off everything before `tools/` or `scripts/` to get the
    // repo-relative form. The matched group `m[2]` is `tools` or
    // `scripts` — use it to find the split point.
    const segment = m[2];
    const idx = full.lastIndexOf(`${segment}/`);
    const relative = full.slice(idx);
    refs.push({
      full,
      relative,
      kind: m[3] as "ts" | "py",
      crossRepo: isCrossRepo(full),
    });
  }
  return refs;
}

// ---------------------------------------------------------------------------
// `references/*.md` links — a skill's own template dir. Matched against the
// SKILL.md body regardless of link syntax (markdown link, bare mention, code
// span). The negative lookbehind on `\w` and `/` keeps `some_references/x.md`
// and cross-repo `~/other/references/x.md` from matching a local template.
// ---------------------------------------------------------------------------

const REFERENCE_RE = /(?<![\w/])references\/([\w_\-./]+\.md)/g;

function extractReferenceLinks(text: string): string[] {
  const seen = new Set<string>();
  for (const m of text.matchAll(REFERENCE_RE)) seen.add(m[1]);
  return [...seen].sort();
}

// ---------------------------------------------------------------------------
// Skill discovery
// ---------------------------------------------------------------------------

/** Where a skill lives: its own dir, and the root its `tools/x.ts` refs resolve against. */
interface SkillHome {
  dir: string;
  /** The repo root for a `skill/` skill; the plugin folder for a plugin folder's skill. */
  root: string;
  plugin: boolean;
}

function listSkills(): Record<string, SkillHome> {
  // Discover every skill dir that carries a SKILL.md — NOT just `stark-*`.
  // The old `startsWith("stark-")` filter silently skipped the non-`stark-`
  // skills (`gru`, `minion`), so nothing validated their
  // frontmatter, refs, or --help contract — that is how the `minion`
  // colon-space frontmatter bug (it shipped under its old name,
  // `team-minion-agent`; see the strict-YAML check ABOVE) reached bifrost.
  // Keying on SKILL.md presence also excludes non-skill dirs like `evals/`.
  // A plugin folder (`plugins/<name>/skills/`) is walked too: its skills ship
  // from there, with their own docs/ and tools/.
  const sources = [
    { skills: SKILLS_ROOT, root: REPO_ROOT, plugin: false },
    // A stray file (a `.DS_Store`) or a plugin with no skills/ yet is not a source.
    ...fs
      .readdirSync(PLUGINS_ROOT, { withFileTypes: true })
      .filter((e) => e.isDirectory() && fs.existsSync(path.join(PLUGINS_ROOT, e.name, "skills")))
      .map((e) => ({
        skills: path.join(PLUGINS_ROOT, e.name, "skills"),
        root: path.join(PLUGINS_ROOT, e.name),
        plugin: true,
      })),
  ];
  const homes: Record<string, SkillHome> = {};
  for (const { skills, root, plugin } of sources) {
    for (const n of fs.readdirSync(skills)) {
      const dir = path.join(skills, n);
      try {
        if (fs.statSync(dir).isDirectory() && fs.existsSync(path.join(dir, "SKILL.md"))) {
          homes[n] = { dir, root, plugin };
        }
      } catch {
        // A dangling link is not a skill dir.
      }
    }
  }
  return homes;
}

// Discover once; reused by every test below.
const SKILL_HOMES = listSkills();
const SKILLS = Object.keys(SKILL_HOMES).sort();
/** A skill's own dir; an unknown name maps under `skill/`, so its test fails on the missing file. */
function skillDir(name: string): string {
  return SKILL_HOMES[name]?.dir ?? path.join(SKILLS_ROOT, name);
}

interface SkillContent {
  name: string;
  text: string;
  fm: Frontmatter | null;
  refs: FileRef[];
  /** `references/*.md` links, relative to the skill's own dir. */
  referenceLinks: string[];
}

const SKILL_CONTENT: Record<string, SkillContent> = {};
for (const name of SKILLS) {
  const file = path.join(skillDir(name), "SKILL.md");
  const text = fs.existsSync(file) ? fs.readFileSync(file, "utf8") : "";
  const fm = text ? parseFrontmatter(text) : null;
  const refs = text ? extractRefs(text) : [];
  const referenceLinks = text ? extractReferenceLinks(text) : [];
  SKILL_CONTENT[name] = { name, text, fm, refs, referenceLinks };
}

// ---------------------------------------------------------------------------
// 0. We expect a sane number of skills — guard against a silent regression
//    in `listSkills()` itself.
// ---------------------------------------------------------------------------

test("skill smoke: discovers at least 15 skills", () => {
  assert.ok(
    SKILLS.length >= 15,
    `expected >= 15 skills, found ${SKILLS.length}`,
  );
});

// ---------------------------------------------------------------------------
// 1. Frontmatter parse + required fields, per skill.
// ---------------------------------------------------------------------------

for (const name of SKILLS) {
  test(`skill smoke: ${name} — SKILL.md exists + has parseable frontmatter`, () => {
    const c = SKILL_CONTENT[name];
    assert.ok(c.text, `SKILL.md missing for ${name}`);
    assert.ok(c.fm, `frontmatter does not parse for ${name}`);
    assert.ok(c.fm!.name, `frontmatter missing name: for ${name}`);
    assert.ok(c.fm!.description, `frontmatter missing description: for ${name}`);
  });

  test(`skill smoke: ${name} — frontmatter name matches directory name`, () => {
    const c = SKILL_CONTENT[name];
    if (!c.fm) return; // already failed above
    assert.equal(
      c.fm.name,
      name,
      `frontmatter name '${c.fm.name}' doesn't match dir '${name}'`,
    );
  });

  test(`skill smoke: ${name} — declares --help via its help doc`, () => {
    const c = SKILL_CONTENT[name];
    // A plugin folder ships alone, so its skills link its own copy of the help doc.
    const help = SKILL_HOMES[name]!.plugin ? "](../../docs/help.md)" : "standards/help.md";
    assert.ok(
      c.text.includes(help),
      `${name} SKILL.md has no reference to ${help} — every skill must honor --help`,
    );
  });

  test(`skill smoke: ${name} — frontmatter is strict-YAML safe`, () => {
    const c = SKILL_CONTENT[name];
    const block = c.text.match(/^---\n([\s\S]*?)\n---/);
    assert.ok(block, `${name}: SKILL.md has no frontmatter block`);
    assert.deepEqual(
      strictYamlFrontmatterIssues(block![1]),
      [],
      `${name}: frontmatter is not strict-YAML safe (bifrost's Go importer will reject it)`,
    );
  });
}

// ---------------------------------------------------------------------------
// 1b. Skills pinned model-invocable. A change to any decision below has to
// change this table first.
//
// The worker family (STARK-6471, decided 2026-09-19): `agnes`, `gru` and
// `minion` are launched unattended. valkyrie hands Gru and a Minion their brief
// (`/gru start …`, `/minion STARK-n …`) as TEXT, and on a marketplace install
// that resolves through the plugin (STARK-6469 — Claude Code's docs: the bare
// form invokes the skill unless another command already uses the name; real
// Minion transcripts resolve to `stark-ops:minion`). Agnes's brief is a goal,
// `/goal /agnes STARK-n` (`/goal $agnes STARK-n` on Codex), which neither
// runtime expands: she enters the skill only because the model invokes it. A
// review that reads "auto-merges and poison-pills" and reaches for
// `disable-model-invocation` would leave that session forbidden to enter the
// skill it was launched to run.
//
// `stark-ticket` (STARK-9471): its whole reach is its own trigger — an agent
// about to run `alfred task new` loads it from the description, with no slash
// command typed. Most skills here carry `disable-model-invocation: true`, so
// adding the flag in a tidy-up would look consistent and would silently stop
// every follow-up from being checked.
//
// `stark-agent-docs` (STARK-11169): the same reach problem. An agent about to
// edit a CLAUDE.md, a rule, a skill or a doc they point to loads it from the
// description, mid-task, with no slash command typed.
//
// `c4-design` (STARK-16814): the same reach problem. An agent in a product repo
// asked to change its architecture learns the floorplan design loop only
// through this skill's description, with no slash command typed.
//
// `stark-rich-text` (STARK-18203): the same reach problem. An agent about to
// write a Slack message, a Jira description or GitHub text loads it from the
// description; without it, the agent writes a script that builds Block Kit or
// ADF.
//
// `stark-office` (STARK-18903): the same reach problem. An agent with an
// .xlsx, .docx, .pptx or .pdf file loads it from the description; without it,
// the agent writes openpyxl or other Python in place of the plume tools.
//
// `stark-design-bible` (STARK-18916): the same reach problem. An agent that
// builds a web page loads it from the description; without it, the agent
// builds the page with no rule cards and runs no Check.
//
// `orchestrator`, `executor`, `solo-agent` and `stark-factory-ticket`
// (STARK-20823): the stark-factory copies of `gru`, `minion`, `agnes` and
// `stark-ticket`, each pinned for the reason of its original.
//
// The value match mirrors Claude Code's own coercion: a string counts when it is
// one of 1/true/yes/on, any case, so a quoted `"true"` disables the skill as
// surely as a bare `true`, and a trailing `# comment` does not change the value.
// ---------------------------------------------------------------------------

const WORKER_LAUNCH =
  "an unattended launch could then never enter the skill it was launched to run (STARK-6471)";
const MODEL_INVOCABLE_SKILLS: Record<string, string> = {
  agnes: WORKER_LAUNCH,
  gru: WORKER_LAUNCH,
  minion: WORKER_LAUNCH,
  "solo-agent": WORKER_LAUNCH,
  orchestrator: WORKER_LAUNCH,
  executor: WORKER_LAUNCH,
  "stark-ticket": "no agent filing a ticket would ever load it on its own (STARK-9471)",
  "stark-factory-ticket": "no agent filing a ticket would ever load it on its own (STARK-9471)",
  "stark-agent-docs": "no agent editing an instruction file, a skill or a doc they point to would ever load it on its own (STARK-11169)",
  "c4-design": "no agent asked to change a product's architecture would ever learn the floorplan design loop on its own (STARK-16814)",
  "stark-rich-text": "no agent about to write Slack, Jira or GitHub text would ever learn the frigg text verbs on its own (STARK-18203)",
  "stark-office": "no agent with an Office or PDF file would ever learn the plume tools on its own (STARK-18903)",
  "stark-design-bible": "no agent that builds a web page would ever load the design bible on its own (STARK-18916)",
};

const DISABLE_MODEL_INVOCATION_TRUE =
  /^disable-model-invocation:\s*(["']?)(true|yes|on|1)\1\s*(#.*)?$/im;

for (const [name, why] of Object.entries(MODEL_INVOCABLE_SKILLS)) {
  test(`skill smoke: ${name} — stays model-invocable`, () => {
    const file = path.join(skillDir(name), "SKILL.md");
    assert.ok(fs.existsSync(file), `${name}: no SKILL.md at ${file}`);
    const block = fs.readFileSync(file, "utf8").match(/^---\n([\s\S]*?)\n---/);
    assert.ok(block, `${name}: SKILL.md has no frontmatter block`);
    assert.doesNotMatch(
      block![1],
      DISABLE_MODEL_INVOCATION_TRUE,
      `${name} carries disable-model-invocation — ${why}`,
    );
  });
}

test("skill smoke: the model-invocable guard catches every truthy spelling", () => {
  for (const value of ["true", "True", '"true"', "'yes'", "on", "1", "true  # tidy-up"]) {
    assert.match(`disable-model-invocation: ${value}`, DISABLE_MODEL_INVOCATION_TRUE, value);
  }
  for (const value of ["false", '"false"', "no", "0"]) {
    assert.doesNotMatch(`disable-model-invocation: ${value}`, DISABLE_MODEL_INVOCATION_TRUE, value);
  }
});

// The shared help protocol every skill points at must exist.
test("skill smoke: standards/help.md exists", () => {
  assert.ok(
    fs.existsSync(path.join(REPO_ROOT, "standards", "help.md")),
    "standards/help.md is missing but skills reference it",
  );
});

// ---------------------------------------------------------------------------
// 2 + 3. Every in-repo `tools/*.ts` and `scripts/*.py` reference resolves.
// ---------------------------------------------------------------------------

for (const name of SKILLS) {
  test(`skill smoke: ${name} — every in-repo tools/*.ts + scripts/*.py reference resolves`, () => {
    const c = SKILL_CONTENT[name];
    const broken: string[] = [];
    for (const ref of c.refs) {
      if (ref.crossRepo) continue;
      const file = path.join(SKILL_HOMES[name]!.root, ref.relative);
      if (!fs.existsSync(file)) {
        broken.push(`${ref.relative} (from token '${ref.full}')`);
      }
    }
    assert.deepEqual(broken, [], `unresolved refs in ${name}`);
  });
}

// ---------------------------------------------------------------------------
// 6. Every `references/*.md` link resolves under the skill's own dir.
// ---------------------------------------------------------------------------

for (const name of SKILLS) {
  test(`skill smoke: ${name} — every references/*.md link resolves`, () => {
    const c = SKILL_CONTENT[name];
    const broken: string[] = [];
    for (const link of c.referenceLinks) {
      if (!fs.existsSync(path.join(skillDir(name), "references", link))) {
        broken.push(`references/${link}`);
      }
    }
    assert.deepEqual(
      broken,
      [],
      `unresolved references/*.md links in ${name} — the SKILL.md points at templates that do not exist`,
    );
  });
}

// ---------------------------------------------------------------------------
// 6b. Every RELATIVE `.md` link out of a SKILL.md resolves. Check 6 above only
//     covers the skill's own `references/` dir, which left the cross-directory
//     links unguarded — `../../standards/help.md` from every skill, and since
//     STARK-6182 `../../standards/worker-spine.md` +
//     `../../standards/stand-down.md` from `/minion` and `/agnes` (the spine
//     and the teardown contract now live in exactly one place precisely so the
//     two workers cannot drift, which only holds while both links resolve) and
//     `../minion/SKILL.md` from `/agnes`. Renaming a standards doc would
//     otherwise break every pointer silently: nothing else reads these links.
//
//     The shared docs also link each OTHER (`stand-down.md` → `worker-spine.md`
//     for gaps), which is the one link the two-workers-cannot-drift claim
//     actually rests on, in the one file no per-skill check ever reads — so
//     they are link sources here too, not only link targets.
// ---------------------------------------------------------------------------

// Inline markdown links whose destination is explicitly relative (`./` or
// `../`) and lands on a `.md` file, with an optional `#anchor` fragment. Only
// the file half is checked — an anchor is markdown, not a path.
//
// The explicit `./`/`../` prefix is the scope, not a shortcut, and dropping it
// was measured to produce only false positives: a SKILL.md writes prose
// placeholders (`[title](file.md)` in /stark-memory) that are not links to
// anything, and check 6 above already resolves the bare `references/foo.md`
// form against the skill's own dir. What a `../` prefix always means is
// "another directory of THIS tree", which is exactly the class no other check
// reads.
const RELATIVE_MD_LINK_RE = /\]\((\.{1,2}\/[^)\s#]+\.md)(#[^)\s]*)?\)/g;

// The standards docs point at each other as bare siblings (`worker-spine.md`),
// which the prefix rule above would exempt — and that link is the one the
// "the two workers cannot drift" claim actually rests on. They carry no prose
// placeholders and no install-time indirection, so they get the permissive
// matcher.
const SIBLING_MD_LINK_RE = /\]\(([^)\s#:/][^)\s#:]*\.md)(#[^)\s]*)?\)/g;

function brokenMdLinks(file: string, res: RegExp[]): string[] {
  const dir = path.dirname(file);
  const broken: string[] = [];
  for (const re of res) {
    for (const m of fs.readFileSync(file, "utf8").matchAll(re)) {
      if (!fs.existsSync(path.resolve(dir, m[1]))) broken.push(m[1]);
    }
  }
  return broken;
}

const SHARED_WORKER_DOCS = ["launch.md", "stand-down.md", "worker-spine.md"];
// The directories that ship the shared worker docs: the Gru family's, and the
// stark-factory copies (STARK-20823). One list, because the link check and the
// pane-count guards below all walk it — a doc dir added to one and not the
// other is a copy nothing reads.
const SHARED_DOC_DIRS = ["standards", "plugins/stark-factory/docs"];
// The dirs whose stand-down.md still counts panes by hand. The stark-factory
// copy stands down by `valkyrie stop`, which runs the count in code (STARK-21032).
const PANE_COUNT_DOC_DIRS = ["standards"];

const LINK_SOURCES: { label: string; file: string; res: RegExp[] }[] = [
  ...SKILLS.map((name) => ({
    label: path.relative(REPO_ROOT, skillDir(name)),
    file: path.join(skillDir(name), "SKILL.md"),
    res: [RELATIVE_MD_LINK_RE],
  })),
  ...SHARED_DOC_DIRS.flatMap((dir) =>
    SHARED_WORKER_DOCS.map((name) => ({
      label: `${dir}/${name}`,
      file: path.join(REPO_ROOT, ...dir.split("/"), name),
      res: [RELATIVE_MD_LINK_RE, SIBLING_MD_LINK_RE],
    })),
  ),
].filter((source) => fs.existsSync(source.file));

// The `existsSync` filter above is what lets a per-file link test disappear
// instead of failing, so the count is pinned here: every shared worker doc must
// still be a link SOURCE. A deleted or renamed `standards/*.md` drops out of
// LINK_SOURCES and reddens here rather than silently going unchecked.
test("skill smoke: every shared worker doc is link-checked", () => {
  // Both lists non-empty FIRST. The expected count is derived from the same two
  // lists that build LINK_SOURCES, so emptying either one moves both sides of
  // the comparison together and `0 === 0` passes — with every per-file link test
  // and the pane-count guard below silently gone with them (each is generated by
  // iterating these lists). That is the vacuous-gate failure the count exists to
  // prevent, one level up.
  assert.ok(SHARED_DOC_DIRS.length > 0, "SHARED_DOC_DIRS is empty — nothing is link-checked at all");
  assert.ok(SHARED_WORKER_DOCS.length > 0, "SHARED_WORKER_DOCS is empty — nothing is link-checked at all");
  assert.equal(
    LINK_SOURCES.filter((s) => s.res.includes(SIBLING_MD_LINK_RE)).length,
    SHARED_DOC_DIRS.length * SHARED_WORKER_DOCS.length,
    `a shared worker doc is missing from ${SHARED_DOC_DIRS.join(", ")} — its links stopped being checked`,
  );
});

for (const { label, file, res } of LINK_SOURCES) {
  test(`skill smoke: ${label} — every relative .md link resolves`, () => {
    assert.deepEqual(
      brokenMdLinks(file, res),
      [],
      `unresolved relative .md links in ${label} — it points at docs that do not exist`,
    );
  });
}

// The stand-down pane-count check must not depend on `$CMUX_WORKSPACE_ID`
// (STARK-7263). `muxctl panes` lists only the workspace that stamp names, and
// the stamp goes stale when a tab is moved — so a bare `muxctl panes` check
// printed nothing over a real count of 2, and a finished Minion read "check
// failed", did not arm, and left agent, worktree and tab behind. The fix is two
// steps (`muxctl whoami --json`, then `muxctl panes` under the literal
// workspaceId it printed). The one-line `$(…)` form reads as equivalent and is
// not: Claude Code's worktree-isolation guard refused the quoted `VAR="$(…)"`
// spelling and passed the unquoted one (measured, 2.1.278), so whether a fold
// even runs turns on a quote mark. A tidy-up that folds the steps together —
// or drops the prefix — has to hit a red test.
//
// Commands are read out of the FENCED blocks, not every line. Keyed on the
// literal `muxctl panes --json` across the whole file, the guard could not tell
// a check from a sentence about one — prose quoting the old command was a
// false red — while a bare check under the `list-panes` alias or the `--plain`
// porcelain (the spelling muxctl's own session-start block recommends) matched
// nothing and passed. `stripCodeFences` blanks fenced lines in place, so the
// lines it changed are exactly the fenced ones — the fence markers included,
// which are not commands, so they are dropped rather than handed to a caller
// that counts lines.
function fencedLines(text: string): string[] {
  const prose = stripCodeFences(text).split("\n");
  return text
    .split("\n")
    .filter((line, i) => prose[i] !== line && !FENCE_RE.test(line));
}

for (const dir of PANE_COUNT_DOC_DIRS) {
  test(`skill smoke: ${dir}/stand-down.md — pane count is workspace-stamp independent`, () => {
    const text = fs.readFileSync(
      path.join(REPO_ROOT, ...dir.split("/"), "stand-down.md"),
      "utf8",
    );
    const commands = fencedLines(text);
    // `hermod` is muxctl's old name: a check under it is held to the same form.
    const panesLines = commands.filter((line) => /\b(muxctl|hermod)\s+(list-)?panes\b/.test(line));
    assert.ok(panesLines.length > 0, "the pane-count check is gone");
    for (const line of panesLines) {
      assert.match(
        line,
        /^\s*CMUX_WORKSPACE_ID=<[^>$]+> muxctl (list-)?panes\b/,
        `bare, computed-env or old-name \`muxctl panes\` check: ${line.trim()}`,
      );
    }
    assert.ok(
      commands.some((line) => /^\s*muxctl whoami --json\s*$/.test(line)),
      "step 1 (whoami) is gone",
    );
    // ANY runtime-computed value, not just `$(…)`: backticks and `$ws` fold the
    // steps just as well, and on a line of their own (`export …`) they never
    // reach the per-line check above. Whole text, not just fences — fail closed.
    assert.doesNotMatch(
      text,
      /CMUX_WORKSPACE_ID=["']?[$`]/,
      "runtime-computed CMUX_WORKSPACE_ID — paste the literal `whoami` printed",
    );
    // Pin the claim, not only the absence of the sentence that got it wrong: a
    // reworded "that is also a ground poison-pill refuses on" sails straight
    // past a match on the old wording.
    assert.match(
      text,
      /\*\*not\*\*\s+a\s+ground\s+poison-pill/,
      "the doc no longer says a stale stamp is NOT a poison-pill refusal ground",
    );
    assert.doesNotMatch(
      text,
      /same\s+ground\s+poison-pill/,
      "a stale stamp is NOT a poison-pill refusal ground (its dry run answers `completed`)",
    );
  });
}

// A worker in a tmux window on the Linux devbox stands down by the same doc. The
// count tries cmux first, then tmux, in the order the spine's Title your tab uses,
// and the tmux count reads back its own pane id: over a pane id that names no pane,
// `tmux display` prints a blank line and exits 0 (tmux 3.8). muxctl's cmux count
// cannot stand in for it, since its tmux transport makes every pane a cmux pane of
// one surface. Claude's worktree guard refuses a `tmux` line carrying a variable,
// and a subagent inherits `$TMUX_PANE` as it does `$CMUX_SURFACE_ID`.
for (const dir of PANE_COUNT_DOC_DIRS) {
  test(`skill smoke: ${dir}/stand-down.md — the count tries cmux, then tmux`, () => {
    const text = fs.readFileSync(path.join(REPO_ROOT, ...dir.split("/"), "stand-down.md"), "utf8");
    const commands = fencedLines(text).map((line) => line.trim());
    const whoami = commands.indexOf("muxctl whoami --json");
    const tmux = commands.indexOf(`tmux display -p -t <pane id> '#{pane_id} #{window_panes}'`);
    assert.ok(tmux >= 0, "stand-down.md lost its tmux pane count, which reads back the pane id");
    assert.ok(whoami >= 0 && whoami < tmux, "stand-down.md must count in cmux first, then in tmux");
    for (const line of commands.filter((l) => l.startsWith("tmux "))) {
      assert.ok(!line.includes("$"), `stand-down.md's tmux line carries a variable, which Claude's worktree guard refuses: ${line}`);
    }
    const subagent = /^## Never from inside a subagent.*\n([\s\S]*?)^## /m.exec(text)?.[1] ?? "";
    assert.ok(subagent.includes("$TMUX_PANE"), "stand-down.md's subagent hard stop no longer names $TMUX_PANE");
  });
}

// Gru's launch line (STARK-7122, STARK-7540, STARK-10154). The rule a tidy-up
// can drop without anything else going red: Gru is never launched on the id of
// a ticket it will work. The id names Gru's own worktree, and Gru's step 2
// reads a live peer whose cwd ends in a ticket id as the Minion that owns it —
// so it would read ITSELF as that ticket's Minion and never launch it. `valkyrie
// gru` derives the id from its operand: the epic, or GRU-<n> from --tickets.
const fencedLaunchLines = (file: string, launcher: RegExp): string[] =>
  fencedLines(fs.readFileSync(file, "utf8")).filter((line) => launcher.test(line));

// The operand after `valkyrie gru` (or its stark-factory copy, `valkyrie
// orchestrator`): one token, `--tickets <list>`, or a `( a | b )` alternation
// of those.
function gruLaunchOperands(line: string, verb = "gru"): string[] {
  const rest = line.trim().replace(new RegExp(`^valkyrie ${verb}\\s+`), "");
  const group = /^\(([^)]*)\)/.exec(rest);
  if (group) return (group[1] ?? "").split("|").map((alt) => alt.trim());
  return [/^--tickets\s+\S+/.exec(rest)?.[0] ?? rest.split(/\s+/)[0] ?? ""];
}

const LAUNCH_DOC = path.join(REPO_ROOT, "standards", "launch.md");

test("skill smoke: standards/launch.md — Gru is never launched on a ticket it works", () => {
  const file = LAUNCH_DOC;
  const lines = fencedLaunchLines(file, /^\s*valkyrie gru\b/);
  assert.equal(lines.length, 1, "expected exactly one fenced `valkyrie gru` launch form");
  for (const line of lines) {
    for (const operand of gruLaunchOperands(line)) {
      assert.match(
        operand,
        /^(STARK-<epic>|--tickets\s+\S+)$/,
        `Gru launched on something other than the epic or --tickets: ${line.trim()}`,
      );
    }
    assert.match(line, /--minion-agent\b/, "the Minions' agent rides --minion-agent");
    assert.match(line, /--agent\b/, "Gru's own runtime rides --agent");
  }
  assert.match(fs.readFileSync(file, "utf8"), /Never the id of a ticket Gru will work/);
});

// The three worker skills keep one launcher block: the shared launch doc. A
// skill that grows its own copy again drifts from it.
test("skill smoke: the worker skills point --new-tab at the one launch doc", () => {
  for (const name of ["agnes", "gru", "minion"]) {
    const text = fs.readFileSync(path.join(skillDir(name), "SKILL.md"), "utf8");
    assert.ok(text.includes("](../../standards/launch.md)"), `skill/${name} no longer points --new-tab at standards/launch.md`);
    assert.deepEqual(
      fencedLaunchLines(path.join(skillDir(name), "SKILL.md"), /^\s*valkyrie (gru|minion|agnes)\b/),
      [],
      `skill/${name} carries its own fenced valkyrie launch line again`,
    );
  }
});

// The worker launchers moved from `muxctl ticket` (then `hermod ticket`) to
// idun (STARK-10154), then to valkyrie (STARK-13714). A fenced `muxctl ticket`
// line, or one under its old name `hermod`, left in any of the worker skills
// would launch on a mux-control path that bypasses valkyrie's exit-code
// contract and idun's managed Codex account.
for (const file of ["skill/agnes/SKILL.md", "skill/gru/SKILL.md", "skill/minion/SKILL.md", "standards/launch.md"]) {
  test(`skill smoke: ${file} — no fenced \`muxctl ticket\` launch line`, () => {
    const lines = fencedLaunchLines(path.join(REPO_ROOT, ...file.split("/")), /^\s*(muxctl|hermod) ticket\b/);
    assert.deepEqual(lines, [], `${file} still launches through muxctl ticket`);
  });
}

// STARK-13714: idun's launch commands are forwards to valkyrie, and phase 5 of
// idun's launcher-app spec removes them. So no skill, shared doc or agent doc
// names one: this is that ticket's acceptance grep, over the same files. `\s+`
// so a command wrapped across a line break still counts.
const IDUN_LAUNCH_RE = /\bidun\s+(klod|kodx|bob|agnes|gru|minion|mav|maverick|ice|iceman|_agent)\b/i;

test("skill smoke: skills, standards and agent docs launch through valkyrie", () => {
  const files = [
    ...filesUnder(["skill", "standards", "plugins"]),
    ...["CLAUDE.md", "AGENTS.md", "README.md"].map((name) => path.join(REPO_ROOT, name)),
  ];
  assert.deepEqual(matchLines(files, IDUN_LAUNCH_RE), [], "a skill, shared doc or agent doc names an idun launch command");
});

// STARK-11402: poison-pill's reaper always runs forced. It sends the quit at
// once and closes the tab by its --timeout at the latest, whether or not the
// agent exited, and before it touches the worktree. So the contract names that
// timeout and that order, and never says the reaper waits for idle or that a
// live lock owner stops it before the tab closes. Whitespace is collapsed so a
// reflowed paragraph neither breaks the pin nor hides a banned phrase.
test("skill smoke: standards — the poison-pill reaper does not wait for idle", () => {
  const standDown = fs.readFileSync(path.join(REPO_ROOT, "standards", "stand-down.md"), "utf8").replace(/\s+/g, " ");
  assert.ok(standDown.includes("`--timeout` (30 s by default)"), "stand-down.md no longer names the reaper's timeout");
  assert.ok(standDown.includes("closes the tab before it touches the worktree"), "stand-down.md no longer says the reaper closes the tab first");
  assert.doesNotMatch(
    standDown,
    /waits for you to go \**idle|idle detection|simply sits there|gives up \**before\** closing the tab/,
    "stand-down.md describes the pre-forced reaper again",
  );
});

// The worker skills point at the spine's §3 for the standing GO instead of
// restating it, and check 6b reads only a link's file half, so the heading
// those anchors land on and the rule under it are pinned here.
test("skill smoke: standards — the standing GO lives in the spine's §3", () => {
  const spine = fs.readFileSync(path.join(REPO_ROOT, "standards", "worker-spine.md"), "utf8");
  assert.match(spine, /^## 3\. Verify live$/m, "worker-spine.md lost §3's heading, which the worker skills anchor");
  const section = /^## 3\. Verify live\n([\s\S]*?)^## /m.exec(spine)?.[1] ?? "";
  assert.ok(section.includes("standing GO"), "worker-spine.md §3 no longer carries the standing GO");
  for (const skill of ["agnes", "gru", "minion"]) {
    const text = fs.readFileSync(path.join(skillDir(skill), "SKILL.md"), "utf8");
    assert.ok(text.includes("worker-spine.md#3-verify-live"), `${skill} no longer points at the spine's §3 for the standing GO`);
  }
});

// Minion and Agnes point at the spine's §5 for the scope of the re-run after
// `--fix` instead of restating it, and check 6b reads only a link's file half,
// so the heading that anchor lands on and the scoped rule under it are pinned
// here, as is §3's one start of the surface for each round. Whitespace is
// collapsed so a reflowed paragraph neither breaks a pin nor hides the old rule.
test("skill smoke: standards — the scoped re-run after --fix lives in the spine's §5", () => {
  const spine = fs.readFileSync(path.join(REPO_ROOT, "standards", "worker-spine.md"), "utf8");
  const heading = "## 5. Re-verify after `--fix`, and post the runs on the PR";
  assert.ok(spine.split("\n").includes(heading), "worker-spine.md lost §5's heading, which the worker skills anchor");
  const sectionOf = (title: string) =>
    (spine.split(`\n${title}\n`)[1] ?? "").split(/\n## /)[0].replace(/\s+/g, " ");
  const section = sectionOf(heading);
  assert.ok(section.includes("smoke check"), "worker-spine.md §5 no longer scopes the re-run to what --fix changed plus a smoke check");
  assert.ok(section.includes("second PR comment"), "worker-spine.md §5 no longer posts the re-run as a second PR comment");
  const verify = sectionOf("## 3. Verify live");
  assert.ok(verify.includes("once for each round of the live check"), "worker-spine.md §3 no longer starts the surface once for each round");
  for (const skill of ["agnes", "gru", "minion"]) {
    const text = fs.readFileSync(path.join(skillDir(skill), "SKILL.md"), "utf8").replace(/\s+/g, " ");
    assert.ok(
      text.includes("worker-spine.md#5-re-verify-after---fix-and-post-the-runs-on-the-pr"),
      `${skill} no longer points at the spine's §5 for the scope of the re-run`,
    );
    assert.ok(!text.includes("re-run the live check after a `--fix` round and post that"), `${skill} restates the old full re-run after --fix`);
  }
});

// Minion, Agnes and Gru's stamps write a ticket's stark-progress file by the
// spine's one command instead of restating it, and check 6b reads only a
// link's file half, so the heading those anchors land on and the atomic,
// guard-safe command under it are pinned here. Claude's worktree guard refuses
// a command carrying a backslash, so the quoting rule must not be `'\''`.
test("skill smoke: standards — the progress-file rule lives in the spine", () => {
  const spine = fs.readFileSync(path.join(REPO_ROOT, "standards", "worker-spine.md"), "utf8");
  assert.match(spine, /^### Progress file$/m, "worker-spine.md lost its Progress file heading, which the worker skills anchor");
  const section = /^### Progress file\n([\s\S]*?)^## /m.exec(spine)?.[1] ?? "";
  assert.match(
    section,
    /^mkdir -p ~\/\.cache\/stark-progress && jq -n .* > ~\/\.cache\/stark-progress\/STARK-n\.json\.tmp && mv ~\/\.cache\/stark-progress\/STARK-n\.json\.tmp ~\/\.cache\/stark-progress\/STARK-n\.json$/m,
    "worker-spine.md's Progress file no longer writes a .tmp and renames it over the file",
  );
  assert.ok(section.includes(`'"'"'`), "worker-spine.md's Progress file no longer quotes a ' as '\"'\"'");
  assert.ok(!section.includes(`'\\''`), "worker-spine.md's Progress file quotes a ' with a backslash, which Claude's worktree guard refuses");
  for (const file of ["skill/agnes/SKILL.md", "skill/gru/SKILL.md", "skill/minion/SKILL.md", "mods/stark-progress/README.md"]) {
    const text = fs.readFileSync(path.join(REPO_ROOT, ...file.split("/")), "utf8");
    assert.ok(text.includes("worker-spine.md#progress-file"), `${file} no longer points at the spine's progress-file rule`);
  }
});

// All three workers title their own tab by the spine's one step: cmux first,
// then tmux (the Linux devbox has no cmux), so neither path can drop out of
// the step the skills anchor. A tmux window is the worker's own tab only when
// it holds one pane, so the pane count is read before the rename. Claude's
// worktree guard refuses a `muxctl` or `tmux` line carrying a variable, so no
// line of the step may hold a `$`. Each skill's `#title-your-tab` link alone proves nothing: every launcher
// paragraph cites the anchor for the guard measurement, so the step itself is
// pinned (Gru's own line; Minion and Agnes run the spine whole).
test("skill smoke: standards — the spine titles a cmux tab, else a tmux window", () => {
  const spine = fs.readFileSync(path.join(REPO_ROOT, "standards", "worker-spine.md"), "utf8");
  assert.match(spine, /^### Title your tab$/m, "worker-spine.md lost its Title your tab heading, which the worker skills anchor");
  const section = /^### Title your tab\n([\s\S]*?)^### /m.exec(spine)?.[1] ?? "";
  const lines = section.split("\n").map((line) => line.trim());
  const cmux = lines.indexOf(`muxctl rename <surface UUID> "<ROLE> (<n>)"`);
  const panes = lines.indexOf(`tmux display -p -t <pane id> '#{window_panes}'`);
  const tmux = lines.indexOf(`tmux rename-window -t <pane id> "<ROLE> (<n>)"`);
  assert.ok(cmux >= 0, "worker-spine.md's Title your tab lost its cmux rename");
  assert.ok(panes >= 0, "worker-spine.md's Title your tab lost its tmux pane count");
  assert.ok(tmux >= 0, "worker-spine.md's Title your tab lost its tmux rename");
  assert.ok(cmux < panes && panes < tmux, "worker-spine.md's Title your tab must try cmux, then count the tmux window's panes, then rename it");
  for (const line of lines.filter((l) => l.startsWith("muxctl ") || l.startsWith("hermod ") || l.startsWith("tmux "))) {
    assert.ok(!line.includes("$"), `worker-spine.md's Title your tab line carries a variable, which Claude's worktree guard refuses: ${line}`);
  }
  const step: Record<string, string> = {
    agnes: "Run [the worker spine](../../standards/worker-spine.md) — bind and read",
    gru: "**Title your tab**, if you are in cmux or tmux — the mechanics are [the worker spine's](../../standards/worker-spine.md#title-your-tab)",
    minion: "Run [the worker spine](../../standards/worker-spine.md) — bind and read",
  };
  for (const [skill, phrase] of Object.entries(step)) {
    const text = fs.readFileSync(path.join(skillDir(skill), "SKILL.md"), "utf8").replace(/\s+/g, " ");
    assert.ok(text.includes(phrase), `${skill} no longer titles its tab by the spine's step: ${phrase}`);
  }
});

/** `<repo-relative file>:<line>` of each match of `re` in `files`; a match may span lines. */
function matchLines(files: string[], re: RegExp): string[] {
  const global = new RegExp(re.source, re.flags.includes("g") ? re.flags : `${re.flags}g`);
  return files.flatMap((file) => {
    const text = fs.readFileSync(file, "utf8");
    return [...text.matchAll(global)].map(
      (m) => `${path.relative(REPO_ROOT, file)}:${text.slice(0, m.index).split("\n").length}`,
    );
  });
}

/** Every file under the repo-relative `dirs`, walked recursively. */
function filesUnder(dirs: string[]): string[] {
  return dirs.flatMap((dir) =>
    fs
      .readdirSync(path.join(REPO_ROOT, dir), { recursive: true, encoding: "utf8" })
      .map((rel) => path.join(REPO_ROOT, dir, rel))
      .filter((file) => fs.statSync(file).isFile()),
  );
}

// STARK-13523 retired Kevin, the request desk for one repo. A worker runs its
// own repo's release chain by the spine's §8. A need in another repo goes to
// a worker there (STARK-13637): a Minion reports it `blocked` and Gru files the
// sub-ticket, launches its Minion and sends `unblocked`; Agnes, with no
// leader, files the sub-ticket and launches its Agnes herself. Gru carries
// none of the gates STARK-13637 removed. In a no-queue repo whose done is
// *released*, Gru's merge hold lasts until the previous `done`, so two release
// chains never run there at once. No skill, shared doc, config or agent doc
// names the retired desk again: a substring match, as the ticket's acceptance
// grep is, so `kevin_idle` counts.
test("skill smoke: §8 — a worker releases its own repo and routes another repo's need", () => {
  const spine = fs.readFileSync(path.join(REPO_ROOT, "standards", "worker-spine.md"), "utf8");
  const section = /^## 8\. Releases and other repos\n([\s\S]*)/m.exec(spine)?.[1] ?? "";
  assert.ok(section.includes("**A release of your own repo is yours.**"), "worker-spine.md §8 no longer gives a worker its own release");
  assert.ok(section.includes("**A need in another repo is a `blocked`.**"), "worker-spine.md §8 no longer makes another repo's need a `blocked`");
  const flat = section.replace(/\s+/g, " ");
  assert.ok(flat.includes("**With a leader** (`/minion`): report it to your leader"), "worker-spine.md §8 no longer has a led worker report it");
  assert.ok(flat.includes("**With no leader** (`/agnes`): comment it on your ticket"), "worker-spine.md §8 no longer has Agnes stop on it");
  for (const step of ["alfred task new --on-repo", "valkyrie agnes STARK-m"]) {
    assert.ok(!flat.includes(step), `worker-spine.md §8 has a worker file or launch work in another repo again: ${step}`);
  }
  const gaps = (/^## 6\. Gaps\n([\s\S]*?)^## /m.exec(spine)?.[1] ?? "").replace(/\s+/g, " ");
  assert.ok(gaps.includes("only when the gap clears the root rules' ticket bar"), "worker-spine.md §6 no longer limits a follow-up to the ticket bar");
  assert.ok(!gaps.includes("fits the sitting"), "worker-spine.md §6 fixes side work again");
  const gru = fs.readFileSync(path.join(skillDir("gru"), "SKILL.md"), "utf8").replace(/\s+/g, " ");
  assert.ok(
    gru.includes("hold its merge until the previous `done` is confirmed. In a repo whose done is *released*, that `done` comes after the release"),
    "gru lifts a no-queue repo's merge hold before the previous release ends",
  );
  assert.ok(gru.includes("send that Minion `unblocked <what cleared it>`"), "gru no longer sends a cleared Minion `unblocked`");
  assert.doesNotMatch(
    gru,
    /operator did not name|the operator decides whether|operator's call, not yours|operator's to sweep|registry is the operator's|run by the operator|ask the operator nothing/,
    "gru gives a step back to the operator",
  );
  const minion = fs.readFileSync(path.join(skillDir("minion"), "SKILL.md"), "utf8");
  assert.ok(minion.includes("**`unblocked` resumes you.**"), "minion lost its `unblocked` resume");
  const hits = [
    ...filesUnder(["skill", "standards", "plugins", "global"]),
    ...["CLAUDE.md", "AGENTS.md", "README.md"].map((name) => path.join(REPO_ROOT, name)),
  ]
    .filter((file) => /kevin/i.test(fs.readFileSync(file, "utf8")))
    .map((file) => path.relative(REPO_ROOT, file));
  assert.deepEqual(hits, [], "a skill, shared doc, config or agent doc names the retired Kevin desk");
});

// STARK-12113: cloud dispatch is deprecated (no cloud seats), so Gru works
// every ticket with a Minion, and /stark-ticket writes no routing verdict.
// This is that ticket's acceptance grep, over the same trees, plus the marker
// it misses: the old `merge <PR> for STARK-n` request carries no "cloud"
// word, and "cloud routing" / "cloud-routed" end past `route`. So no one
// file can bring the route back alone.
const CLOUD_ROUTE_RE = /cloud (ticket|pr|session|pass|fallback|route)s?\b|runs_in|## Runs in|idun cc (dispatch|session)|cloud[- ]rout|Gru: cloud|merge <PR( url)?> for STARK/i;

test("skill smoke: skills, standards and agent docs carry no cloud route", () => {
  const files = [
    ...filesUnder(["skill", "standards", "plugins"]),
    path.join(REPO_ROOT, "CLAUDE.md"),
    path.join(REPO_ROOT, "AGENTS.md"),
  ];
  assert.deepEqual(matchLines(files, CLOUD_ROUTE_RE), [], "the cloud route is back (STARK-12113 removed it)");
});

// STARK-10523: a Minion whose brief reads `leader operator` reports in its own
// tab, and `--new-tab --leader operator` is a launch shape of its own. The
// two-shape count ("no third shape") must not come back, while the rule that
// some shape always receives the report stays. Its wait for the operator's
// `stand down` is a stand-down term, so the shared contract carries it.
test("skill smoke: minion — the operator-leader shape", () => {
  const minion = fs.readFileSync(path.join(skillDir("minion"), "SKILL.md"), "utf8");
  const standDown = fs.readFileSync(path.join(REPO_ROOT, "standards", "stand-down.md"), "utf8");
  const launch = fs.readFileSync(LAUNCH_DOC, "utf8").replace(/\s+/g, " ");
  const fence = fencedLaunchLines(LAUNCH_DOC, /^\s*valkyrie minion\b/);
  assert.ok(fence.some((line) => /--leader <peer>\|operator\b/.test(line)), "the valkyrie minion line no longer passes --leader operator through");
  assert.ok(minion.includes("**`leader operator`:**"), "minion's Reporting lost the operator route");
  assert.ok(launch.includes("**Minion, `leader operator`:**"), "the launch doc lost the operator-leader shape");
  assert.ok(!launch.includes("no third shape"), "the launch doc still counts two launch shapes");
  assert.ok(launch.includes("no launch in which nobody receives a Minion's report"), "the launch doc lost the rule that some launch receives the report");
  assert.ok(standDown.includes("brief reads `leader operator` waits for one word"), "stand-down.md lost the operator-led Minion's wait");
});

// Gru stands down at the end of a finished run, but only in the worktree
// valkyrie made for its launch id: any other path is a session that is not
// Gru's to close. Its branch was never pushed, so the contract carries Gru's
// own unpushed check, and Gru deletes the branch that no cleanup reaches.
test("skill smoke: gru — stands down only in its own worktree, after a finished run", () => {
  const gru = fs.readFileSync(path.join(skillDir("gru"), "SKILL.md"), "utf8");
  const standDown = fs.readFileSync(path.join(REPO_ROOT, "standards", "stand-down.md"), "utf8").replace(/\s+/g, " ");
  const terms = fs.readFileSync(path.join(skillDir("gru"), "references", "stand-down.md"), "utf8").replace(/\s+/g, " ");
  const section = (gru.split("\n## Stand down\n")[1] ?? "").split("\n## ")[0].replace(/\s+/g, " ");
  assert.ok(section.includes("](../../standards/stand-down.md)"), "gru's Stand down no longer runs the shared contract");
  assert.ok(section.includes("](references/stand-down.md)"), "gru's Stand down no longer points at its terms");
  for (const text of [section, terms]) {
    assert.ok(text.includes("names no blocked or held ticket and no open question"), "gru stands down with a ticket still blocked, held or open");
  }
  assert.ok(section.includes("only in the worktree valkyrie made for your launch id"), "gru's Stand down lost its own-worktree rule");
  assert.ok(terms.includes("Its last path segment must be your launch id"), "gru stands down outside its own worktree again");
  assert.ok(terms.includes("`muxctl poison-pill --delete-branch --json`"), "gru's stand-down no longer deletes its branch");
  assert.ok(gru.replace(/\s+/g, " ").includes("Then [stand down](#stand-down)."), "gru's step 6 no longer ends in the stand-down");
  assert.ok(standDown.includes("`git -C <that path> log --oneline HEAD --not --remotes`"), "stand-down.md lost Gru's unpushed check");
  assert.ok(standDown.includes("`/gru` at the end of a finished run"), "stand-down.md no longer names /gru as a caller");
});

// ---------------------------------------------------------------------------
// 4b. The stark-factory copies (STARK-20823). `orchestrator`, `executor` and
//     `solo-agent` copy `gru`, `minion` and `agnes` under new names, and
//     `plugins/stark-factory/docs/` copies their three shared docs. Each case above that
//     names an original file has its copy here, on the copied files. The link
//     check reaches `plugins/stark-factory/docs/` through
//     SHARED_DOC_DIRS.
// ---------------------------------------------------------------------------

const FACTORY_DOCS = path.join(PLUGINS_ROOT, "stark-factory", "docs");
const FACTORY_LAUNCH_DOC = path.join(FACTORY_DOCS, "launch.md");
const FACTORY_WORKERS = ["solo-agent", "orchestrator", "executor"];

test("skill smoke: plugins/stark-factory/docs/launch.md — Orchestrator is never launched on a ticket it works", () => {
  const lines = fencedLaunchLines(FACTORY_LAUNCH_DOC, /^\s*valkyrie launch orchestrator\b/);
  assert.equal(lines.length, 1, "expected exactly one fenced `valkyrie launch orchestrator` launch form");
  for (const line of lines) {
    for (const operand of gruLaunchOperands(line, "launch orchestrator")) {
      assert.match(
        operand,
        /^(<epic>|--tickets\s+\S+)$/,
        `Orchestrator launched on something other than the epic or --tickets: ${line.trim()}`,
      );
    }
    assert.match(line, /--executor-agent\b/, "the Executors' agent rides --executor-agent");
    assert.match(line, /--agent\b/, "Orchestrator's own runtime rides --agent");
  }
  assert.match(fs.readFileSync(FACTORY_LAUNCH_DOC, "utf8"), /Never the id of a ticket Orchestrator will work/);
});

test("skill smoke: the stark-factory worker skills point --new-tab at their one launch doc", () => {
  for (const name of FACTORY_WORKERS) {
    const text = fs.readFileSync(path.join(skillDir(name), "SKILL.md"), "utf8");
    assert.ok(text.includes("](../../docs/launch.md)"), `skill/${name} no longer points --new-tab at plugins/stark-factory/docs/launch.md`);
    assert.deepEqual(
      fencedLaunchLines(path.join(skillDir(name), "SKILL.md"), /^\s*valkyrie (launch )?(orchestrator|executor|solo-agent)\b/),
      [],
      `skill/${name} carries its own fenced valkyrie launch line again`,
    );
  }
});

for (const file of ["plugins/stark-factory/skills/solo-agent/SKILL.md", "plugins/stark-factory/skills/orchestrator/SKILL.md", "plugins/stark-factory/skills/executor/SKILL.md", "plugins/stark-factory/docs/launch.md"]) {
  test(`skill smoke: ${file} — no fenced \`muxctl ticket\` launch line`, () => {
    const lines = fencedLaunchLines(path.join(REPO_ROOT, ...file.split("/")), /^\s*(muxctl|hermod) ticket\b/);
    assert.deepEqual(lines, [], `${file} still launches through muxctl ticket`);
  });
}

// The factory runs on host contract v1 (STARK-21032): the host's verbs launch,
// watch, message and stop each worker, so no factory file names the backend,
// reads a screen to guess a state, or wakes on a timer.
const factoryFiles = (dir: string): string[] =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    // `claude plugin eval` writes its run output under `evals/results/`, which git ignores.
    if (entry.isDirectory()) return entry.name === "results" && path.basename(dir) === "evals" ? [] : factoryFiles(full);
    return /\.(md|ts|json)$/.test(entry.name) ? [full] : [];
  });

test("skill smoke: plugins/stark-factory — no file names the backend, a screen read or a timer wake", () => {
  const files = factoryFiles(path.join(PLUGINS_ROOT, "stark-factory"));
  assert.ok(files.length > 20, "the factory walk found too few files to mean anything");
  for (const file of files) {
    const text = fs.readFileSync(file, "utf8");
    for (const banned of ["muxctl", "capture-pane", "read-screen", "sleep 600", "poison-pill"]) {
      assert.ok(!text.includes(banned), `${path.relative(REPO_ROOT, file)} names \`${banned}\`: use the host contract's verbs`);
    }
  }
});

test("skill smoke: plugins/stark-factory/docs — the stand-down keeps only the agent's rules, and stops by valkyrie stop", () => {
  const raw = fs.readFileSync(path.join(FACTORY_DOCS, "stand-down.md"), "utf8");
  assert.ok(raw.trimEnd().split("\n").length <= 60, "stand-down.md grew past 60 lines: the host's stop holds the mechanics");
  const standDown = raw.replace(/\s+/g, " ");
  assert.ok(fencedLines(raw).some((line) => line.trim() === "valkyrie stop --json"), "stand-down.md lost its fenced `valkyrie stop --json`");
  assert.ok(standDown.includes("`valkyrie stop --dry-run --json`"), "stand-down.md no longer reads the checks before it reports");
  assert.ok(standDown.includes("**Report first, then stop.**"), "stand-down.md no longer reports before the stop");
  assert.ok(standDown.includes("`armed: true` is the only proof it took"), "stand-down.md lost its one proof");
  assert.ok(standDown.includes("**Never run it twice.**"), "stand-down.md no longer forbids a second stop");
  assert.ok(standDown.includes("**Never on `blocked` or `follow-up … stopping`.**"), "stand-down.md stands down on a stopping exit");
  assert.ok(standDown.includes("**Never from a subagent.**") && standDown.includes("`$TMUX_PANE`"), "stand-down.md lost its subagent hard stop");
});

test("skill smoke: plugins/stark-factory/docs — the standing GO lives in the spine's §3", () => {
  const spine = fs.readFileSync(path.join(FACTORY_DOCS, "worker-spine.md"), "utf8");
  assert.match(spine, /^## 3\. Verify live$/m, "worker-spine.md lost §3's heading, which the worker skills anchor");
  const section = /^## 3\. Verify live\n([\s\S]*?)^## /m.exec(spine)?.[1] ?? "";
  assert.ok(section.includes("standing GO"), "worker-spine.md §3 no longer carries the standing GO");
  for (const skill of FACTORY_WORKERS) {
    const text = fs.readFileSync(path.join(skillDir(skill), "SKILL.md"), "utf8");
    assert.ok(text.includes("docs/worker-spine.md#3-verify-live"), `${skill} no longer points at the spine's §3 for the standing GO`);
  }
});

test("skill smoke: plugins/stark-factory/docs — the scoped re-run after --fix lives in the spine's §5", () => {
  const spine = fs.readFileSync(path.join(FACTORY_DOCS, "worker-spine.md"), "utf8");
  const heading = "## 5. Re-verify after `--fix`, and post the runs on the PR";
  assert.ok(spine.split("\n").includes(heading), "worker-spine.md lost §5's heading, which the worker skills anchor");
  const sectionOf = (title: string) =>
    (spine.split(`\n${title}\n`)[1] ?? "").split(/\n## /)[0].replace(/\s+/g, " ");
  const section = sectionOf(heading);
  assert.ok(section.includes("smoke check"), "worker-spine.md §5 no longer scopes the re-run to what --fix changed plus a smoke check");
  assert.ok(section.includes("second PR comment"), "worker-spine.md §5 no longer posts the re-run as a second PR comment");
  const verify = sectionOf("## 3. Verify live");
  assert.ok(verify.includes("once for each round of the live check"), "worker-spine.md §3 no longer starts the surface once for each round");
  for (const skill of FACTORY_WORKERS) {
    const text = fs.readFileSync(path.join(skillDir(skill), "SKILL.md"), "utf8").replace(/\s+/g, " ");
    assert.ok(
      text.includes("docs/worker-spine.md#5-re-verify-after---fix-and-post-the-runs-on-the-pr"),
      `${skill} no longer points at the spine's §5 for the scope of the re-run`,
    );
    assert.ok(!text.includes("re-run the live check after a `--fix` round and post that"), `${skill} restates the old full re-run after --fix`);
  }
});

test("skill smoke: plugins/stark-factory/docs — the progress-file rule lives in the spine", () => {
  const spine = fs.readFileSync(path.join(FACTORY_DOCS, "worker-spine.md"), "utf8");
  assert.match(spine, /^### Progress file$/m, "worker-spine.md lost its Progress file heading, which the worker skills anchor");
  const section = /^### Progress file\n([\s\S]*?)^## /m.exec(spine)?.[1] ?? "";
  assert.match(
    section,
    /^mkdir -p ~\/\.cache\/stark-factory && jq -n .* > ~\/\.cache\/stark-factory\/<ticket>\.json\.tmp && mv ~\/\.cache\/stark-factory\/<ticket>\.json\.tmp ~\/\.cache\/stark-factory\/<ticket>\.json$/m,
    "worker-spine.md's Progress file no longer writes a .tmp and renames it over the file",
  );
  assert.ok(section.includes(`'"'"'`), "worker-spine.md's Progress file no longer quotes a ' as '\"'\"'");
  assert.ok(!section.includes(`'\\''`), "worker-spine.md's Progress file quotes a ' with a backslash, which Claude's worktree guard refuses");
  for (const file of ["plugins/stark-factory/skills/solo-agent/SKILL.md", "plugins/stark-factory/skills/orchestrator/SKILL.md", "plugins/stark-factory/skills/executor/SKILL.md", "mods/stark-factory-progress/README.md"]) {
    const text = fs.readFileSync(path.join(REPO_ROOT, ...file.split("/")), "utf8");
    assert.ok(text.includes("worker-spine.md#progress-file"), `${file} no longer points at the spine's progress-file rule`);
  }
});

test("skill smoke: plugins/stark-factory/docs — the launch titles the tab, and no worker renames it", () => {
  const spine = fs.readFileSync(path.join(FACTORY_DOCS, "worker-spine.md"), "utf8");
  assert.match(spine, /^### Your tab$/m, "worker-spine.md lost its Your tab heading");
  const section = (/^### Your tab\n([\s\S]*?)^### /m.exec(spine)?.[1] ?? "").replace(/\s+/g, " ");
  assert.ok(section.includes("`valkyrie launch` titles your tab with your launch name"), "worker-spine.md no longer leaves the title to the launch");
  assert.ok(section.includes("Do not rename the tab."), "worker-spine.md no longer forbids a rename");
  for (const skill of [...FACTORY_WORKERS, "supervisor"]) {
    const text = fs.readFileSync(path.join(skillDir(skill), "SKILL.md"), "utf8");
    assert.ok(!/title-your-tab|Title your tab/.test(text), `${skill} renames its tab again`);
  }
});

test("skill smoke: plugins/stark-factory/docs §8 — a worker releases its own repo and routes another repo's need", () => {
  const spine = fs.readFileSync(path.join(FACTORY_DOCS, "worker-spine.md"), "utf8");
  const section = /^## 8\. Releases and other repos\n([\s\S]*)/m.exec(spine)?.[1] ?? "";
  assert.ok(section.includes("**A release of your own repo is yours.**"), "worker-spine.md §8 no longer gives a worker its own release");
  assert.ok(section.includes("**A need in another repo is a `blocked`.**"), "worker-spine.md §8 no longer makes another repo's need a `blocked`");
  const flat = section.replace(/\s+/g, " ");
  assert.ok(flat.includes("**With a leader** (`/executor`): report it to your leader"), "worker-spine.md §8 no longer has a led worker report it");
  assert.ok(flat.includes("**With no leader** (`/solo-agent`): comment it on your ticket"), "worker-spine.md §8 no longer has a Solo agent stop on it");
  for (const step of ["ticketctl task new --on-repo", "valkyrie solo-agent"]) {
    assert.ok(!flat.includes(step), `worker-spine.md §8 has a worker file or launch work in another repo again: ${step}`);
  }
  const gaps = (/^## 6\. Gaps\n([\s\S]*?)^## /m.exec(spine)?.[1] ?? "").replace(/\s+/g, " ");
  assert.ok(gaps.includes("only when the gap clears [the charter's ticket bar](charter.md#ticket-bar)"), "worker-spine.md §6 no longer limits a follow-up to the ticket bar");
  assert.ok(!gaps.includes("fits the sitting"), "worker-spine.md §6 fixes side work again");
  const orchestrator = fs.readFileSync(path.join(skillDir("orchestrator"), "SKILL.md"), "utf8").replace(/\s+/g, " ");
  assert.ok(
    orchestrator.includes("hold its merge until the previous `done` is confirmed. In a repo whose done is *released*, that `done` comes after the release"),
    "orchestrator lifts a no-queue repo's merge hold before the previous release ends",
  );
  assert.ok(orchestrator.includes("send that Executor `unblocked <what cleared it>`"), "orchestrator no longer sends a cleared Executor `unblocked`");
  assert.doesNotMatch(
    orchestrator,
    /operator did not name|the operator decides whether|operator's call, not yours|operator's to sweep|registry is the operator's|run by the operator|ask the operator nothing/,
    "orchestrator gives a step back to the operator",
  );
  const executor = fs.readFileSync(path.join(skillDir("executor"), "SKILL.md"), "utf8");
  assert.ok(executor.includes("**`unblocked` resumes you.**"), "executor lost its `unblocked` resume");
});

test("skill smoke: executor — the operator-leader shape", () => {
  const executor = fs.readFileSync(path.join(skillDir("executor"), "SKILL.md"), "utf8");
  const standDown = fs.readFileSync(path.join(FACTORY_DOCS, "stand-down.md"), "utf8");
  const launch = fs.readFileSync(FACTORY_LAUNCH_DOC, "utf8").replace(/\s+/g, " ");
  const fence = fencedLaunchLines(FACTORY_LAUNCH_DOC, /^\s*valkyrie launch executor\b/);
  assert.ok(fence.some((line) => /--leader <peer>\|operator\b/.test(line)), "the valkyrie launch executor line no longer passes --leader operator through");
  assert.ok(executor.includes("**`leader operator`:**"), "executor's Reporting lost the operator route");
  assert.ok(launch.includes("**Executor, `leader operator`:**"), "the launch doc lost the operator-leader shape");
  assert.ok(!launch.includes("no third shape"), "the launch doc still counts two launch shapes");
  assert.ok(launch.includes("no launch in which nobody receives an Executor's report"), "the launch doc lost the rule that some launch receives the report");
  assert.ok(standDown.includes("brief reads `leader operator` waits for one word"), "stand-down.md lost the operator-led Executor's wait");
});

test("skill smoke: orchestrator — stands down only in its own worktree, after a finished run", () => {
  const orchestrator = fs.readFileSync(path.join(skillDir("orchestrator"), "SKILL.md"), "utf8");
  const standDown = fs.readFileSync(path.join(FACTORY_DOCS, "stand-down.md"), "utf8").replace(/\s+/g, " ");
  const terms = fs.readFileSync(path.join(skillDir("orchestrator"), "references", "stand-down.md"), "utf8").replace(/\s+/g, " ");
  const section = (orchestrator.split("\n## Stand down\n")[1] ?? "").split("\n## ")[0].replace(/\s+/g, " ");
  assert.ok(section.includes("](../../docs/stand-down.md)"), "orchestrator's Stand down no longer runs the shared contract");
  assert.ok(section.includes("](references/stand-down.md)"), "orchestrator's Stand down no longer points at its terms");
  for (const text of [section, terms]) {
    assert.ok(text.includes("names no blocked or held ticket and no open question"), "orchestrator stands down with a ticket still blocked, held or open");
  }
  assert.ok(section.includes("only in the worktree valkyrie made for your launch id"), "orchestrator's Stand down lost its own-worktree rule");
  assert.ok(terms.includes("Its last path segment must be your launch id"), "orchestrator stands down outside its own worktree again");
  assert.ok(terms.includes("The command** is `valkyrie stop --json`. It removes your worktree and its branch"), "orchestrator's stand-down no longer deletes its branch");
  assert.ok(terms.includes("`valkyrie stop --dry-run --json`"), "orchestrator's stand-down no longer reads the worktree the stop would remove");
  assert.ok(orchestrator.replace(/\s+/g, " ").includes("Then [stand down](#stand-down)."), "orchestrator's step 6 no longer ends in the stand-down");
  assert.ok(standDown.includes("`/orchestrator` at the end of a finished run"), "stand-down.md no longer names /orchestrator as a caller");
});

// ---------------------------------------------------------------------------
// 5. Every distinct in-repo `tools/*.ts` CLI mentioned by any skill exits
//    cleanly on --help. Run in parallel (~13 spawns total, ~600ms each
//    sequential → ~1.5s with parallelism).
// ---------------------------------------------------------------------------

const ALL_TS_REFS = (() => {
  const refs = new Set<string>();
  for (const c of Object.values(SKILL_CONTENT)) {
    for (const r of c.refs) {
      if (r.crossRepo) continue;
      if (r.kind !== "ts") continue;
      refs.add(path.relative(REPO_ROOT, path.join(SKILL_HOMES[c.name]!.root, r.relative)));
    }
  }
  return [...refs].sort();
})();

for (const relative of ALL_TS_REFS) {
  test(`skill smoke: ${relative} — exits cleanly on --help`, () => {
    const file = path.join(REPO_ROOT, relative);
    if (!fs.existsSync(file)) {
      // The reference-resolution test above already flagged this; don't
      // pile on with a duplicate spawn failure.
      return;
    }
    const result = spawnSync(
      "node",
      ["--no-warnings", file, "--help"],
      { encoding: "utf8", timeout: 15_000 },
    );
    // Exit 0 (help printed) or 1 (some CLIs return 1 from --help) are
    // both fine. What we're guarding against: a CLI that crashes —
    // signal, timeout, or any other non-clean exit.
    assert.ok(
      result.status === 0 || result.status === 1,
      `${relative} --help exited ${result.status} (signal=${result.signal}): ${(result.stderr ?? "").slice(0, 200)}`,
    );
  });
}
