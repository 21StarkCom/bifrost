// product_markdown_lib.ts: how the checks read Markdown. Each reader skips code
// fences and keeps line numbers, so a finding names the line of its file.
//
// Ported from acumen.py of VGrss/Acumen (Apache-2.0); see ../NOTICE.md.

/** One line of a file: its number, its text, and whether a code fence holds it. */
export interface Line { n: number; text: string; code: boolean }
export interface Section { title: string; line: number; body: Line[] }
export interface Row { cells: string[]; line: number }
export interface Table { header: string[]; rows: Row[]; line: number }

/** What a cell or a slot holds when it holds nothing. */
export const EMPTY: ReadonlySet<string> = new Set(["", "—", "-", "none"]);

export const slug = (text: string): string => text.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
export const escapeRe = (text: string): string => text.replace(/[.*+?^${}()|[\]\\/-]/g, "\\$&");
/** "`foo` — note" is "foo"; a plain value ends at its dash. */
export const literal = (value: string): string =>
  (/`([^`]+)`/.exec(value)?.[1] ?? value.trim().split(/\s+[—–]\s+|\s+-\s+/)[0]!).trim();
export const untick = (cell: string): string => (/`([^`]+)`/.exec(cell)?.[1] ?? cell).trim();
export const titleCase = (text: string): string =>
  text.replace(/\p{Cased}+/gu, (w) => w[0]!.toUpperCase() + w.slice(1).toLowerCase());

/** UTF-8 byte order follows code points, including those outside the BMP. */
export const compare = (a: string, b: string): number => Buffer.compare(Buffer.from(a), Buffer.from(b));
export const pad = (s: string, width: number): string => s + " ".repeat(Math.max(0, width - [...s].length));
export const unbold = (s: string): string => s.replace(/^[* ]+|[* ]+$/g, "");

export function splitLines(text: string): string[] {
  const lines = text.split(/\r\n|[\n\r\v\f\x1c-\x1e\x85\u2028\u2029]/);
  if (lines.at(-1) === "") lines.pop();
  return lines;
}

export function readLines(text: string): Line[] {
  let fence = false;
  return splitLines(text).map((line, i) => {
    if (line.trim().startsWith("```")) {
      fence = !fence;
      return { n: i + 1, text: line, code: true };
    }
    return { n: i + 1, text: line, code: fence };
  });
}

/** The headings of exactly `level`, each with its body lines. */
export function sections(text: string, level = 2): Section[] {
  const out: Section[] = [];
  const prefix = "#".repeat(level) + " ";
  const higher = new RegExp(`^#{1,${level - 1}} `);
  let cur: Section | null = null;
  for (const line of readLines(text)) {
    if (!line.code && line.text.startsWith(prefix)) {
      cur = { title: line.text.slice(prefix.length).trim(), line: line.n, body: [] };
      out.push(cur);
    } else if (!line.code && level > 1 && higher.test(line.text)) cur = null;
    else cur?.body.push(line);
  }
  return out;
}

export const section = (text: string, name: string, level = 2): Section | undefined =>
  sections(text, level).find((s) => slug(s.title) === slug(name));

export const cellsOf = (row: string): string[] => row.trim().replace(/^\|+|\|+$/g, "").split("|").map((c) => c.trim());

export function tables(lines: Line[]): Table[] {
  const out: Table[] = [];
  for (let i = 0; i < lines.length; ) {
    const { n, text, code } = lines[i]!;
    if (code || !text.trim().startsWith("|") || !/^\|\s*:?-+/.test(lines[i + 1]?.text.trim() ?? "")) {
      i++;
      continue;
    }
    const rows: Row[] = [];
    let j = i + 2;
    for (; lines[j]?.text.trim().startsWith("|"); j++) rows.push({ cells: cellsOf(lines[j]!.text), line: lines[j]!.n });
    out.push({ header: cellsOf(text), rows, line: n });
    i = j;
  }
  return out;
}

/** The prose paragraphs of a body: no bullet, table, quote, code or heading. */
export function paragraphs(body: Line[]): { line: number; text: string }[] {
  const out: { line: number; text: string }[] = [];
  let cur: string[] = [];
  let start = 0;
  for (const line of [...body, { n: 0, text: "", code: false }]) {
    const s = line.text.trim();
    if (s && !line.code && !/^([-*+]\s|\p{Nd}+\.\s|\||>|#|<!--|```|\*\*[^*]+:\*\*)/u.test(s)) {
      if (!cur.length) start = line.n;
      cur.push(s);
    } else if (cur.length) {
      out.push({ line: start, text: cur.join(" ") });
      cur = [];
    }
  }
  return out;
}

/** Replaces the generated block of a file. `text` is the new file when one is due. */
export function syncBlock(text: string, start: string, end: string, block: string): { state: "ok" | "stale" | "missing"; text: string } {
  const a = text.indexOf(start), b = text.indexOf(end);
  if (a < 0 || b < 0) return { state: "missing", text: text.trimEnd() + "\n\n" + block + "\n" };
  const cur = text.slice(a, b + end.length);
  return cur === block ? { state: "ok", text } : { state: "stale", text: text.slice(0, a) + block + text.slice(b + end.length) };
}
