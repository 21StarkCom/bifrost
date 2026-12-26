// Ported from acumen.py of VGrss/Acumen (Apache-2.0); see ../NOTICE.md.

import path from "node:path";
import { type Add, lintBets, lintIncrement } from "./product_increment_lib.ts";
import { product } from "./product_layout_lib.ts";
import { compare, type Line, readLines, section, slug, tables, unbold } from "./product_markdown_lib.ts";

const BUZZWORDS = [
  "seamless", "seamlessly", "leverage", "leverages", "robust", "cutting-edge", "game-changer", "game-changing",
  "best-in-class", "world-class", "revolutionize", "revolutionary", "synergy", "holistic", "empower", "empowers",
  "frictionless", "next-generation", "state-of-the-art", "intuitive", "delightful", "unlock value", "unlock the potential",
].map((word) => ({ word, re: new RegExp(`(?<![\\p{L}\\p{N}_-])${word}(?![\\p{L}\\p{N}_-])`, "u") }));
const PLACEHOLDER = new RegExp("date|name|persona|metric|value|target|current|baseline|tbd|todo|description|insert|" +
  "placeholder|\\.\\.\\.|option [a-z]|what|who|why|how", "iu");
const CLAIM = /(?<![\p{L}\p{N}_])(users|customers|people|teams)\s+(want|need|love|expect|prefer|hate)(?![\p{L}\p{N}_])/iu;
const TELLS = new Set(["placeholder", "vague-scope", "unsupported-claim", "buzzword", "missing-baseline", "free-lunch",
  "no-proof", "empty-section"]);
const VERDICTS = ["Ship it", "Tighten it", "Rethink it"];
export const KINDS = ["increment", "critique", "report", "generic"];

interface Finding { line: number; severity: "error" | "warn"; rule: string; message: string }

function lintLines(lines: Line[], add: Add) {
  let pending: Line | undefined;
  function empty() {
    if (pending) add(pending.n, "error", "empty-section", `empty section '${pending.text.trim()}': fill it or delete it`);
  }
  for (const l of lines) {
    const { n, text, code } = l, s = text.trim();
    if (!code && /^#{1,6} /.test(text)) {
      if (pending && !text.startsWith(pending.text.split(" ")[0] + "#")) empty();
      pending = l;
    } else if (s && !s.startsWith("<!--") && s !== "---" && !/^#{1,6} /.test(text)) pending = undefined;
    if (code || s.startsWith("<!--")) continue;
    for (const [, value] of text.matchAll(/\[([^\]\n]{1,60})\](?!\()/gu)) {
      if (value.trim().toLowerCase() !== "x" && PLACEHOLDER.test(value)) {
        add(n, "error", "placeholder", `template placeholder left in: [${value}]`);
      }
    }
    if (/(?<![\p{L}\p{N}_])(TBD|TODO|XXX)(?![\p{L}\p{N}_])/u.test(text)) add(n, "error", "placeholder", "TBD/TODO left in");
    if (/(?<![\p{L}\p{N}_])(etc\.?|and more|and so on|among others)(?![\p{L}\p{N}_])/iu.test(text)) {
      add(n, "warn", "vague-scope", "open-ended scope ('etc.', 'and more'): name the items or cut them");
    }
    if (CLAIM.test(text) && !/[\p{Nd}"“”]/u.test(text)) {
      add(n, "warn", "unsupported-claim", "claim about users with no number or quote: who said it, how many?");
    }
    const lower = text.toLowerCase();
    for (const { word, re } of BUZZWORDS) {
      if (re.test(lower)) add(n, "warn", "buzzword", `'${word}' says nothing specific; describe the actual effect`);
    }
  }
  empty();
}

// Each Unicode decimal alphabet has ten consecutive digits.
function decimal(digits: string) {
  let value = 0;
  for (const c of digits) {
    const point = c.codePointAt(0)!;
    let zero = point;
    while (/\p{Nd}/u.test(String.fromCodePoint(zero - 1))) zero--;
    value = 10 * value + (point - zero) % 10;
  }
  return value;
}

function lintCritique(text: string, lines: Line[], add: Add) {
  const score = tables(lines).find((t) => t.header[0].toLowerCase() === "dimension" && t.header.some((h) => /score/i.test(h)));
  if (!score) add(1, "error", "score-table", "missing Score Table (Dimension | Score | Key Finding)");
  else {
    const si = score.header.findIndex((s) => /score/i.test(s));
    let sum = 0, total: number | undefined, totalLine: number | undefined;
    for (const { cells, line } of score.rows) {
      const cell = cells[si] ?? "";
      if (unbold(cells[0]).toLowerCase() === "total") {
        const digits = /(\p{Nd}+)\s*\/\s*40/u.exec(cell)?.[1];
        total = digits ? decimal(digits) : undefined;
        totalLine = line;
        continue;
      }
      const digit = /^\**\s*(\p{Nd})\s*\**$/u.exec(cell)?.[1];
      if (!digit || decimal(digit) > 4) add(line, "error", "score-range", `score for '${cells[0]}' must be 0-4; found '${cell}'`);
      else sum += decimal(digit);
    }
    if (score.rows.length - Number(!!totalLine) !== 10) {
      add(score.line, "error", "score-dimensions", "the Score Table has exactly 10 dimensions");
    }
    if (!totalLine || total === undefined) add(score.line, "error", "score-total", "missing Total row (N/40)");
    else if (total !== sum) add(totalLine, "error", "score-total", `Total says ${total}/40; the scores add up to ${sum}/40`);
  }
  const verdict = section(text, "Verdict", 3);
  if (!verdict) add(1, "error", "verdict", "missing '### Verdict'");
  else {
    const body = verdict.body.map((l) => l.text).join(" ").toLowerCase();
    if (VERDICTS.filter((v) => body.includes(v.toLowerCase())).length !== 1) {
      add(verdict.line, "error", "verdict", `Verdict must be exactly one of ${VERDICTS.join(", ")}`);
    }
  }
  const cut = section(text, "Cut List", 3), risky = section(text, "Riskiest Assumptions", 3);
  if (cut && tables(cut.body)[0]?.rows.length !== 3) add(cut.line, "error", "cut-list", "Cut List has exactly 3 rows");
  if (risky) {
    const n = risky.body.filter((l) => l.text.includes("**Assumption**")).length;
    if (n > 3) add(risky.line, "error", "assumptions", `at most 3 riskiest assumptions; found ${n}`);
  }
}

function lintReport(text: string, file: string, add: Add) {
  const match = /^---\n(.*?)\n---\n/s.exec(text);
  if (!match) return add(1, "error", "report-frontmatter", "reports start with frontmatter: skill, topic, date");
  const meta = new Map([...match[1].matchAll(/^([a-z]+):\s*(.+)$/gm)].map(([, k, v]) => [k, v]));
  for (const key of ["skill", "topic", "date"]) {
    if (!meta.has(key)) add(1, "error", "report-frontmatter", `frontmatter is missing '${key}'`);
  }
  const skill = meta.get("skill"), topic = meta.get("topic"), date = meta.get("date");
  if (skill && topic && date) {
    const want = `${skill}-${slug(topic)}-${date}.md`;
    if (path.basename(file) !== want) add(1, "error", "report-name", `file should be named ${want}`);
    if (!/^\p{Nd}{4}-\p{Nd}{2}-\p{Nd}{2}$/u.test(date)) add(1, "error", "report-frontmatter", "date must be YYYY-MM-DD");
  }
}

function detect(text: string, file: string) {
  if (/^\*\*Size:\*\*/m.test(text)) return "increment";
  if (/^#{2,3} Score Table/m.test(text)) return "critique";
  if (path.resolve(file).replaceAll("\\", "/").includes(`/${product("reports")}/`) || text.startsWith("---\nskill:")) return "report";
  return "generic";
}

export function lint(text: string, file: string, root: string, type = detect(text, file)) {
  const findings: Finding[] = [], lines = readLines(text);
  const add: Add = (line, severity, rule, message) => findings.push({ line, severity, rule, message });
  lintLines(lines, add);
  lintBets(lines, root, add);
  if (type === "increment") lintIncrement(text, lines, root, add);
  else if (type === "critique") lintCritique(text, lines, add);
  else if (type === "report") lintReport(text, file, add);
  findings.sort((a, b) => a.line - b.line || compare(a.rule, b.rule));
  const ok = !findings.some((f) => f.severity === "error");
  const mechanical_tells = [...new Set(findings.map((f) => f.rule).filter((r) => TELLS.has(r)))].sort();
  return { file, type, ok, mechanical_tells, findings };
}

export function lintText({ file, type, ok, mechanical_tells: tells, findings }: ReturnType<typeof lint>) {
  const errors = findings.filter((f) => f.severity === "error").length;
  const out = findings.map((f) => `${file}:${f.line}: ${f.severity} ${f.rule}: ${f.message}`);
  out.push("", `${type} · ${errors} errors · ${findings.length - errors} warnings · ${tells.length} mechanical slop tells` +
    (tells.length ? ": " + tells.join(", ") : "") + ` · ${ok ? "OK" : "FAIL"}`);
  return out.join("\n");
}
