// Ported from acumen.py of VGrss/Acumen (Apache-2.0); see ../NOTICE.md.

import { metricRegistry, personaMatch, personaSlugs } from "./product_layout_lib.ts";
import { EMPTY, type Line, paragraphs, type Section, sections, slug, tables, titleCase, unbold, untick } from "./product_markdown_lib.ts";

export type Add = (line: number, severity: "warn" | "error", rule: string, message: string) => void;
const BET_KEYS = ["for", "outcome", "measure", "proof", "not building"];
const BET_LINE = /^\s*[-*]\s+\*\*([A-Za-z ]+):\*\*\s*(.*)$/;
const REASON = /^none[^\p{L}\p{N}_]+[\p{L}\p{N}_]+([^\p{L}\p{N}_]+[\p{L}\p{N}_]+){2,}/iu;
const BASELINE = /\p{Nd}[^→>]*(→|->|(?<![\p{L}\p{N}_])to(?![\p{L}\p{N}_]))\s*\P{Nd}{0,3}\p{Nd}/u;
const REQUIRED = ["The Bet", "Opportunity", "Target Audience", "Success Metric", "Proof", "Product Parts"];
const SIZES = new Map([
  ["small", { min: 1, max: 1, banned: ["competitive-context", "wireframes", "engineering", "trade-offs",
    "existing-context", "orientation", "edge-cases"] }],
  ["medium", { min: 2, max: 3, banned: ["competitive-context", "wireframes"] }],
  ["big", { min: 3, max: 5, banned: [] }],
]);

type Slots = Map<string, { line: number; value: string }>;

export function lintBets(lines: Line[], root: string, add: Add) {
  const blocks: { line: number; slots: Slots }[] = [];
  let slots: Slots | undefined;
  for (const { n, text, code } of lines) {
    const match = !code && BET_LINE.exec(text);
    if (!match) {
      slots = undefined;
      continue;
    }
    const key = match[1].trim().toLowerCase();
    if (key === "for") {
      slots = new Map();
      blocks.push({ line: n, slots });
    }
    slots?.set(key, { line: n, value: match[2].trim() });
  }
  if (!blocks.length) return;
  const personas = personaSlugs(root), { registry } = metricRegistry(root);
  for (const block of blocks) {
    for (const k of BET_KEYS) {
      if (!block.slots.has(k)) add(block.line, "error", "bet-slot", `bet is missing '**${k[0].toUpperCase() + k.slice(1)}:**'`);
    }
    for (const [k, { line, value }] of block.slots) {
      if (!BET_KEYS.includes(k)) continue;
      if (EMPTY.has(value.toLowerCase())) {
        add(line, "error", "bet-slot", `empty '${k}': write the value or 'unknown'`);
      } else if (value.toLowerCase().startsWith("unknown")) {
        add(line, "warn", "bet-unknown", `'${k}' is unknown: find it before building`);
      } else if (k === "for" && personas && !personaMatch(untick(value), personas)) {
        add(line, "warn", "bet-persona", `'${value}' is not in personas.md: flag it as new or use an existing persona`);
      } else if (k === "measure") {
        if (!BASELINE.test(value)) add(line, "error", "missing-baseline", "measure needs baseline → target with numbers (or 'unknown')");
        const id = /`([^`]+)`/.exec(value)?.[1];
        if (id && registry && !registry.has(id)) {
          add(line, "warn", "bet-metric", `metric '${id}' is not in value.md's registry: add it via /stark-product:value`);
        }
      } else if (k === "proof" && !value.includes("`") && !REASON.test(value)) {
        add(line, "error", "no-proof", "proof must be an exact literal in backticks (test, event, route) or 'none' with a reason");
      }
    }
  }
}

function lintBet({ body, line }: Section, add: Add) {
  if (!body.some((l) => !l.code && BET_LINE.exec(l.text)?.[1].trim().toLowerCase() === "for")) {
    add(line, "error", "bet-slot", "The Bet needs the bet block (For / Outcome / Measure / Proof / Not building)");
  }
  const sentences = paragraphs(body).flatMap((p) => p.text.split(/(?<=[.!?])\s+/)).filter((s) => s.trim());
  if (sentences.length !== 1) add(line, "error", "bet-one-sentence", `The Bet must be exactly 1 sentence; found ${sentences.length}`);
  const tweet = body.filter((l) => l.text.trim().startsWith(">") && !l.text.includes("Customer Tweet"))
    .map((l) => l.text.replace(/^>\s*/, "").replace(/^[ *_]+|[ *_]+$/g, "")).join(" ").trim();
  const length = [...tweet].length;
  if (!length) add(line, "warn", "tweet", "no Customer Tweet");
  else if (length > 280) add(line, "error", "tweet", `Customer Tweet is ${length} characters; the limit is 280`);
}

function lintSuccess(metric: Section, add: Add) {
  const table = tables(metric.body).find((t) => t.header.some((h) => h.toLowerCase() === "type"));
  if (!table) return add(metric.line, "error", "success-metric", "Success Metric needs a table with a Type column");
  const header = table.header.map((h) => h.toLowerCase());
  const ti = header.indexOf("type"), bi = header.indexOf("baseline");
  const types = table.rows.map((r) => unbold(r.cells[ti] ?? "").toLowerCase());
  const n = types.filter((s) => s === "success").length;
  if (n !== 1) add(table.line, "error", "one-success-metric", `exactly 1 Success metric required; found ${n}`);
  if (types.filter((s) => s === "counter").length > 1) add(table.line, "error", "one-guardrail", "at most 1 Counter (guardrail) metric");
  if (bi < 0) return;
  for (const { cells, line } of table.rows) {
    const b = (cells[bi] ?? "").toLowerCase();
    if (EMPTY.has(b) || b === "?" || /^\[.*\]$/.test(b)) {
      add(line, "error", "missing-baseline", "no baseline: a target without a current number is a wish");
    } else if (b === "unmeasured") add(line, "warn", "missing-baseline", "baseline unmeasured: say how it will be measured");
  }
}

function lintProof(proof: Section, root: string, add: Add) {
  const table = tables(proof.body).find((t) => t.header[0].toLowerCase() === "proof");
  if (!table) return add(proof.line, "error", "proof", "Proof needs the table: Proof | Declaration | Lands in");
  const { registry } = metricRegistry(root);
  const rows = new Map(table.rows.map((r) => [unbold(r.cells[0].split(":")[0]).toLowerCase(), r]));
  for (const key of ["functional", "usage", "value", "entry points"]) {
    const row = rows.get(key);
    if (!row) {
      add(table.line, "error", "proof", `Proof is missing the '${titleCase(key)}' row`);
      continue;
    }
    const d = row.cells[1] ?? "";
    if (d.includes("`")) {
      if (key === "value" && registry && !registry.has(untick(d))) {
        add(row.line, "warn", "proof", `metric '${untick(d)}' is not in value.md's registry (add it via /stark-product:value)`);
      }
      continue;
    }
    const optional = key === "functional" || key === "usage";
    if (optional && REASON.test(d)) continue;
    add(row.line, "error", "proof", `${titleCase(key)} proof must be an exact literal in backticks` +
      (optional ? " or 'none' with a reason" : ""));
  }
  // The source checks these declarations in order and stops at the first literal.
  for (const key of ["functional", "usage"]) {
    const row = rows.get(key);
    if (!row) continue;
    if (row.cells[1]?.includes("`")) return;
  }
  if (rows.has("functional") && rows.has("usage")) {
    add(table.line, "error", "no-proof", "no functional proof and no usage event: nothing would show it works");
  }
}

export function lintIncrement(text: string, lines: Line[], root: string, add: Add) {
  const size = /^\*\*Size:\*\*\s*([A-Za-z]+)/m.exec(text)?.[1].toLowerCase() ?? "";
  const limits = SIZES.get(size);
  if (!limits) return add(lines.find((l) => l.text.startsWith("**Size"))?.n ?? 1, "error", "size", "Size must be Big, Medium, or Small");
  const secs = new Map(sections(text).map((s) => [slug(s.title), s]));
  for (const req of REQUIRED) if (!secs.has(slug(req))) add(1, "error", "required-section", `missing '## ${req}'`);
  for (const key of limits.banned) {
    const s = secs.get(key);
    if (s) add(s.line, "error", "size-scope", `'## ${s.title}' is skipped for ${titleCase(size)} increments`);
  }
  for (const [key, s] of secs) {
    if (key === "the-bet") lintBet(s, add);
    else if (key === "opportunity") {
      if (paragraphs(s.body).length > 1) add(s.line, "error", "opportunity-one-paragraph", "Opportunity must be at most 1 paragraph");
    } else {
      for (const p of paragraphs(s.body)) {
        const n = p.text.match(/[\p{L}\p{N}_]+/gu)?.length ?? 0;
        if (n > 60) add(p.line, "warn", "prose-block", `${n}-word prose block (cap ~3 lines / 60 words): use a table or bullets`);
      }
    }
  }
  const metric = secs.get("success-metric"), proof = secs.get("proof"), parts = secs.get("product-parts");
  if (metric) lintSuccess(metric, add);
  if (proof) lintProof(proof, root, add);
  if (parts) {
    const n = parts.body.filter((l) => !l.code && l.text.startsWith("### ")).length;
    const { min, max } = limits;
    if (n < min || n > max) {
      const range = min === max ? min : `${min}-${max}`;
      add(parts.line, "error", "product-parts", `${titleCase(size)} increments have ${range} product part(s); found ${n}`);
    }
  }
  const trade = secs.get("trade-offs");
  if (trade && !/\*\*Deliberately not building:\*\*\s*\S/.test(text)) {
    add(trade.line, "error", "free-lunch", "missing '**Deliberately not building:**': if nothing is cut, the scope isn't real");
  }
}
