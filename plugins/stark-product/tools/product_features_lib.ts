// Ported from acumen.py of VGrss/Acumen (Apache-2.0); see ../NOTICE.md.

import fs from "node:fs";
import path from "node:path";
import { commandFound, type Corpus, routeFound } from "./product_corpus_lib.ts";
import { ID_RE, isFile } from "./product_layout_lib.ts";
import { literal, slug, splitLines, untick } from "./product_markdown_lib.ts";

const SERVES = "Serves", REACH = "How users reach it", PROOF = "What proves it works";
const KEYS = new Map([
  [SERVES, ["persona"]],
  [REACH, ["api", "command", "file", "nav", "other", "route"]],
  [PROOF, ["event", "metric", "test", "verify"]],
]);
const LIFECYCLES = ["beta", "deprecated", "flagged", "planned", "shipping"];
const BULLET = /^\s*[-*]\s+([A-Za-z]+):\s*(.*)$/;
export const STATUSES = ["proven", "tested", "instrumented", "unproven", "planned"] as const;

type Bullet = { key: string; value: string };
type Check = Bullet & { section: string; found: boolean | null };

export interface Feature {
  id: string;
  title: string | null;
  lifecycle: string | null;
  owner: string | null;
  status: typeof STATUSES[number];
  flags: string[];
  errors: string[];
  checks: Check[];
}

/** Features and machines share the same opening and ordered H2 layout. */
export function parseLayout(
  file: string, text: string, kind: "feature" | "state machine",
  visit: (section: string, line: string, errors: string[]) => void,
) {
  const id = path.parse(file).name;
  const errors: string[] = [], headings: string[] = [];
  const feature = kind === "feature";
  const expected = feature ? [...KEYS.keys(), "Gotchas"] : ["States", "Transitions", "Rules", "Chart"];
  if (!ID_RE.test(id)) errors.push(`file name '${id}' is not a kebab-case ${kind} ID`);

  let title: string | null = null, owner: string | null = null, lifecycle: string | null = null, source: string | null = null;
  let current: string | null = null, description = false;
  for (const raw of splitLines(text)) {
    const line = raw.trimEnd();
    if (!line || line.trimStart().startsWith("<!--")) continue;
    if (line.startsWith("# ")) {
      if (title !== null) errors.push("more than one H1");
      title = line.slice(2).trim();
    } else if (line.startsWith("## ")) {
      current = line.slice(3).trim();
      headings.push(current);
    } else if (!line.startsWith("#")) {
      if (current !== null) {
        visit(current, line, errors);
        continue;
      }
      const match = BULLET.exec(line);
      const key = feature ? match?.[1].toLowerCase() : match?.[1];
      if (match && key === "owner") owner = feature ? literal(match[2]) : untick(match[2]);
      else if (match && feature && key === "lifecycle") lifecycle = literal(match[2]);
      else if (match && !feature && key === "source") source = untick(match[2]);
      else if (title !== null) description = true;
    }
  }
  if (title === null) errors.push("missing H1 title");
  if (!description) errors.push("missing one-paragraph description under the H1");
  const missingOwner = "missing 'owner:' (use 'unowned' when nobody owns it)";
  if (!feature && !owner) errors.push(missingOwner);
  if (headings.length !== expected.length || headings.some((h, i) => h !== expected[i])) {
    errors.push(`H2 sections must be exactly ${expected.join(", ")} in order; found ${headings.join(", ") || "none"}`);
  }
  if (feature && !LIFECYCLES.includes(lifecycle ?? "")) {
    errors.push(`'lifecycle:' must be one of ${LIFECYCLES.join(", ")}; found ${lifecycle ? `'${lifecycle}'` : "none"}`);
  }
  if (feature && !owner) errors.push(missingOwner);
  return { id, title, owner, lifecycle, source, errors };
}

function entryPoint(root: string, corpus: Corpus, { key, value }: Bullet) {
  switch (key) {
    case "file": return fs.existsSync(path.resolve(root, value));
    case "route":
    case "api": return routeFound(corpus, value);
    case "nav": return corpus.hasText(value);
    case "command": return commandFound(corpus, value);
    default: return null;
  }
}

export function checkFeature(
  file: string, text: string, corpus: Corpus, personas: Set<string> | null, metrics: ReadonlyMap<string, unknown> | null,
): Feature {
  const serves: Bullet[] = [], reach: Bullet[] = [], proof: Bullet[] = [];
  const groups = new Map([[SERVES, serves], [REACH, reach], [PROOF, proof]]);
  const { id, title, lifecycle, owner, errors } = parseLayout(file, text, "feature", (section, line, errors) => {
    const allowed = KEYS.get(section);
    if (!allowed) return;
    const match = BULLET.exec(line);
    if (!match) {
      if (/^\s*[-*]\s+/.test(line)) errors.push(`'${section}': bullet must be 'key: value' -> ${line.trim()}`);
      return;
    }
    const key = match[1].toLowerCase();
    if (!allowed.includes(key)) errors.push(`'${section}': unknown key '${key}' (allowed: ${allowed.join(", ")})`);
    else groups.get(section)!.push({ key, value: literal(match[2]) });
  });
  if (!serves.length) errors.push("'Serves' needs at least one 'persona:' bullet");
  if (!reach.length) errors.push("'How users reach it' needs at least one entry point");
  const keys = new Set(proof.map((b) => b.key));
  if (!keys.has("test") && !keys.has("verify")) {
    errors.push("'What proves it works' must declare 'test:' or 'verify:' (use 'none' if absent)");
  }
  for (const key of ["event", "metric"]) {
    if (!keys.has(key)) errors.push(`'What proves it works' must declare '${key}:' (use 'none' if absent)`);
  }

  const planned = lifecycle === "planned";
  const checks: Check[] = [];
  for (const b of serves) checks.push({ section: SERVES, ...b, found: personas?.has(slug(b.value)) ?? null });
  for (const b of reach) checks.push({ section: REACH, ...b, found: planned ? null : entryPoint(corpus.root, corpus, b) });
  for (const { key, value } of proof) {
    let found: boolean | null = null;
    const none = value.toLowerCase() === "none";
    if (!none && key === "metric") found = metrics?.has(value) ?? null;
    else if (!none && !planned) found = key === "event" ? corpus.hasQuoted(value) : isFile(path.resolve(corpus.root, value));
    checks.push({ section: PROOF, key, value: none ? "none" : value, found });
  }

  const has = (key: string) => checks.some((c) => c.key === key && c.found);
  const functional = has("test") || has("verify"), usage = has("event");
  const status = planned ? "planned" : functional ? (usage ? "proven" : "tested") : usage ? "instrumented" : "unproven";
  const flags: string[] = [];
  if (checks.some((c) => c.found === false)) flags.push("drift");
  if (personas && !has("persona")) flags.push("orphan");
  if (!planned && reach.length && !checks.some((c) => c.section === REACH && c.found)) flags.push("unanchored");
  if (!has("metric")) flags.push("unvalued");
  if (owner?.toLowerCase() === "unowned") flags.push("unowned");
  return { id, title, lifecycle, owner, status, flags, errors, checks };
}
