// Ported from acumen.py of VGrss/Acumen (Apache-2.0); see ../NOTICE.md.

import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { agentsStatus } from "./product_agents_lib.ts";
import { check, featureSummary, health } from "./product_check_lib.ts";
import { CONTEXT_FILES, isDir, localDate, product, readText, skillName } from "./product_layout_lib.ts";
import { compare, pad } from "./product_markdown_lib.ts";

const DAY = 86_400_000;
interface Entry {
  file: string;
  skill: string;
  exists: boolean;
  state: string;
  age_days?: number;
  updated?: string;
  header?: string;
  header_drift?: boolean;
}

function lastChanged(root: string, rel: string) {
  const full = path.join(root, rel);
  if (!fs.existsSync(full)) return null;
  const files = isDir(full) ? fs.readdirSync(full, { recursive: true, withFileTypes: true })
    .filter((e) => !e.isDirectory() && e.name.endsWith(".md")).map((e) => path.join(e.parentPath, e.name)) : [full];
  if (!files.length) return null;
  const git = (...args: string[]) => spawnSync("git", [...args, "--", rel], { cwd: root, encoding: "utf8" }).stdout?.trim();
  if (!git("status", "--porcelain")) {
    const ts = git("log", "-1", "--format=%ct");
    if (ts) return Number(ts) * 1000;
  }
  return files.reduce((latest, file) => Math.max(latest, fs.statSync(file).mtimeMs), -Infinity);
}

function entry(root: string, file: string, skill: string, now: number): Entry {
  const ts = lastChanged(root, file);
  const base = { file, skill: skillName(skill), exists: ts !== null };
  if (ts === null) return { ...base, state: "missing" };
  const age_days = Math.floor((now - ts) / DAY), updated = localDate(new Date(ts));
  const item: Entry = { ...base, age_days, updated, state: age_days < 30 ? "fresh" : age_days <= 90 ? "aging" : "stale" };
  const head = isDir(path.join(root, file)) ? path.join(file, "README.md") : file;
  const header = /_Last updated:\s*(\d{4}-\d{2}-\d{2})/.exec(readText(root, head) ?? "")?.[1];
  if (header) {
    item.header = header;
    // Negated, so that a date that cannot be read (NaN) is drift too.
    if (!(Math.abs(Date.parse(updated) - Date.parse(header)) <= 7 * DAY)) item.header_drift = true;
  }
  return item;
}

function inventory(root: string, name: string) {
  const dir = path.join(root, product(name));
  const files = isDir(dir) ? fs.readdirSync(dir).filter((n) => n.endsWith(".md")).sort(compare) : [];
  let latest: string | null = null, time = -Infinity;
  for (const file of files) {
    const changed = fs.statSync(path.join(dir, file)).mtimeMs;
    if (changed > time) {
      time = changed;
      latest = file;
    }
  }
  return { count: files.length, latest };
}

export function context(root: string) {
  const now = Date.now();
  const files = CONTEXT_FILES.map(([rel, skill]) => entry(root, rel, skill, now));
  const docs = {
    roadmap: entry(root, product("roadmap.md"), "roadmap", now),
    increments: inventory(root, "increments"), reports: inventory(root, "reports"),
  };
  const rep = check(root, false);
  const count = (name: string) => rep.files.find((r) => r.file === name)?.count ?? null;
  return {
    root, files, docs,
    counts: { personas: count("personas.md"), metrics: count("value.md"), features: featureSummary(rep) },
    health: health(rep),
    missing: files.filter((e) => !e.exists).map(({ file, skill }) => ({ file, skill })),
    agents: agentsStatus(root),
  };
}

function row(name: string) {
  return `  ${name} ${".".repeat(Math.max(2, 22 - name.length))} `;
}

export function contextText(ctx: ReturnType<typeof context>) {
  const { counts, docs, health: h } = ctx;
  const extra = new Map([
    [product("personas.md"), counts.personas ? `${counts.personas} personas` : null],
    [product("value.md"), counts.metrics ? `${counts.metrics} metrics` : null],
    [product("features"), counts.features],
  ]);
  const lines: string[] = [];
  for (const e of [...ctx.files, docs.roadmap]) {
    const name = e.file.replace(product(""), "") + (e.file.endsWith("features") ? "/" : "");
    let line = row(name) + pad(e.state, 8);
    if (e.exists) {
      const d = e.age_days;
      line += " " + pad(d === 0 ? "today" : d === 1 ? "yesterday" : `${d} days ago`, 12);
      if (extra.get(e.file)) line += ` ${extra.get(e.file)}`;
      if (e.header_drift) line += `  [header says ${e.header}]`;
    }
    lines.push(line);
  }
  for (const name of ["increments", "reports"] as const) {
    const { count, latest } = docs[name];
    lines.push(row(name + "/") + `${count} entries` + (latest ? `, latest ${latest}` : ""));
  }
  lines.push("", h.ok ? "health: OK" : `health: FAIL · ${h.errors} findings (run \`product_docs.ts check\`)`);
  for (const w of h.warnings) lines.push(`warning: ${w}`);
  if (!Object.values(ctx.agents).includes("ok")) {
    lines.push("agents: no current Product block in CLAUDE.md/AGENTS.md (run `product_docs.ts agents --write`)");
  }
  if (ctx.missing.length) lines.push("missing: " + ctx.missing.map((m) => `${m.file} (${m.skill})`).join(", "));
  return lines.join("\n");
}
