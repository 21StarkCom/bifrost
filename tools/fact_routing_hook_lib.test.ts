// Tests for `tools/fact_routing_hook_lib.ts`. Covers the classifier (the corpus
// route, the implementation facts it leaves in memory, and the other null
// cases), the frontmatter/body parsers, the whole-word slug matcher (hyphenated
// slugs, no substring false-hits), the config-dir and auto-memory path rules,
// and the corpus slug reader. Every fixture is synthetic: real memory files are
// never copied in.
import { strict as assert } from "node:assert";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import {
  classifyMemory,
  frontmatterType,
  bodyOf,
  descriptionOf,
  fleetSlugsMentioned,
  claudeConfigDir,
  isAutoMemoryPath,
  resolveFleetSlugs,
  sensitiveKinds,
  defaultCorpusPath,
  FALLBACK_SLUGS,
  SCAFFOLD_NAMES,
} from "./fact_routing_hook_lib.ts";

const SLUGS = ["tyr", "frigg", "alfred", "meridian", "stark-tui", "plume"];

function note(type: string, body: string): string {
  return `---\nname: x\ntype: ${type}\n---\n\n${body}\n`;
}

test("frontmatterType reads the type; bodyOf strips frontmatter", () => {
  const c = note("project", "hello body");
  assert.equal(frontmatterType(c), "project");
  assert.equal(bodyOf(c).trim(), "hello body");
  assert.equal(frontmatterType("no frontmatter here"), undefined);
});

test("sensitiveKinds returns each kind once and keeps service accounts out of the email kind", () => {
  assert.deepEqual(sensitiveKinds("worker@demo.IAM, worker@demo.invalid.iam.gserviceaccount.com"), ["service-account address"]);
  assert.deepEqual(sensitiveKinds("worker@demo.iam.example, someone@example.com"), ["email address"]);
  assert.deepEqual(
    sensitiveKinds("a+b@example.com, b@example.com, worker@demo.iam, deadbeef-aaaa-bbbb-cccc-ddddeeeeffff, 000000000, MÍMIR item, mimir GET"),
    ["email address", "service-account address", "UUID-shaped id", "long digit run", "Mímir reference"],
  );
  assert.deepEqual(sensitiveKinds("mi\u0301mir get"), ["Mímir reference"]);
  assert.deepEqual(sensitiveKinds("00000000, 000000000"), ["long digit run"]);
  assert.deepEqual(sensitiveKinds("00000000, mimir can get items, mimir items, amimir get"), []);
});

test("sensitiveKinds detects key prefixes at the start of a token", () => {
  for (const prefix of ["sk-", "ghp_", "github_pat_", "xox", "AKIA", "-----BEGIN"]) {
    assert.deepEqual(sensitiveKinds(prefix), ["key prefix"], prefix);
    assert.deepEqual(sensitiveKinds(`(${prefix}demo)`), ["key prefix"], prefix);
    for (const preceding of ["a", "7", "-", "_", "é"]) {
      assert.deepEqual(sensitiveKinds(preceding + prefix), [], preceding + prefix);
    }
  }
  assert.deepEqual(sensitiveKinds("task- xoxo"), []);
});

test("sensitiveKinds accepts international email addresses and ignores Git SSH remotes", () => {
  for (const address of ["josé@example.com", "team@bücher.example", "contact@example.com: next steps"]) {
    assert.deepEqual(sensitiveKinds(address), ["email address"], address);
  }
  assert.deepEqual(sensitiveKinds("git@example.com:demo/alfred.git ssh://git@example.com/demo/alfred.git"), []);
});

test("fleetSlugsMentioned is whole-word and hyphen-safe (no substring hits)", () => {
  assert.deepEqual(fleetSlugsMentioned("stark-tui powers frigg's cockpit", SLUGS).sort(), ["frigg", "stark-tui"]);
  assert.deepEqual(fleetSlugsMentioned("startup friggin fritter", SLUGS), []); // no false hits
  assert.deepEqual(fleetSlugsMentioned("use tyr's clickup adapter", SLUGS), ["tyr"]); // apostrophe boundary
});

test("fleetSlugsMentioned never matches 21stark, the org and workspace name", () => {
  const text = "Edit ~/Code/21Stark/idavoll, sign com.21stark.goldfinger, file into the 21stark ClickUp space; frigg reads it.";
  assert.deepEqual(fleetSlugsMentioned(text, ["21stark", "frigg"]), ["frigg"]);
  assert.equal(classifyMemory(note("project", "Reach for ~/Code/21Stark/idavoll's setup."), "/x/projects/p/memory/f.md", ["21stark"]), null);
});

test("class 1 — product language + a fleet slug routes to corpus", () => {
  const c = note("project", "Reach for meridian for cron jobs instead of a one-off script.");
  assert.deepEqual(classifyMemory(c, "/x/projects/p/memory/f.md", SLUGS)?.route, "corpus");
  const d = note("project", "Reach for plume instead of a spreadsheet macro for xlsx output.");
  assert.deepEqual(classifyMemory(d, "/x/projects/p/memory/f.md", SLUGS)?.route, "corpus");
});

test("class 1 — a cross-repo relationship (two slugs) routes to corpus even without when-to-reach words", () => {
  const c = note("project", "frigg imports tyr connector libraries as a pinned module.");
  assert.equal(classifyMemory(c, "/x/projects/p/memory/f.md", SLUGS)?.route, "corpus");
});

test("null — an implementation fact about a repo stays in memory", () => {
  // Each note reads as when-to-reach language too, so only the implementation
  // check keeps it out of the corpus: a word marker alone is enough.
  for (const body of [
    "Reach for plume: the lint gate in tools/lint.ts trips on it.",
    "Reach for plume when a test needs an xlsx fixture.",
    "Use meridian for the CI cron, not a one-off script.",
  ]) {
    assert.equal(classifyMemory(note("project", body), "/x/projects/p/memory/f.md", SLUGS), null, body);
  }
});

test("null — a multi-repo implementation fact is not sent to the corpus", () => {
  // Two slugs would route to the corpus, but implementation markers keep it in
  // memory: the bare two-slug rule must not catch a repo's internals.
  const c = note("project", "frigg's cache schema is imported by tyr's sql adapter in internal/db.go.");
  assert.equal(classifyMemory(c, "/x/projects/p/memory/f.md", SLUGS), null);
  // An implementation word with no path keeps the bare two-slug rule off too.
  const d = note("project", "frigg's cache schema is imported by tyr's sql adapter.");
  assert.equal(classifyMemory(d, "/x/projects/p/memory/f.md", SLUGS), null);
});

test("null — implementation markers win over product language", () => {
  // File paths plus "use plume for": a repo note, not a fleet fact.
  const c = note("project", "Use plume for the sheet: pkg/xlsx/writer.go streams rows instead of buffering them.");
  assert.equal(classifyMemory(c, "/x/projects/p/memory/f.md", SLUGS), null);
  // The same selection words with no implementation marker go to the corpus.
  const d = note("project", "Use plume for the sheet instead of a spreadsheet macro.");
  assert.equal(classifyMemory(d, "/x/projects/p/memory/f.md", SLUGS)?.route, "corpus");
});

test("null — ordinary prose around one slug is not when-to-reach language", () => {
  for (const body of ["plume is a document toolkit.", "frigg is the cockpit.", "frigg owns the identity cache."]) {
    assert.equal(classifyMemory(note("project", body), "/x/projects/p/memory/f.md", SLUGS), null, body);
  }
});

test("null — a ticket progress log routes nowhere", () => {
  const fp = "/x/projects/p/memory/f.md";
  // Names one slug and says "is a": the old class-1 test sent this to the corpus.
  assert.equal(classifyMemory(note("project", "STARK-4242 done, merged 1a2b3c4. plume is a dependency of the report."), fp, SLUGS), null);
  // The headline is the description when there is one, and a log stays a log
  // whatever its body names — implementation markers and a second slug included.
  const described = "---\nname: x\ntype: project\ndescription: STARK-4242 shipped the frigg cache\n---\n\ntyr's schema in internal/db.go.\n";
  assert.equal(classifyMemory(described, fp, SLUGS), null);
  // The ticket id can lead the filename instead, and an epic says so first.
  assert.equal(classifyMemory(note("project", "DONE — frigg imports tyr as a pinned module."), "/x/projects/p/memory/stark-4242-frigg-cache.md", SLUGS), null);
  assert.equal(classifyMemory(note("project", "Epic STARK-4242 closed: frigg imports tyr."), fp, SLUGS), null);
});

test("a note that cites a finished ticket in passing is not a progress log", () => {
  // The note is about a fleet fact; the merged ticket is only a sibling it names.
  const c = "---\nname: x\ntype: project\ndescription: reach for frigg to pick the tracker (sibling STARK-4242 merged)\n---\n\nfrigg reads the remote of the cwd.\n";
  assert.equal(classifyMemory(c, "/x/projects/p/memory/frigg-tracker-routing.md", SLUGS)?.route, "corpus");
});

test("a ticket id alone, or a completion word alone, is not a progress log", () => {
  const fp = "/x/projects/p/memory/f.md";
  assert.equal(classifyMemory(note("project", "Reach for frigg to read the tracker (STARK-4242)."), fp, SLUGS)?.route, "corpus");
  assert.equal(classifyMemory(note("project", "Reach for frigg for the merged cache."), fp, SLUGS)?.route, "corpus");
  // "fail-closed" is not "closed", and "done-when" is not "done".
  assert.equal(classifyMemory(note("project", "STARK-4242: reach for frigg; its policy is fail-closed."), fp, SLUGS)?.route, "corpus");
  assert.equal(classifyMemory(note("project", "STARK-4242: reach for plume when a done-when needs a sheet."), fp, SLUGS)?.route, "corpus");
});

test("classifier scans the description field, not only the body", () => {
  const c = "---\nname: x\ntype: project\ndescription: Reach for meridian instead of a one-off cron script.\n---\n\nterse body.\n";
  assert.equal(descriptionOf(c), "Reach for meridian instead of a one-off cron script.");
  assert.equal(classifyMemory(c, "/x/projects/p/memory/f.md", SLUGS)?.route, "corpus");
});

test("fleetSlugsMentioned tolerates a regex-metachar slug (no throw)", () => {
  assert.deepEqual(fleetSlugsMentioned("built on node.js runtime", ["node.js", "frigg"]), ["node.js"]);
});

test("null — feedback and user types stay in Claude memory", () => {
  assert.equal(classifyMemory(note("feedback", "Reach for meridian; frigg is the cache."), "/x/projects/p/memory/f.md", SLUGS), null);
  assert.equal(classifyMemory(note("user", "Aryeh prefers Go and tyr."), "/x/projects/p/memory/f.md", SLUGS), null);
});

test("null — MEMORY.md index and no-signal facts are not flagged", () => {
  assert.equal(classifyMemory(note("project", "tyr frigg meridian"), "/x/projects/p/memory/MEMORY.md", SLUGS), null);
  assert.equal(classifyMemory(note("project", "Remember to buy milk on the way home."), "/x/projects/p/memory/f.md", SLUGS), null);
});

test("claudeConfigDir honors CLAUDE_CONFIG_DIR, else ~/.claude", () => {
  assert.equal(claudeConfigDir({}, "/home/x"), "/home/x/.claude");
  assert.equal(claudeConfigDir({ CLAUDE_CONFIG_DIR: "/home/x/.claude-work" }, "/home/x"), "/home/x/.claude-work");
});

test("isAutoMemoryPath matches <configDir>/projects/<p>/memory/<n>.md only", () => {
  const cfg = "/home/x/.claude-work";
  assert.equal(isAutoMemoryPath(`${cfg}/projects/p/memory/f.md`, cfg), true);
  assert.equal(isAutoMemoryPath(`${cfg}/projects/p/memory/sub/f.md`, cfg), false);
  assert.equal(isAutoMemoryPath(`${cfg}/projects/p/memory/f.txt`, cfg), false);
  // Another profile's memory, and a repo that merely has the same shape, are not this profile's.
  assert.equal(isAutoMemoryPath("/home/x/.claude/projects/p/memory/f.md", cfg), false);
  assert.equal(isAutoMemoryPath("/home/x/Code/r/.claude/projects/p/memory/f.md", "/home/x/.claude"), false);
});

test("resolveFleetSlugs reads one folder per entity: <repos|systems>/<slug>/index.md", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "fact-corpus-"));
  const entity = (sub: string, slug: string, file = "index.md") => {
    fs.mkdirSync(path.join(dir, sub, slug), { recursive: true });
    fs.writeFileSync(path.join(dir, sub, slug, file), "x");
  };
  try {
    entity("repos", "plume");
    entity("repos", "stark-tui");
    entity("systems", "mimir");
    entity("systems", "plume"); // an entity under both roots is one slug
    entity("repos", "no-index", "notes.md"); // a folder without an index.md is not an entity
    entity("repos", "_template"); // nor is a non-kebab folder
    entity("repos", "template"); // nor a scaffold name
    entity("repos", "21stark"); // an entity, though fleetSlugsMentioned never matches it
    fs.writeFileSync(path.join(dir, "repos", "README.md"), "x");
    fs.writeFileSync(path.join(dir, "repos", "frigg.md"), "x"); // the retired flat-file layout
    assert.deepEqual(resolveFleetSlugs(dir).sort(), ["21stark", "mimir", "plume", "stark-tui"]);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("resolveFleetSlugs is empty when the corpus is absent", () => {
  assert.deepEqual(resolveFleetSlugs(path.join(os.tmpdir(), "no-such-corpus-xyz")), []);
});

test("FALLBACK_SLUGS are unique kebab slugs, none of them a scaffold name", () => {
  assert.equal(new Set(FALLBACK_SLUGS).size, FALLBACK_SLUGS.length);
  for (const s of FALLBACK_SLUGS) {
    assert.match(s, /^[a-z0-9][a-z0-9-]*$/);
    assert.equal(SCAFFOLD_NAMES.has(s), false, s);
  }
});

test("defaultCorpusPath is $ATLAS_ECOSYSTEM_PATH, else ~/Code/Vaults/vault-ecosystem", () => {
  const saved = process.env.ATLAS_ECOSYSTEM_PATH;
  try {
    delete process.env.ATLAS_ECOSYSTEM_PATH;
    assert.equal(defaultCorpusPath("/h"), path.join("/h", "Code", "Vaults", "vault-ecosystem"));
    process.env.ATLAS_ECOSYSTEM_PATH = "/elsewhere";
    assert.equal(defaultCorpusPath("/h"), "/elsewhere");
  } finally {
    if (saved === undefined) delete process.env.ATLAS_ECOSYSTEM_PATH;
    else process.env.ATLAS_ECOSYSTEM_PATH = saved;
  }
});
