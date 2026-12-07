import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { compareVersions, leftOut, renameInstallNames, setEntryVersion } from "./evinced_export.ts";

// Each test builds a source tree (a bifrost-shaped git repo holding a copy of
// the tool) and a marketplace checkout, and runs the copied tool: the tool
// resolves its source root from its own folder.
const here = import.meta.dirname;
const { GIT_DIR: _d, GIT_WORK_TREE: _w, GIT_INDEX_FILE: _i, ...baseEnv } = process.env;
const env = {
  ...baseEnv,
  GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_SYSTEM: "/dev/null",
  GIT_AUTHOR_NAME: "t", GIT_AUTHOR_EMAIL: "t@example.invalid",
  GIT_COMMITTER_NAME: "t", GIT_COMMITTER_EMAIL: "t@example.invalid",
};

function git(cwd: string, ...args: string[]): string {
  const r = spawnSync("git", ["-C", cwd, ...args], { encoding: "utf8", env });
  assert.equal(r.status, 0, `git ${args.join(" ")}: ${r.stderr}`);
  return r.stdout;
}

function put(root: string, rel: string, body: string | Buffer, mode = 0o644): void {
  const file = path.join(root, rel);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, body);
  fs.chmodSync(file, mode);
}

const manifest = (name: string, version: string) => `${JSON.stringify({ name, version }, null, 2)}\n`;
const entryText = (name: string, version: string) =>
  `{\n  "name": "${name}",\n  "authors": ["Aryeh Kiovetsky"],\n  "keywords": ["a", "b"],\n  "version": "${version}",\n  "deprecated": false\n}\n`;
const BINARY = Buffer.concat([Buffer.from([0, 1, 2]), Buffer.from("interview@bifrost")]);
const EVINCED_README = "Evinced readme: /plugin install stark-factory@evinced-internal-ai-resources\n";
const SKILL = "Install stark-factory@bifrost; it pulls interview@bifrost and stark-factory-progress@bifrost.\nKeep other@bifrost and stark-factory@bifrost-extra.\n";

function fixture() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "evinced-export-"));
  const src = path.join(dir, "src");
  const mkt = path.join(dir, "mkt");

  put(src, ".gitignore", "node_modules/\n");
  put(src, "README.md", "root\n");
  put(src, "plugins/stark-factory/.claude-plugin/plugin.json", manifest("stark-factory", "0.13.2"));
  put(src, "plugins/stark-factory/skills/executor/SKILL.md", SKILL);
  put(src, "plugins/stark-factory/tools/factory_doctor.ts", 'const fix = "claude plugin install interview@bifrost";\n');
  put(src, "plugins/stark-factory/tools/factory_doctor.test.ts", "test only\n");
  put(src, "plugins/stark-factory/tools/run.sh", "#!/bin/sh\n", 0o755);
  put(src, "plugins/stark-factory/evals/case/prompt.md", "eval\n");
  put(src, "mods/stark-factory-progress/.claude-plugin/plugin.json", manifest("stark-factory-progress", "0.4.0"));
  put(src, "mods/stark-factory-progress/hooks/board.ts", "board\n");
  put(src, "mods/stark-factory-progress/hooks/board.test.ts", "test only\n");
  put(src, "mods/stark-factory-progress/hooks/github-fixture.ts", "fixture\n");
  put(src, "mods/stark-factory-progress/README.md", "/plugin install stark-factory-progress@bifrost\n");
  put(src, "mods/interview/.claude-plugin/plugin.json", manifest("interview", "0.3.0"));
  put(src, "mods/interview/hooks/register.tsx", "register\n");
  put(src, "mods/interview/hooks/interview.test.tsx", "test only\n");
  put(src, "mods/interview/README.md", "/plugin install interview@bifrost\n");
  put(src, "mods/interview/logo.bin", BINARY);
  for (const name of ["evinced_export.ts", "cli_args_lib.ts", "main_module_lib.ts"]) {
    put(src, `tools/${name}`, fs.readFileSync(path.join(here, name)));
  }
  git(dir, "init", "-q", "-b", "main", src);
  git(src, "add", "-A");
  git(src, "commit", "-q", "-m", "source");
  put(src, "plugins/stark-factory/tools/node_modules/dep.js", "ignored\n");

  put(mkt, "schemas/entry.schema.json", "{}\n");
  put(mkt, "entries/stark-factory/entry.json", entryText("stark-factory", "0.10.2"));
  put(mkt, "entries/stark-factory/README.md", EVINCED_README);
  put(mkt, "entries/stark-factory/skills/gone/SKILL.md", "stale\n");
  put(mkt, "entries/stark-factory-progress/entry.json", entryText("stark-factory-progress", "0.3.5"));
  put(mkt, "entries/stark-factory-progress/hooks/board.ts", "old board\n");
  put(mkt, "entries/interview/entry.json", entryText("interview", "0.3.0"));
  put(mkt, "entries/other/entry.json", entryText("other", "1.0.0"));
  git(dir, "init", "-q", "-b", "main", mkt);
  git(mkt, "add", "-A");
  git(mkt, "commit", "-q", "-m", "marketplace");
  git(mkt, "checkout", "-q", "-b", "export");

  const run = (...args: string[]) =>
    spawnSync(process.execPath, [path.join(src, "tools/evinced_export.ts"), ...args], { encoding: "utf8", env });
  return { dir, src, mkt, run, done: () => fs.rmSync(dir, { recursive: true, force: true }) };
}

/** Every file under `root` but `.git/`, with its bytes and mode. */
function snapshot(root: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const entry of fs.readdirSync(root, { recursive: true, withFileTypes: true })) {
    const full = path.join(entry.parentPath, entry.name);
    const rel = path.relative(root, full);
    if (!entry.isFile() || rel.split(path.sep)[0] === ".git") continue;
    out[rel] = `${(fs.statSync(full).mode & 0o777).toString(8)}:${fs.readFileSync(full).toString("hex")}`;
  }
  return out;
}

const filesUnder = (dir: string) =>
  fs.readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile())
    .map((e) => path.relative(dir, path.join(e.parentPath, e.name)).split(path.sep).join("/"))
    .sort();

test("help exits 0 and changes nothing", () => {
  const f = fixture();
  try {
    const before = snapshot(f.mkt);
    for (const args of [["--help"], ["-h"], ["help"], [f.mkt, "--help"]]) {
      const r = f.run(...args);
      assert.equal(r.status, 0, r.stderr);
      assert.match(r.stdout, /Usage: evinced_export <checkout>/);
    }
    assert.deepEqual(snapshot(f.mkt), before);
  } finally { f.done(); }
});

test("a missing, extra or unknown argument is refused with exit 2", () => {
  const f = fixture();
  try {
    const before = snapshot(f.mkt);
    for (const [args, message] of [
      [[], /checkout path is required/],
      [[f.mkt, f.mkt], /unexpected positional argument/],
      [["--force", f.mkt], /unknown argument: --force/],
    ] as [string[], RegExp][]) {
      const r = f.run(...args);
      assert.equal(r.status, 2, r.stderr);
      assert.match(r.stderr, message);
    }
    assert.deepEqual(snapshot(f.mkt), before);
  } finally { f.done(); }
});

test("a path with no schemas/entry.schema.json is refused with exit 2 and no change", () => {
  const f = fixture();
  try {
    fs.rmSync(path.join(f.mkt, "schemas"), { recursive: true });
    const before = snapshot(f.mkt);
    const r = f.run(f.mkt);
    assert.equal(r.status, 2, r.stderr);
    assert.match(r.stderr, /no schemas\/entry\.schema\.json/);
    assert.deepEqual(snapshot(f.mkt), before);
  } finally { f.done(); }
});

test("a checkout on main is refused with exit 2 and no change", () => {
  const f = fixture();
  try {
    git(f.mkt, "checkout", "-q", "main");
    const before = snapshot(f.mkt);
    const r = f.run(f.mkt);
    assert.equal(r.status, 2, r.stderr);
    assert.match(r.stderr, /is on main/);
    assert.deepEqual(snapshot(f.mkt), before);
  } finally { f.done(); }
});

test("a change that no commit holds in any source folder is refused with exit 2 and no change", () => {
  const f = fixture();
  try {
    const before = snapshot(f.mkt);
    for (const rel of [
      "plugins/stark-factory/skills/executor/SKILL.md",
      "mods/stark-factory-progress/hooks/board.ts",
      "mods/interview/hooks/register.tsx",
    ]) {
      fs.appendFileSync(path.join(f.src, rel), "edit\n");
      const r = f.run(f.mkt);
      assert.equal(r.status, 2, `${rel}: ${r.stderr}`);
      assert.match(r.stderr, /no commit holds/);
      assert.match(r.stderr, new RegExp(rel.replace(/\./g, "\\.")));
      git(f.src, "checkout", "-q", "--", rel);
    }
    put(f.src, "mods/interview/hooks/new.ts", "untracked\n");
    const r = f.run(f.mkt);
    assert.equal(r.status, 2, r.stderr);
    assert.match(r.stderr, /mods\/interview\/hooks\/new\.ts/);
    assert.deepEqual(snapshot(f.mkt), before);
  } finally { f.done(); }
});

test("an entry with no entry.json is refused with exit 2 and no change", () => {
  const f = fixture();
  try {
    fs.rmSync(path.join(f.mkt, "entries/interview/entry.json"));
    const before = snapshot(f.mkt);
    const r = f.run(f.mkt);
    assert.equal(r.status, 2, r.stderr);
    assert.match(r.stderr, /entries\/interview\/entry\.json is missing/);
    assert.deepEqual(snapshot(f.mkt), before);
  } finally { f.done(); }
});

test("an uncommitted change in an entry folder it would replace is refused with exit 2 and no change", () => {
  const f = fixture();
  try {
    for (const rel of ["entries/stark-factory-progress/hooks/board.ts", "entries/stark-factory-progress/notes.md"]) {
      put(f.mkt, rel, "hand edit\n");
      const before = snapshot(f.mkt);
      const r = f.run(f.mkt);
      assert.equal(r.status, 2, r.stderr);
      assert.match(r.stderr, /entries\/stark-factory-progress holds a change that no commit holds/);
      assert.deepEqual(snapshot(f.mkt), before);
      git(f.mkt, "checkout", "-q", "--", ".");
      git(f.mkt, "clean", "-qfd");
    }
  } finally { f.done(); }
});

test("a source version lower than its entry's is refused with exit 2 and no change", () => {
  const f = fixture();
  try {
    put(f.mkt, "entries/interview/entry.json", entryText("interview", "0.10.0"));
    git(f.mkt, "commit", "-qam", "newer entry");
    const before = snapshot(f.mkt);
    const r = f.run(f.mkt);
    assert.equal(r.status, 2, r.stderr);
    assert.match(r.stderr, /interview: the source version 0\.3\.0 is lower than the entry's 0\.10\.0/);
    assert.deepEqual(snapshot(f.mkt), before);
  } finally { f.done(); }
});

test("a non-UTF-8 file is copied byte for byte, and a kept file the checkout lacks comes from the source", () => {
  const f = fixture();
  try {
    const latin1 = Buffer.from([0x63, 0x61, 0x66, 0xe9, 0x20, ...Buffer.from("interview@bifrost\n")]);
    put(f.src, "mods/interview/latin1.txt", latin1);
    put(f.src, "plugins/stark-factory/README.md", "source readme: stark-factory@bifrost\n");
    git(f.src, "add", "-A");
    git(f.src, "commit", "-q", "-m", "more");
    fs.rmSync(path.join(f.mkt, "entries/stark-factory/README.md"));
    git(f.mkt, "commit", "-qam", "no readme");
    const r = f.run(f.mkt);
    assert.equal(r.status, 0, r.stderr);
    assert.ok(fs.readFileSync(path.join(f.mkt, "entries/interview/latin1.txt")).equals(latin1));
    assert.equal(fs.readFileSync(path.join(f.mkt, "entries/stark-factory/README.md"), "utf8"),
      "source readme: stark-factory@evinced-internal-ai-resources\n");
  } finally { f.done(); }
});

test("an export replaces each entry with its source, less the left-out files", () => {
  const f = fixture();
  try {
    fs.appendFileSync(path.join(f.src, "README.md"), "a change outside the three sources\n");
    const other = fs.readFileSync(path.join(f.mkt, "entries/other/entry.json"), "utf8");
    const r = f.run(f.mkt);
    assert.equal(r.status, 0, r.stderr);
    assert.deepEqual(r.stdout.trimEnd().split("\n"), [
      "stark-factory: 0.10.2 -> 0.13.2, 4 files copied",
      "stark-factory-progress: 0.3.5 -> 0.4.0, 3 files copied",
      "interview: 0.3.0 -> 0.3.0, 4 files copied",
    ]);

    const entries = path.join(f.mkt, "entries");
    assert.deepEqual(filesUnder(path.join(entries, "stark-factory")), [
      ".claude-plugin/plugin.json", "README.md", "entry.json", "skills/executor/SKILL.md", "tools/factory_doctor.ts", "tools/run.sh",
    ]);
    assert.deepEqual(filesUnder(path.join(entries, "stark-factory-progress")), [
      ".claude-plugin/plugin.json", "README.md", "entry.json", "hooks/board.ts",
    ]);
    assert.deepEqual(filesUnder(path.join(entries, "interview")), [
      ".claude-plugin/plugin.json", "README.md", "entry.json", "hooks/register.tsx", "logo.bin",
    ]);

    const read = (rel: string) => fs.readFileSync(path.join(entries, rel));
    assert.equal(read("stark-factory/README.md").toString(), EVINCED_README, "stark-factory keeps the checkout's README.md");
    assert.equal(read("stark-factory-progress/hooks/board.ts").toString(), "board\n");
    assert.equal(read("stark-factory/skills/executor/SKILL.md").toString(),
      "Install stark-factory@evinced-internal-ai-resources; it pulls interview@evinced-internal-ai-resources and stark-factory-progress@evinced-internal-ai-resources.\nKeep other@bifrost and stark-factory@bifrost-extra.\n");
    assert.match(read("stark-factory/tools/factory_doctor.ts").toString(), /install interview@evinced-internal-ai-resources"/);
    assert.equal(read("stark-factory-progress/README.md").toString(), "/plugin install stark-factory-progress@evinced-internal-ai-resources\n");
    assert.equal(read("interview/README.md").toString(), "/plugin install interview@evinced-internal-ai-resources\n");
    assert.ok(read("interview/logo.bin").equals(BINARY), "a binary file is copied byte for byte");
    assert.notEqual(fs.statSync(path.join(entries, "stark-factory/tools/run.sh")).mode & 0o111, 0, "an executable stays executable");

    for (const [name, version] of [["stark-factory", "0.13.2"], ["stark-factory-progress", "0.4.0"], ["interview", "0.3.0"]]) {
      assert.equal(read(`${name}/entry.json`).toString(), entryText(name, version), `${name}: only the version changes`);
    }
    assert.equal(fs.readFileSync(path.join(entries, "other/entry.json"), "utf8"), other);

    const changed = git(f.mkt, "status", "--porcelain", "--untracked-files=all").trimEnd().split("\n").map((l) => l.slice(3));
    assert.ok(changed.length > 0);
    for (const file of changed) assert.match(file, /^entries\/(stark-factory|stark-factory-progress|interview)\//);
  } finally { f.done(); }
});

test("a second run changes nothing and prints unchanged for each entry", () => {
  const f = fixture();
  try {
    assert.equal(f.run(f.mkt).status, 0);
    const before = snapshot(f.mkt);
    const r = f.run(f.mkt);
    assert.equal(r.status, 0, r.stderr);
    assert.deepEqual(r.stdout.trimEnd().split("\n"), [
      "stark-factory: 0.13.2 -> 0.13.2, 4 files copied, unchanged",
      "stark-factory-progress: 0.4.0 -> 0.4.0, 3 files copied, unchanged",
      "interview: 0.3.0 -> 0.3.0, 4 files copied, unchanged",
    ]);
    assert.deepEqual(snapshot(f.mkt), before);
  } finally { f.done(); }
});

test("leftOut drops tests, evals and the progress mod's GitHub fixture", () => {
  assert.equal(leftOut("plugins/stark-factory/tools/factory_doctor.test.ts"), true);
  assert.equal(leftOut("mods/interview/hooks/interview.test.tsx"), true);
  assert.equal(leftOut("plugins/stark-factory/evals/case/prompt.md"), true);
  assert.equal(leftOut("mods/stark-factory-progress/hooks/github-fixture.ts"), true);
  assert.equal(leftOut("mods/stark-factory-progress/hooks/github.ts"), false);
  assert.equal(leftOut("plugins/stark-factory/docs/evaluation.md"), false);
});

test("renameInstallNames renames only the three install names", () => {
  assert.equal(renameInstallNames("a stark-factory@bifrost b"), "a stark-factory@evinced-internal-ai-resources b");
  assert.equal(renameInstallNames('"interview@bifrost"'), '"interview@evinced-internal-ai-resources"');
  assert.equal(renameInstallNames("stark-factory-progress@bifrost."), "stark-factory-progress@evinced-internal-ai-resources.");
  for (const kept of ["stark-ops@bifrost", "my-interview@bifrost", "stark-factory@bifrost-x", "stark-factory@bifrostx"]) {
    assert.equal(renameInstallNames(kept), kept);
  }
});

test("compareVersions orders x.y.z by number and gives null for anything else", () => {
  assert.ok((compareVersions("0.10.0", "0.9.9") ?? 0) > 0);
  assert.ok((compareVersions("0.3.0", "0.10.0") ?? 0) < 0);
  assert.equal(compareVersions("1.2.3", "1.2.3"), 0);
  assert.equal(compareVersions("1.2.3-rc.1", "1.2.3"), null);
});

test("setEntryVersion keeps the layout, and writes the object again when the version field is ambiguous", () => {
  assert.equal(setEntryVersion(entryText("x", "0.1.0"), "0.2.0"), entryText("x", "0.2.0"));
  const nested = '{"meta": {"version": "9.9.9"}, "name": "x", "version": "0.1.0"}';
  const out = setEntryVersion(nested, "0.2.0");
  assert.deepEqual(JSON.parse(out), { meta: { version: "9.9.9" }, name: "x", version: "0.2.0" });
  assert.throws(() => setEntryVersion('{"name": "x"}', "0.2.0"), /no string version/);
});
