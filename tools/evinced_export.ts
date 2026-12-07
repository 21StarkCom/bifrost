#!/usr/bin/env node
/**
 * evinced_export.ts — copy stark-factory and its two mods into a checkout of
 * the Evinced internal marketplace (`GetEvinced/evinced-internal-ai-resources-marketplace`).
 *
 * That marketplace holds copies, not links: its generator writes
 * `source: ./entries/<name>` for each entry, and a bare dependency name resolves
 * only in its own marketplace, so the three entries move together.
 *
 *   evinced_export <checkout>
 *
 * For each of `stark-factory`, `stark-factory-progress` and `interview`, it
 * replaces `entries/<name>/` with the files git tracks in the source folder,
 * less the test-only files, keeps the checkout's `entry.json` (and
 * stark-factory's README.md), sets the entry's `version` to the source's
 * `plugin.json` version, and renames the `@bifrost` install names. It plans the
 * whole export in memory and refuses (exit 2, no change) before any write.
 */

import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { precheckCli, type CliShape } from "./cli_args_lib.ts";
import { isMainModule } from "./main_module_lib.ts";

const USAGE = `Copy stark-factory and its two mods into a checkout of the Evinced internal marketplace.

Usage: evinced_export <checkout>

  <checkout>  A checkout of GetEvinced/evinced-internal-ai-resources-marketplace,
              on a branch other than main.

For stark-factory, stark-factory-progress and interview, it replaces
entries/<name>/ with the files git tracks in the source folder, less tests,
evals/ and the test fixture; keeps each entry.json (and stark-factory's
README.md); sets each entry's version to its source plugin.json's version; and
renames <name>@bifrost to <name>@evinced-internal-ai-resources.

Refuses with exit 2 and changes nothing when the checkout has no
schemas/entry.schema.json, is on main, or holds an uncommitted change in an
entry folder it would replace; when a source folder holds a change that no
commit holds; or when a source version is lower than its entry's. Prints one
line for each entry.

Run it after each merged version bump of stark-factory, stark-factory-progress
or interview. When git status lists a change, commit it and open the
marketplace PR ready for review, not as a draft, titled
"feat(EI-1218): update stark-factory and its two mods": the marketplace bot
skips a draft, and approves and squash-merges a ready PR once its checks pass.
`;

const SHAPE: CliShape = { positionals: 1 };

export const MARKETPLACE = "evinced-internal-ai-resources";

export interface EntrySpec {
  /** The entry's slug in the marketplace and the plugin's name. */
  name: string;
  /** The source folder, relative to the bifrost root. */
  source: string;
  /** Files of the checkout's entry folder that the export keeps; one the checkout lacks comes from the source. */
  keep: string[];
}

export const ENTRIES: readonly EntrySpec[] = [
  { name: "stark-factory", source: "plugins/stark-factory", keep: ["entry.json", "README.md"] },
  { name: "stark-factory-progress", source: "mods/stark-factory-progress", keep: ["entry.json"] },
  { name: "interview", source: "mods/interview", keep: ["entry.json"] },
];

/** Test-only files that no test-file glob catches, relative to the bifrost root. */
const LEFT_OUT_FILES = new Set(["mods/stark-factory-progress/hooks/github-fixture.ts"]);

/** True for a source file the export leaves out: tests, evals and test fixtures. */
export function leftOut(repoPath: string): boolean {
  if (LEFT_OUT_FILES.has(repoPath)) return true;
  if (/\.test\.tsx?$/.test(repoPath)) return true;
  return repoPath.split("/").includes("evals");
}

const INSTALL_NAME = new RegExp(`(?<![\\w-])(${ENTRIES.map((e) => e.name).join("|")})@bifrost(?![\\w-])`, "g");

/** Renames each `<entry>@bifrost` install name to `<entry>@evinced-internal-ai-resources`. */
export function renameInstallNames(text: string): string {
  return text.replace(INSTALL_NAME, `$1@${MARKETPLACE}`);
}

/** Sets `version` in an entry.json text. Keeps the text's own layout when one
 * `"version"` field holds the old value; else writes the whole object again. */
export function setEntryVersion(text: string, version: string): string {
  const data = JSON.parse(text) as Record<string, unknown>;
  if (typeof data.version !== "string") throw new Error("entry.json has no string version");
  const fields = (raw: string) => {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    return JSON.stringify({ ...parsed, version: null });
  };
  const field = /("version"\s*:\s*")([^"\\]*)(")/g;
  const hits = [...text.matchAll(field)];
  if (hits.length === 1 && hits[0]?.[2] === data.version) {
    const edited = text.replace(field, (_m, a: string, _v: string, c: string) => `${a}${version}${c}`);
    const back = JSON.parse(edited) as Record<string, unknown>;
    if (back.version === version && fields(edited) === fields(text)) return edited;
  }
  return `${JSON.stringify({ ...data, version }, null, 2)}\n`;
}

class Refusal extends Error {}

// A set GIT_DIR or GIT_WORK_TREE (a git hook's env) beats `-C`: both repos'
// checks would then read the same repo.
const { GIT_DIR: _gitDir, GIT_WORK_TREE: _gitWorkTree, GIT_INDEX_FILE: _gitIndex, ...gitEnv } = process.env;

function git(cwd: string, args: string[]): string {
  const r = spawnSync("git", ["-C", cwd, ...args], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024, env: gitEnv });
  if (r.error) throw new Error(`git ${args[0]}: ${r.error.message}`);
  if (r.status !== 0) throw new Refusal(`git ${args.join(" ")} failed in ${cwd}: ${r.stderr.trim()}`);
  return r.stdout;
}

/** A file's bytes, and whether it is executable. */
export interface FileBody {
  bytes: Buffer;
  exec: boolean;
}

const readBody = (file: string): FileBody => ({ bytes: fs.readFileSync(file), exec: (fs.statSync(file).mode & 0o111) !== 0 });

function readTree(dir: string): Map<string, FileBody> {
  const files = new Map<string, FileBody>();
  if (!fs.existsSync(dir)) return files;
  for (const entry of fs.readdirSync(dir, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue;
    const full = path.join(entry.parentPath, entry.name);
    files.set(path.relative(dir, full).split(path.sep).join("/"), readBody(full));
  }
  return files;
}

function sameTree(a: Map<string, FileBody>, b: Map<string, FileBody>): boolean {
  if (a.size !== b.size) return false;
  for (const [file, body] of a) {
    const other = b.get(file);
    if (!other || other.exec !== body.exec || !other.bytes.equals(body.bytes)) return false;
  }
  return true;
}

/** Compares two `x.y.z` versions: <0, 0 or >0; null when either is not `x.y.z`. */
export function compareVersions(a: string, b: string): number | null {
  const pa = /^(\d+)\.(\d+)\.(\d+)$/.exec(a);
  const pb = /^(\d+)\.(\d+)\.(\d+)$/.exec(b);
  if (!pa || !pb) return null;
  for (let i = 1; i <= 3; i++) {
    const d = Number(pa[i]) - Number(pb[i]);
    if (d !== 0) return d;
  }
  return 0;
}

/** A file's export body: install names renamed in UTF-8 text, other bytes as they are. */
function exportBody(bytes: Buffer): Buffer {
  if (bytes.includes(0)) return bytes;
  const text = bytes.toString("utf8");
  if (!Buffer.from(text, "utf8").equals(bytes)) return bytes;
  return Buffer.from(renameInstallNames(text), "utf8");
}

export interface EntryPlan {
  name: string;
  dir: string;
  oldVersion: string;
  newVersion: string;
  copied: number;
  files: Map<string, FileBody>;
  unchanged: boolean;
}

/** Checks both repos and plans each entry in memory. Writes nothing. */
export function planExport(sourceRoot: string, checkout: string): EntryPlan[] {
  if (!fs.existsSync(path.join(checkout, "schemas", "entry.schema.json"))) {
    throw new Refusal(`${checkout} has no schemas/entry.schema.json: it is not a checkout of the marketplace`);
  }
  const branch = git(checkout, ["rev-parse", "--abbrev-ref", "HEAD"]).trim();
  if (branch === "main") throw new Refusal(`${checkout} is on main: make a branch first`);
  const sources = ENTRIES.map((e) => e.source);
  const dirty = git(sourceRoot, ["status", "--porcelain", "--untracked-files=all", "--", ...sources]).trimEnd();
  if (dirty) throw new Refusal(`a source folder holds a change that no commit holds:\n${dirty}`);

  const plans = ENTRIES.map((spec) => {
    const dir = path.join(checkout, "entries", spec.name);
    const current = readTree(dir);
    const entryJson = current.get("entry.json");
    if (!entryJson) throw new Refusal(`${path.join(dir, "entry.json")} is missing`);
    const manifest = JSON.parse(fs.readFileSync(path.join(sourceRoot, spec.source, ".claude-plugin", "plugin.json"), "utf8")) as { version?: unknown };
    if (typeof manifest.version !== "string") throw new Error(`${spec.source}/.claude-plugin/plugin.json has no string version`);
    const entryText = entryJson.bytes.toString("utf8");
    const oldVersion = String((JSON.parse(entryText) as { version?: unknown }).version ?? "");
    const order = compareVersions(manifest.version, oldVersion);
    if (order !== null && order < 0) {
      throw new Refusal(`${spec.name}: the source version ${manifest.version} is lower than the entry's ${oldVersion}: update the bifrost checkout first`);
    }

    const files = new Map<string, FileBody>();
    const tracked = git(sourceRoot, ["ls-files", "-z", "--", spec.source]).split("\0").filter(Boolean);
    let copied = 0;
    for (const repoPath of tracked) {
      if (leftOut(repoPath)) continue;
      const rel = path.posix.relative(spec.source, repoPath);
      // A kept file the checkout lacks falls back to the source's copy.
      if (spec.keep.includes(rel) && current.has(rel)) continue;
      const { bytes, exec } = readBody(path.join(sourceRoot, repoPath));
      files.set(rel, { bytes: exportBody(bytes), exec });
      copied++;
    }
    for (const rel of spec.keep) {
      const body = current.get(rel);
      if (body) files.set(rel, body);
    }
    files.set("entry.json", { bytes: Buffer.from(setEntryVersion(entryText, manifest.version), "utf8"), exec: entryJson.exec });
    return { name: spec.name, dir, oldVersion, newVersion: manifest.version, copied, files, unchanged: sameTree(files, current) };
  });

  // The apply removes each changed entry folder: refuse when it holds work no commit holds.
  for (const plan of plans) {
    if (plan.unchanged) continue;
    const pending = git(checkout, ["status", "--porcelain", "--untracked-files=all", "--", `entries/${plan.name}`]).trimEnd();
    if (pending) throw new Refusal(`entries/${plan.name} holds a change that no commit holds: commit or discard it first:\n${pending}`);
  }
  return plans;
}

/** Replaces each changed entry folder with its planned files. */
export function applyPlan(plans: EntryPlan[]): void {
  for (const plan of plans) {
    if (plan.unchanged) continue;
    fs.rmSync(plan.dir, { recursive: true, force: true });
    for (const [rel, body] of plan.files) {
      const target = path.join(plan.dir, rel);
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, body.bytes, { mode: body.exec ? 0o755 : 0o644 });
    }
  }
}

export function renderLine(plan: EntryPlan): string {
  const line = `${plan.name}: ${plan.oldVersion} -> ${plan.newVersion}, ${plan.copied} files copied`;
  return plan.unchanged ? `${line}, unchanged` : line;
}

function main(argv: string[]): number {
  const parsed = precheckCli(argv, SHAPE, USAGE);
  const target = parsed.positionals[0];
  if (!target) {
    process.stderr.write(`usage: the checkout path is required\n${USAGE}`);
    return 2;
  }
  const checkout = path.resolve(target);
  const sourceRoot = path.resolve(import.meta.dirname, "..");
  let plans: EntryPlan[];
  try {
    plans = planExport(sourceRoot, checkout);
  } catch (err) {
    process.stderr.write(`evinced_export: ${(err as Error).message}\n`);
    return err instanceof Refusal ? 2 : 1;
  }
  applyPlan(plans);
  for (const plan of plans) process.stdout.write(`${renderLine(plan)}\n`);
  return 0;
}

if (isMainModule(import.meta.url)) process.exit(main(process.argv.slice(2)));
