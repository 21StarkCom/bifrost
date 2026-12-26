// Ported from acumen.py of VGrss/Acumen (Apache-2.0); see ../NOTICE.md.

import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { agentEdits } from "./product_agents_lib.ts";
import { isDir, PRODUCT_DIR } from "./product_layout_lib.ts";
import { destination, OLD_DIR, OLD_FILE, rewriteIgnore, rewriteMarkdown } from "./product_links_lib.ts";
import { compare, splitLines } from "./product_markdown_lib.ts";

interface Move { from: string; to: string; tracked: boolean }
interface Migration { moves: Move[]; edits: string[]; left: string[]; written: boolean; error?: string }

const stat = (file: string) => fs.lstatSync(file, { throwIfNoEntry: false });

export function oldLayout(root: string) {
  return !!stat(path.join(root, OLD_FILE)) || isDir(path.join(root, OLD_DIR));
}

function git(root: string, ...args: string[]) {
  const p = spawnSync("git", args, { cwd: root, encoding: "utf8", maxBuffer: 1 << 28, env: { ...process.env, LC_ALL: "C" } });
  if (p.status === 0) return p.stdout;
  const missing = (p.error as NodeJS.ErrnoException | undefined)?.code === "ENOENT";
  if (args[0] === "ls-files" && (missing || p.stderr?.includes("not a git repository"))) return "";
  throw p.error ?? new Error(p.stderr.trim());
}

function collect(root: string, tracked: Set<string>) {
  const moves: Move[] = [], dirs: string[] = [];
  function visit(from: string) {
    const file = path.join(root, from), info = stat(file);
    if (!info) return;
    if (info.isDirectory()) {
      for (const name of fs.readdirSync(file).sort(compare)) visit(path.join(from, name));
      dirs.push(from);
    } else moves.push({ from, to: destination(from), tracked: tracked.has(from) });
  }
  visit(OLD_FILE);
  visit(OLD_DIR);
  return { moves, dirs };
}

/** The new target of each moved symlink whose relative target changes with the move. */
function retarget(root: string, moves: Move[]) {
  const links = new Map<string, string>();
  for (const { from, to } of moves) {
    if (!stat(path.join(root, from))?.isSymbolicLink()) continue;
    const old = fs.readlinkSync(path.join(root, from));
    if (path.isAbsolute(old)) continue;
    const target = destination(path.join(path.dirname(from), old));
    const next = path.relative(path.dirname(to), target) || ".";
    if (next !== path.normalize(old)) links.set(to, next);
  }
  return links;
}

/** Validate the entire destination tree before the first directory creation or git mv. */
function conflict(root: string, moves: Move[], dirs: string[], tracked: Set<string>) {
  const files = new Set<string>();
  const parents = new Set([PRODUCT_DIR, ...dirs.map(destination)]);
  for (const { to } of moves) {
    if (files.has(to) || parents.has(to) || tracked.has(to)) return to;
    files.add(to);
  }
  for (const dir of parents) {
    const info = stat(path.join(root, dir));
    if (tracked.has(dir) || (info && !info.isDirectory())) return dir;
  }
  for (const file of files) if (stat(path.join(root, file))) return file;
  return null;
}

function remaining(root: string, tracked: Set<string>, moves: Move[], edits: Map<string, string>) {
  const moved = new Set(moves.map((m) => m.from)), left: string[] = [];
  for (const file of tracked) {
    if (!file || moved.has(file)) continue;
    const full = path.join(root, file), info = stat(full);
    if (info?.isSymbolicLink() && fs.readlinkSync(full).includes(OLD_DIR)) left.push(`${file} (symlink)`);
    if (!info?.isFile()) continue;
    const text = edits.get(file) ?? fs.readFileSync(full, "utf8");
    if (!text.includes(OLD_DIR)) continue;
    splitLines(text).forEach((line, i) => {
      if (line.includes(OLD_DIR)) left.push(`${file}:${i + 1}`);
    });
  }
  return left;
}

export function migrate(root: string, write: boolean): { code: number; report: Migration } {
  const report: Migration = { moves: [], edits: [], left: [], written: false };
  if (!oldLayout(root)) return { code: 2, report: { ...report, error: "no old Acumen layout here" } };
  const tracked = new Set(git(root, "ls-files", "-z").split("\0").filter(Boolean));
  const { moves, dirs } = collect(root, tracked);
  report.moves = moves;
  const collision = conflict(root, moves, dirs, tracked);
  if (collision) return { code: 1, report: { ...report, error: `target already exists: ${collision}` } };

  const edits = new Map<string, string>();
  for (const { from, to } of moves) {
    const file = path.join(root, from);
    if (!/\.(?:md|markdown|mdown|mdx)$/i.test(from) || !stat(file)?.isFile()) continue;
    const text = fs.readFileSync(file, "utf8");
    const next = rewriteMarkdown(root, from, to, text);
    if (next !== text) edits.set(to, next);
  }
  for (const [name, text] of agentEdits(root, true)) edits.set(name, text);
  const ignore = path.join(root, ".gitignore");
  if (stat(ignore)?.isFile()) {
    const text = fs.readFileSync(ignore, "utf8"), next = rewriteIgnore(text);
    if (next !== text) edits.set(".gitignore", next);
  }
  const links = retarget(root, moves);
  report.edits = [...edits.keys(), ...links.keys()];
  report.left = remaining(root, tracked, moves, edits);

  if (write) {
    fs.mkdirSync(path.join(root, PRODUCT_DIR), { recursive: true });
    for (const dir of dirs) fs.mkdirSync(path.join(root, destination(dir)), { recursive: true });
    for (const { from, to, tracked } of moves) {
      if (tracked) git(root, "mv", "--", from, to);
      else fs.renameSync(path.join(root, from), path.join(root, to));
      // Finish each file before the next move: a run after a failed `git mv` sees only the files that are left.
      const text = edits.get(to), link = links.get(to);
      if (text !== undefined) fs.writeFileSync(path.join(root, to), text);
      edits.delete(to);
      if (link !== undefined) {
        fs.unlinkSync(path.join(root, to));
        fs.symlinkSync(link, path.join(root, to));
      }
    }
    for (const [file, text] of edits) fs.writeFileSync(path.join(root, file), text);
    for (const dir of dirs) fs.rmdirSync(path.join(root, dir));
    report.written = true;
  }
  return { code: 0, report };
}

export function migrationText(report: Migration) {
  if (report.error) return report.error;
  const lines = report.moves.map(({ from, to, tracked }) => `${tracked ? "git mv" : "rename"} ${from} → ${to}`);
  for (const file of report.edits) lines.push(`edit ${file}`);
  for (const line of report.left) lines.push(`left: ${line}`);
  lines.push(report.written ? "migration written" : "plan only; run product_docs.ts migrate --write");
  return lines.join("\n");
}
