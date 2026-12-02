// fact_routing_hook CLI end to end: a PostToolUse payload on stdin, a throwaway
// HOME, and what Claude Code consumes: the stdout JSON whose `additionalContext`
// is the only PostToolUse output the model sees. The hook writes no file.
import { strict as assert } from "node:assert";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";

const CLI = path.join(import.meta.dirname, "fact_routing_hook.ts");
const MEMORY = "---\nname: probe\ndescription: alfred is the tool for tickets\ntype: project\n---\nReach for alfred instead of fenrir.\n";
// A slug only the fixture corpus knows: a flag naming it proves the hook read
// the corpus, since no built-in list carries it.
const FIXTURE_ONLY = "---\nname: probe\ndescription: reach for zz-fixture-repo for probes\ntype: project\n---\nNothing else.\n";
const FALLBACK_NOTE = /no fleet entity found under .*built-in list of \d+ slugs/;

function run(home: string, filePath: string, extraEnv: Record<string, string> = {}) {
  const env: NodeJS.ProcessEnv = { ...process.env, HOME: home, ATLAS_ECOSYSTEM_PATH: path.join(home, "corpus"), ...extraEnv };
  if (!("CLAUDE_CONFIG_DIR" in extraEnv)) delete env.CLAUDE_CONFIG_DIR;
  const input = JSON.stringify({ tool_name: "Write", tool_input: { file_path: filePath } });
  return spawnSync(process.execPath, ["--no-warnings", CLI], { input, env, encoding: "utf8" });
}

// A throwaway HOME holding one auto-memory file and a folder-per-entity corpus.
function withMemory(configRel: string, fn: (home: string, cfg: string, memory: string) => void, content = MEMORY): void {
  const home = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "fact-hook-")));
  try {
    const cfg = path.join(home, configRel);
    const memory = path.join(cfg, "projects", "p", "memory", "probe.md");
    fs.mkdirSync(path.dirname(memory), { recursive: true });
    fs.writeFileSync(memory, content);
    for (const rel of ["repos/alfred", "systems/zz-fixture-repo"]) {
      fs.mkdirSync(path.join(home, "corpus", rel), { recursive: true });
      fs.writeFileSync(path.join(home, "corpus", rel, "index.md"), "x");
    }
    fn(home, cfg, memory);
  } finally {
    fs.rmSync(home, { recursive: true, force: true });
  }
}

function advisoryOf(stdout: string): string {
  return JSON.parse(stdout).hookSpecificOutput.additionalContext;
}

// Every entry under a dir (files, dirs and links), relative and sorted: the hook
// adds none, so a dir or a dangling link it made shows here too.
function filesUnder(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  return (fs.readdirSync(dir, { recursive: true }) as string[]).map((rel) => rel.split(path.sep).join("/")).sort();
}
const ONLY_THE_MEMORY = ["projects", "projects/p", "projects/p/memory", "projects/p/memory/probe.md"];

test("a flagged memory's advisory reaches the model as additionalContext, and the hook writes no file", () => {
  withMemory(".claude", (home, cfg, memory) => {
    const r = run(home, memory);
    assert.equal(r.status, 0, r.stderr);
    assert.equal(r.stderr, "");
    const out = JSON.parse(r.stdout);
    assert.equal(out.hookSpecificOutput.hookEventName, "PostToolUse");
    assert.match(out.hookSpecificOutput.additionalContext, /^↳ fact-routing: probe\.md looks like it belongs in the vault-ecosystem corpus/);
    assert.match(
      out.hookSpecificOutput.additionalContext,
      /Move it there now only if it says how fleet repos relate or when to reach one; else keep it here\. Nothing records this flag for later\.$/,
    );
    assert.deepEqual(filesUnder(cfg), ONLY_THE_MEMORY);
    assert.doesNotMatch(out.hookSpecificOutput.additionalContext, FALLBACK_NOTE);
    assert.doesNotMatch(out.hookSpecificOutput.additionalContext, /Sensitive details/);
  });
});

test("a flagged memory's advisory names the kinds from its description and body, without values", () => {
  const email = "josé@example.com";
  const id = "deadbeef-aaaa-bbbb-cccc-ddddeeeeffff";
  const content = MEMORY.replace("tool for tickets", `tool for tickets (${email})`) + `Reference: ${id}\n`;
  withMemory(".claude", (home, cfg, memory) => {
    const namedMemory = path.join(path.dirname(memory), `${id}.md`);
    fs.renameSync(memory, namedMemory);
    const r = run(home, namedMemory, { ATLAS_ECOSYSTEM_PATH: path.join(home, email) });
    assert.equal(r.status, 0, r.stderr);
    assert.equal(r.stderr, "");
    const advisory = advisoryOf(r.stdout);
    assert.match(advisory, /\n↳ fact-routing: Sensitive details found \(email address, UUID-shaped id\)\. Remove these details before moving the fact\.\n/);
    assert.match(advisory, /no fleet entity found under the configured corpus path/);
    assert.ok(!advisory.includes(email));
    assert.ok(!advisory.includes(id));
    assert.ok(!advisory.includes("Move it there now"));
    assert.deepEqual(filesUnder(cfg), [...ONLY_THE_MEMORY.slice(0, -1), `projects/p/memory/${id}.md`]);
  }, content);
});

test("Mímir and a command word in different fields do not form a reference", () => {
  const content = "---\nname: probe\ndescription: Reach for alfred or Mímir\ntype: project\n---\nGet a tracker with alfred.\n";
  withMemory(".claude", (home, _cfg, memory) => {
    const r = run(home, memory);
    assert.equal(r.status, 0, r.stderr);
    assert.doesNotMatch(advisoryOf(r.stdout), /Sensitive details/);
  }, content);
});

test("slugs come from the corpus checkout's entity folders, not the built-in list", () => {
  withMemory(".claude", (home, cfg, memory) => {
    const r = run(home, memory);
    assert.equal(r.status, 0, r.stderr);
    assert.match(advisoryOf(r.stdout), /mentions zz-fixture-repo /);
    assert.doesNotMatch(advisoryOf(r.stdout), FALLBACK_NOTE);
    assert.deepEqual(filesUnder(cfg), ONLY_THE_MEMORY);
  }, FIXTURE_ONLY);
});

test("with no corpus the hook falls back to the built-in list, and a flag says so", () => {
  withMemory(".claude", (home, cfg, memory) => {
    const flagged = run(home, memory, { ATLAS_ECOSYSTEM_PATH: path.join(home, "no-corpus") });
    assert.equal(flagged.status, 0, flagged.stderr);
    const [advisory, note, ...rest] = advisoryOf(flagged.stdout).split("\n");
    assert.match(advisory, /^↳ fact-routing: probe\.md looks like it belongs in the vault-ecosystem corpus/);
    assert.match(note, FALLBACK_NOTE);
    assert.ok(note.includes(path.join(home, "no-corpus")));
    assert.deepEqual(rest, []);
    assert.deepEqual(filesUnder(cfg), ONLY_THE_MEMORY);
  });
  // The fixture-only slug is in no built-in list, so nothing is flagged, and
  // the hook prints nothing: the fallback note rides only on a flag.
  withMemory(".claude", (home, cfg, memory) => {
    const quiet = run(home, memory, { ATLAS_ECOSYSTEM_PATH: path.join(home, "no-corpus") });
    assert.equal(quiet.status, 0, quiet.stderr);
    assert.equal(quiet.stdout, "");
    assert.deepEqual(filesUnder(cfg), ONLY_THE_MEMORY);
  }, FIXTURE_ONLY);
});

test("an unflagged memory with an email address prints nothing", () => {
  withMemory(".claude", (home, cfg, memory) => {
    const r = run(home, memory);
    assert.equal(r.status, 0, r.stderr);
    assert.equal(r.stdout, "");
    assert.deepEqual(filesUnder(cfg), ONLY_THE_MEMORY);
  }, "---\nname: probe\ntype: project\n---\nRemember someone@example.com.\n");
});

test("CLAUDE_CONFIG_DIR moves the memory root", () => {
  withMemory(".claude-work", (home, cfg, memory) => {
    const r = run(home, memory, { CLAUDE_CONFIG_DIR: cfg });
    assert.equal(r.status, 0, r.stderr);
    assert.match(advisoryOf(r.stdout), /^↳ fact-routing: probe\.md looks like it belongs in the vault-ecosystem corpus/);
    assert.deepEqual(filesUnder(cfg), ONLY_THE_MEMORY);
    assert.equal(fs.existsSync(path.join(home, ".claude")), false);
  });
});

test("an implementation fact is routed nowhere: no advisory names an agent file", () => {
  const IMPL = "---\nname: probe\ndescription: alfred's CI gate runs the race tests\ntype: project\n---\nRun the gate before a merge.\n";
  withMemory(".claude", (home, cfg, memory) => {
    const r = run(home, memory);
    assert.equal(r.status, 0, r.stderr);
    assert.equal(r.stdout, "");
    assert.deepEqual(filesUnder(cfg), ONLY_THE_MEMORY);
  }, IMPL);
  // On the built-in list too: no fallback note without a flag.
  withMemory(".claude", (home, cfg, memory) => {
    const r = run(home, memory, { ATLAS_ECOSYSTEM_PATH: path.join(home, "no-corpus") });
    assert.equal(r.status, 0, r.stderr);
    assert.equal(r.stdout, "");
    assert.deepEqual(filesUnder(cfg), ONLY_THE_MEMORY);
  }, IMPL);
});

test("a repo's own .claude/projects/*/memory file is not auto-memory: no output, no file", () => {
  withMemory(path.join("Code", "r", ".claude"), (home, cfg, memory) => {
    const r = run(home, memory); // the profile is ~/.claude, not the repo's .claude
    assert.equal(r.status, 0, r.stderr);
    assert.equal(r.stdout, "");
    assert.deepEqual(filesUnder(cfg), ONLY_THE_MEMORY);
    assert.equal(fs.existsSync(path.join(home, ".claude")), false);
  });
});
