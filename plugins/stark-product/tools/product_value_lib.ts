// Ported from acumen.py of VGrss/Acumen (Apache-2.0); see ../NOTICE.md.

import type { Corpus } from "./product_corpus_lib.ts";
import { type metricRegistry, personaMatch, product, readText } from "./product_layout_lib.ts";
import { EMPTY, readLines, section, sections, slug, tables, unbold, untick } from "./product_markdown_lib.ts";

const PERSONA_FIELDS = ["Job", "Context", "Behavior", "Pain", "Success", "Trigger", "Value sensitivity", "Feedback signal"];
const MATRIX = ["value claimed", "metric exists", "data available", "trend healthy", "confidence"];
type Personas = Set<string> | null;
interface FileCheck { file: string; count: number | null; errors: string[]; warnings: string[] }

function checkPersonas(text: string, report: FileCheck) {
  const secs = sections(text), persons = secs.filter((s) => slug(s.title) !== "prioritization");
  const { errors } = report;
  report.count = persons.length;
  if (persons.length > 5) errors.push(`${persons.length} personas; the limit is 5 (prioritize)`);
  if (persons.length === secs.length) errors.push("missing '## Prioritization' section");
  const seen = new Set<string>();
  for (const p of persons) {
    const key = slug(p.title);
    if (seen.has(key)) errors.push(`line ${p.line}: duplicate persona '${p.title}'`);
    seen.add(key);
    const body = p.body.map((l) => l.text).join("\n");
    for (const field of PERSONA_FIELDS) {
      if (!new RegExp(`^\\s*[-*]\\s+\\*\\*${field}:?\\*\\*`, "imu").test(body)) {
        errors.push(`line ${p.line}: persona '${p.title}' missing **${field}**`);
      }
    }
  }
}

function yesNo(cell: string) {
  const value = cell.trim().replace(/^\*+|\*+$/g, "").toLowerCase();
  if (["yes", "y", "true", "✓", "✅"].includes(value)) return true;
  if (["no", "n", "false", "✗", "❌"].includes(value)) return false;
  return null;
}

function confidence([claimed, metric, data, trend]: (boolean | null)[]) {
  if (!claimed) return "Unknown";
  if (!metric || data === false) return "Assumed";
  return data && trend ? "Proven" : "Likely";
}

function checkValue(
  text: string, report: FileCheck, personas: Personas, corpus: Corpus, metrics: ReturnType<typeof metricRegistry>,
) {
  const { errors, warnings } = report, { registry } = metrics;
  errors.push(...metrics.errors);
  report.count = registry?.size ?? 0;
  if (!registry) {
    warnings.push("no '## Metrics' registry: metric references are not checked (run /stark-product:value)");
    return;
  }
  const sources = readText(corpus.root, product("sources.md"))?.toLowerCase();
  for (const m of registry.values()) {
    const source = untick(m.source), event = untick(m.event);
    if (!EMPTY.has(source.toLowerCase()) && sources && !sources.includes(source.toLowerCase())) {
      errors.push(`line ${m.line}: metric '${m.id}' source '${source}' is not in sources.md`);
    }
    if (m.event.includes("`") && !EMPTY.has(event.toLowerCase()) && !corpus.hasQuoted(event)) {
      errors.push(`line ${m.line}: metric '${m.id}' event '${event}' not found in code`);
    }
  }
  const used = new Set<string>();
  function reference(line: number, value: string, missing: string) {
    if (!value.includes("`")) {
      errors.push(`line ${line}: ${missing}`);
      return;
    }
    const id = untick(value);
    used.add(id);
    if (!registry!.has(id)) errors.push(`line ${line}: metric '${id}' is not in the Metrics registry`);
  }
  const lines = readLines(text);
  for (const { n, text: line, code } of lines) {
    if (code) continue;
    const match = /\*\*(Metric|North star proxy)\*\*\s*:\s*(.*)$/.exec(line);
    if (match) reference(n, match[2], `${match[1]} must reference a metric ID in backticks`);
  }
  for (const t of tables(lines)) {
    const h = t.header.map((s) => s.toLowerCase());
    if (h[0] === "metric" && h[1] === "what it signals") {
      for (const r of t.rows) reference(r.line, r.cells[0], "leading metric must be a registry ID in backticks");
    }
    if (h[0] !== "persona" || !h.includes("confidence")) continue;
    const indices = MATRIX.map((key) => h.indexOf(key));
    if (indices.includes(-1)) {
      errors.push(`line ${t.line}: confidence matrix needs Value Claimed, Metric Exists, Data Available, Trend Healthy, Confidence`);
      continue;
    }
    for (const { cells, line } of t.rows) {
      const name = cells[0];
      if (personas && !personaMatch(name, personas)) errors.push(`line ${line}: persona '${name}' is not in personas.md`);
      const want = confidence(indices.slice(0, 4).map((i) => yesNo(cells[i] ?? "")));
      const got = unbold(cells[indices[4]] ?? "");
      if (got !== want) errors.push(`line ${line}: '${name}' confidence is '${got}', the columns compute '${want}'`);
    }
  }
  if (personas) {
    for (const { n, text: line } of section(text, "Value by Persona")?.body ?? []) {
      if (line.startsWith("### ") && !personaMatch(line.slice(4), personas)) {
        errors.push(`line ${n}: persona '${line.slice(4).trim()}' is not in personas.md`);
      }
    }
  }
  for (const id of [...registry.keys()].sort()) {
    if (!used.has(id)) warnings.push(`metric '${id}' is defined but not used in value.md`);
  }
}

function checkChain(text: string, { errors }: FileCheck, personas: Personas) {
  for (const t of tables(readLines(text))) {
    const h = t.header.map((s) => s.toLowerCase());
    const pi = h.indexOf("persona(s) involved"), ri = h.indexOf("our role");
    if (pi < 0) continue;
    for (const { cells, line } of t.rows) {
      if (personas) {
        for (const part of (cells[pi] ?? "").split(/[,/&]|(?<![\p{L}\p{N}_])and(?![\p{L}\p{N}_])/u)) {
          const name = part.trim();
          if (!EMPTY.has(name.toLowerCase()) && name.toLowerCase() !== "all" && !personaMatch(name, personas)) {
            errors.push(`line ${line}: persona '${name}' is not in personas.md`);
          }
        }
      }
      const role = cells[ri] ?? "";
      if (ri >= 0 && !["Own", "Assist", "None"].includes(unbold(role))) {
        errors.push(`line ${line}: Our role must be Own, Assist, or None; found '${role}'`);
      }
    }
  }
}

export function checkFiles(corpus: Corpus, personas: Personas, metrics: ReturnType<typeof metricRegistry>) {
  const files: FileCheck[] = [];
  for (const file of ["personas.md", "value.md", "value-chain.md"]) {
    const text = readText(corpus.root, product(file));
    if (text === null) continue;
    const report: FileCheck = { file, count: null, errors: [], warnings: [] };
    if (file === "personas.md") checkPersonas(text, report);
    else if (file === "value.md") checkValue(text, report, personas, corpus, metrics);
    else checkChain(text, report, personas);
    files.push(report);
  }
  return files;
}
