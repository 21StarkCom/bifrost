// product_layout_lib.ts: where a repo keeps its product context and docs, and
// the readers of the files that others refer to (personas and metrics).
//
// Ported from acumen.py of VGrss/Acumen (Apache-2.0); see ../NOTICE.md.

import fs from "node:fs";
import path from "node:path";
import { compare, section, slug, tables, untick } from "./product_markdown_lib.ts";

/** The one folder for the product context and the product docs of a repo. */
export const PRODUCT_DIR = ".product";
export const product = (...parts: string[]): string => [PRODUCT_DIR, ...parts].join("/");

/** Each context file and the skill that maintains it. */
export const CONTEXT_FILES: readonly [rel: string, skill: string][] = [
  [product("product.md"), "teach"], [product("personas.md"), "persona"], [product("features"), "features"],
  [product("competitors.md"), "scout"], [product("value.md"), "value"], [product("value-chain.md"), "teach"],
  [product("sources.md"), "teach"], ["DESIGN.md", "brand"],
];
export const skillName = (skill: string): string => `/stark-product:${skill}`;

export const ID_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/;

export function localDate(date: Date): string {
  const mm = String(date.getMonth() + 1).padStart(2, "0"), dd = String(date.getDate()).padStart(2, "0");
  return `${String(date.getFullYear()).padStart(4, "0")}-${mm}-${dd}`;
}

export function readText(root: string, rel: string): string | null {
  try {
    return fs.readFileSync(path.resolve(root, rel), "utf8").replace(/\r\n?/g, "\n");
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT" || (err as NodeJS.ErrnoException).code === "EISDIR") return null;
    throw err;
  }
}
/** null for a path that cannot be read, such as prose that is too long for a file name. */
function statOf(file: string): fs.Stats | null {
  try {
    return fs.statSync(file);
  } catch {
    return null;
  }
}
export const isDir = (file: string): boolean => statOf(file)?.isDirectory() ?? false;
export const isFile = (file: string): boolean => statOf(file)?.isFile() ?? false;
/** The Markdown files of a folder but its README, in order; none when there is no folder. */
export const docsIn = (dir: string): string[] =>
  isDir(dir) ? fs.readdirSync(dir).filter((n) => n.endsWith(".md") && n !== "README.md").sort(compare) : [];

const personaHead = (name: string): string => name.split(/\s+[—–(:-]\s*/)[0]!;

/** The slug of each persona, and of the part before its dash; null with no personas.md. */
export function personaSlugs(root: string): Set<string> | null {
  const text = readText(root, product("personas.md"));
  if (text === null) return null;
  const out = new Set<string>();
  for (const line of text.split("\n")) {
    if (!line.startsWith("## ")) continue;
    const name = line.slice(3).trim();
    if (slug(name) === "prioritization") continue;
    out.add(slug(name)).add(slug(personaHead(name)));
  }
  return out;
}
export const personaMatch = (name: string, slugs: ReadonlySet<string>): boolean =>
  slugs.has(slug(name)) || slugs.has(slug(personaHead(name.trim())));

export interface Metric { id: string; name: string; source: string; event: string; line: number }

/** The metrics of value.md by ID; null when the file has no `## Metrics` registry. */
export function metricRegistry(root: string): { registry: Map<string, Metric> | null; errors: string[] } {
  const text = readText(root, product("value.md"));
  const sec = text === null ? undefined : section(text, "Metrics");
  if (!sec) return { registry: null, errors: [] };
  const registry = new Map<string, Metric>();
  const errors: string[] = [];
  const table = tables(sec.body).find((t) => t.header.slice(0, 4).join("|").toLowerCase() === "id|metric|source|event");
  if (!table) return { registry, errors: [`line ${sec.line}: '## Metrics' needs a table: ID | Metric | Source | Event`] };
  for (const { cells, line } of table.rows) {
    const [first = "", name = "", source = "", event = ""] = cells;
    const id = untick(first);
    if (!ID_RE.test(id)) errors.push(`line ${line}: metric ID '${id}' must be kebab-case in backticks`);
    else if (registry.has(id)) errors.push(`line ${line}: duplicate metric ID '${id}'`);
    else registry.set(id, { id, name, source, event, line });
  }
  return { registry, errors };
}
