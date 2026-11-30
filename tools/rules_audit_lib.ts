/**
 * rules_audit_lib.ts — the code-backed checks behind `/stark-rules-optimizer`.
 *
 * Audits one repo's agent instruction files — every `.claude/rules/**.md`,
 * `CLAUDE.md` / `.claude/CLAUDE.md` / `CLAUDE.local.md`, `AGENTS.md` /
 * `AGENTS.override.md` — against how Claude Code and Codex actually load them
 * (`rules_load_lib.ts`), and returns a report whose `findings[]` is
 * `ReportFindings`-shaped:
 *
 *   - load scope: unscoped rules against the set the repo declares always-
 *     loaded; rules that look scoped but load every session; dead, universal
 *     and unanchored `paths:` globs; imports that defeat a scope; rule files
 *     that never load; instruction files git ignores;
 *   - size: per-file budgets, the always-loaded total, Codex's chain budget;
 *   - staleness: dead `@imports`, links and repo paths.
 *
 * What needs judgement — identifiers missing from source, a dead path beside a
 * "never", repeated sentences, ticket-history paragraphs, gate words that give
 * a step to the operator — is returned as `candidates[]` for the skill to
 * verify, never as a finding.
 *
 * `triage` is the no-model pre-screen of the agent-doc playbook: one GREEN,
 * YELLOW or RED flag per agent file (see "Playbook triage" below).
 *
 * Pure: every read goes through the `RepoView` the caller passes.
 */
import path from "node:path";

import {
  CODEX_DEFAULT_MAX_BYTES,
  LOAD_MODEL,
  chargeChain,
  classifyRule,
  codexCandidates,
  compileGlob,
  isUniversal,
  matchesAny,
  parseCodexConfig,
  readFrontmatter,
  scanImports,
  structurallyDead,
  type CompiledGlob,
  type Scope,
} from "./rules_load_lib.ts";
import { parseMarkdownLinkTargets } from "./skill_lib.ts";

export type Severity = "high" | "medium" | "low";
export type Category = "load-scope" | "size-budget" | "staleness";
export type ClaudeLoad = "always" | "on-demand" | "never" | "unknown";
export type FileKind = "rule" | "claude-md" | "agents-md" | "import";
export type CandidateKind = "identifier" | "path" | "bare-file" | "import" | "frontmatter" | "duplicate" | "narrative" | "gate";

export interface RulesFinding {
  file: string;
  line: number;
  category: Category;
  severity: Severity;
  short_summary: string;
  summary: string;
  failure_scenario: string;
  fix: string;
  /** CONFIRMED: measured from the tree. PLAUSIBLE: depends on runtime state the tree does not show. */
  verdict: "CONFIRMED" | "PLAUSIBLE";
}

export interface Candidate {
  kind: CandidateKind;
  file: string;
  line: number;
  text: string;
  detail: string;
  also?: { file: string; line: number }[];
}

export interface Budgets {
  /** Advisory per-file budget, injected bytes. */
  fileBytes: number;
  /** Advisory per-file budget, lines (Claude Code's docs: "under 200 lines"). */
  fileLines: number;
  /** Advisory always-loaded total, injected bytes. */
  alwaysBytes: number;
}

export const DEFAULT_BUDGETS: Budgets = { fileBytes: 16 * 1024, fileLines: 200, alwaysBytes: 32 * 1024 };
/** Claude Code skips a memory file or import larger than this. */
export const CLAUDE_SKIP_BYTES = 4 * 1024 * 1024;
/** Claude Code warns "Large … will impact performance" above this many chars. */
export const CLAUDE_WARN_CHARS = 40000;
const MAX_IMPORT_DEPTH = 4;

export interface RepoView {
  /** Every on-disk file under the root, pruned of `.git`, nested repos and
   *  worktrees, and dependency trees; repo-relative with `/` separators. */
  files: readonly string[];
  read(rel: string): string | null;
  /** On-disk existence of any path, pruned or not. */
  exists(rel: string): boolean;
  /** The files among `files` that git ignores. */
  ignored: ReadonlySet<string>;
  /** A CLAUDE.md, .claude/CLAUDE.md or CLAUDE.local.md exists at or above the
   *  repo root (ancestors outside the repo count). */
  claudeFamilyAbove: boolean;
  /** Entries in a `.claude/rules` dir that are symlinks resolving outside the repo. */
  externalRuleLinks?: readonly string[];
}

export interface PatternReport {
  pattern: string;
  line: number;
  matches: number;
}

export interface InstructionFile {
  path: string;
  kind: FileKind;
  /** The directory whose subtree the file governs ("." for the repo root). */
  owner: string;
  claude: ClaudeLoad;
  /** Read by Codex as part of an AGENTS.md chain. */
  codex: boolean;
  /** Its Claude load depends on runtime state (the AGENTS.md mode). */
  conditional?: boolean;
  /** Injected content: frontmatter and block HTML comments removed. */
  bytes: number;
  chars: number;
  lines: number;
  ignored: boolean;
  /** Rules: how the loader reads the frontmatter. */
  scope?: { kind: Scope["kind"]; reason?: string; patterns?: PatternReport[]; matchedFiles?: number };
  importedBy?: string[];
}

export interface Declared {
  rules: string[];
  sources: { file: string; line: number }[];
  fromFlag: boolean;
}

export interface AuditReport {
  repoRoot: string;
  loadModel: string;
  repoFiles: number;
  budgets: Budgets;
  declaredAlways: Declared;
  files: InstructionFile[];
  totals: {
    instructionFiles: number;
    rules: number;
    unscopedRules: number;
    alwaysLoadedBytes: number;
    alwaysLoadedTokens: number;
    alwaysLoaded: string[];
  };
  findings: RulesFinding[];
  candidates: Candidate[];
}

const ALWAYS_RE = /\balways[- ]load|\bloads? (?:into |in )?every (?:session|time)\b/i;
/** A sentence that denies the always-load it mentions. */
const DENIAL_RE = /\b(?:not|never|no longer|isn't|aren't|doesn't|don't|shouldn't|mustn't|stop|instead of)\b/i;
const NEGATION_RE =
  /\b(?:never|not|no|don't|without|instead of|removed|deleted|retired|gone|moved|renamed|replaced|superseded|formerly|legacy)\b/i;
const CREATION_RE = /\b(?:writes?|creates?|generates?|outputs?|produces?|emits?|scaffolds?|will be)\b/i;
const EXT_RE = /\.(?:md|mdx|ts|tsx|js|mjs|cjs|go|mod|sum|json|jsonc|ya?ml|toml|sh|bash|zsh|py|rs|rb|java|kt|swift|tf|hcl|sql|txt|lock|html|css|proto)$/;
const GLOB_CHARS = /[*?[{]/;
const ENV_RE = /^[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)+$/;
const PLATFORM_ENV = /^(?:GITHUB|RUNNER|NODE|NPM|CLAUDE|ANTHROPIC|OPENAI|XDG|GOOGLE|AWS|LC|GIT)_|^(?:GH_TOKEN|GITHUB_TOKEN|CODEX_HOME|NO_COLOR|CGO_ENABLED)$/;
const TICKET_RE = /\b(?!(?:UTF|SHA|ISO|RFC|CVE|TLS|SSL|HTTP|AES|GPT|WCAG|ECMA|IPV|PEP)-)[A-Z][A-Z0-9]{1,9}-\d{1,6}\b/g;
const DATE_RE = /\b20\d\d-\d\d-\d\d\b/g;
const HISTORY_RE = /\b(?:measured|incident|live[- ]verif\w*|regression|post-?mortem|used to|previously|was fixed|root cause)\b/gi;
/** Import targets Claude Code's text-extension allowlist does not carry. */
const NON_TEXT_EXT = new Set(["pdf", "png", "jpg", "jpeg", "gif", "webp", "ico", "zip", "gz", "tgz", "tar", "7z", "docx", "xlsx", "pptx", "mdx", "mp3", "mp4", "mov", "wasm", "bin", "exe", "dll", "so", "dylib", "woff", "woff2", "ttf", "otf", "jar", "class", "pyc"]);

// ── Discovery ─────────────────────────────────────────────────────────────

/** A path's instruction-file kind and owning directory, or null. */
export function instructionKind(rel: string): { kind: Exclude<FileKind, "import">; owner: string } | null {
  const rules = /^(?:(.*)\/)?\.claude\/rules\/(.+)$/.exec(rel);
  if (rules) return rules[2].endsWith(".md") ? { kind: "rule", owner: rules[1] ?? "." } : null;
  const base = path.posix.basename(rel);
  const dir = path.posix.dirname(rel);
  const owner = path.posix.basename(dir) === ".claude" ? path.posix.dirname(dir) : dir;
  if (base === "CLAUDE.md" || base === "CLAUDE.local.md") return { kind: "claude-md", owner };
  // `.claude/AGENTS.md` is Claude's alone; Codex reads only directory-level files.
  if (base === "AGENTS.md" || (base === "AGENTS.override.md" && path.posix.basename(dir) !== ".claude")) {
    return { kind: "agents-md", owner };
  }
  return null;
}

const isAncestorOrSelf = (a: string, b: string) => a === "." || a === b || b.startsWith(`${a}/`);

/** Frontmatter and block-level HTML comments removed: what the loader injects. */
export function injectedText(raw: string): string {
  const text = raw.replace(/^﻿/, "");
  const fm = readFrontmatter(text);
  const body = text.slice(fm.length);
  const out: string[] = [];
  let fence: string | null = null;
  let comment = false;
  for (const line of body.split("\n")) {
    const marker = /^\s{0,3}(`{3,}|~{3,})/.exec(line)?.[1];
    if (!comment && marker && (fence === null || marker[0] === fence[0])) fence = fence === null ? marker : null;
    if (fence === null && !comment && /^\s*<!--/.test(line)) {
      if (!line.includes("-->")) comment = true;
      else if (/^\s*<!--[\s\S]*-->\s*$/.test(line)) continue;
      if (comment) continue;
    }
    if (comment) {
      if (line.includes("-->")) comment = false;
      continue;
    }
    out.push(line);
  }
  return out.join("\n");
}

// ── Declared always-loaded set ────────────────────────────────────────────

export function resolveRuleName(token: string, rules: readonly string[]): string | null {
  const t = token.replace(/^\.\//, "");
  return (
    rules.find((r) => r === t || r === `.claude/rules/${t}`) ??
    rules.find((r) => path.posix.basename(r) === path.posix.basename(t)) ??
    null
  );
}

/** Rule names the repo's own instructions call always-loaded. */
export function parseDeclaredAlways(docs: { file: string; text: string }[], rules: readonly string[]): Declared {
  const found = new Set<string>();
  const sources: Declared["sources"] = [];
  for (const { file, text } of docs) {
    text.split("\n").forEach((line, i) => {
      let hit = false;
      // Sentence by sentence: "`a.md` is always-loaded. `b.md` must never
      // always-load" declares only `a.md`.
      for (const sentence of line.split(/(?<=[.;!?])\s+/)) {
        if (!ALWAYS_RE.test(sentence) || DENIAL_RE.test(sentence)) continue;
        for (const m of sentence.matchAll(/[\w./-]+\.md\b/g)) {
          const rule = resolveRuleName(m[0], rules);
          if (rule) {
            found.add(rule);
            hit = true;
          }
        }
      }
      if (hit) sources.push({ file, line: i + 1 });
    });
  }
  return { rules: [...found].sort(), sources, fromFlag: false };
}

// ── Markdown walking ──────────────────────────────────────────────────────

interface Line {
  n: number;
  text: string;
  fenced: boolean;
}

/** Body lines as injected: frontmatter and block HTML comments (which the
 *  loader strips, see `injectedText`) are skipped. */
function bodyLines(raw: string): Line[] {
  const fm = readFrontmatter(raw);
  const out: Line[] = [];
  let fence: string | null = null;
  let comment = false;
  raw.replace(/^﻿/, "").split("\n").forEach((line, i) => {
    if (i < fm.bodyLine - 1) return;
    const text = line.replace(/\r$/, "");
    if (comment) {
      if (text.includes("-->")) comment = false;
      return;
    }
    if (fence === null && /^\s*<!--/.test(text)) {
      if (!text.includes("-->")) {
        comment = true;
        return;
      }
      if (/^\s*<!--[\s\S]*-->\s*$/.test(text)) return;
    }
    const marker = /^\s*(`{3,}|~{3,})/.exec(text)?.[1];
    if (marker && (fence === null || marker[0] === fence[0])) {
      fence = fence === null ? marker : null;
      return;
    }
    out.push({ n: i + 1, text, fenced: fence !== null });
  });
  return out;
}

interface Block {
  line: number;
  text: string;
  starts: { offset: number; line: number }[];
}

/** Prose blocks: paragraphs, with every list item and heading its own block;
 *  tables, fences and command lines are skipped. */
function proseBlocks(raw: string): Block[] {
  const blocks: Block[] = [];
  let cur: Block | null = null;
  for (const { n, text, fenced } of bodyLines(raw)) {
    const t = text.trim();
    if (fenced || !t || t.startsWith("|") || t.startsWith("$ ") || /^co-authored-by:/i.test(t)) {
      cur = null;
      continue;
    }
    if (!cur || /^(?:[-*+]|\d+\.)\s|^#/.test(t)) {
      cur = { line: n, text: "", starts: [] };
      blocks.push(cur);
    }
    cur.starts.push({ offset: cur.text.length, line: n });
    cur.text += (cur.text ? " " : "") + t;
  }
  return blocks;
}

function lineAt(block: Block, offset: number): number {
  let line = block.line;
  for (const s of block.starts) if (s.offset <= offset) line = s.line;
  return line;
}

// ── Reference extraction ──────────────────────────────────────────────────

export interface Ref {
  kind: "link" | "path";
  token: string;
  line: number;
  /** In a fenced block, or on a line that reads as a negation or a creation:
   *  a miss there is a candidate, not a finding. */
  soft: boolean;
}

export interface Ident {
  kind: "env" | "symbol";
  name: string;
  token: string;
  line: number;
}

/** Trims wrapping punctuation and `:line`/`#anchor`/`::symbol` suffixes; null
 *  for anything that cannot be a repo path (URL, home path, placeholder…). */
export function cleanPathToken(raw: string): string | null {
  let t = raw.replace(/^[("'[]+/, "").replace(/[)"'\],;:!?]+$/, "");
  t = t.replace(/\.$/, "");
  t = t.replace(/::.*$/, "").replace(/#.*$/, "").replace(/:\d+(?:-\d+)?$/, "");
  if (!t || /[<>$`|…\\=]/.test(t) || t.includes("://") || t.includes("...")) return null;
  if (/^[~/@-]/.test(t)) return null;
  if (/^[A-Za-z0-9-]+\.(?:com|io|org|dev|net|ai|app|sh|in)\//.test(t)) return null;
  return t;
}

export function extractRefs(raw: string): { refs: Ref[]; idents: Ident[] } {
  const refs: Ref[] = [];
  const idents: Ident[] = [];
  const addTokens = (s: string, n: number, soft: boolean, symbols: boolean) => {
    const parts = s.trim().split(/\s+/).filter(Boolean);
    for (const token of parts) {
      if (/^[A-Z][A-Z0-9_]*=/.test(token)) continue; // a definition, not a reference
      const env = token.replace(/^\$\{?/, "").replace(/\}$/, "");
      // `_\d+` endings are error codes (`OAUTH_102`), not environment names.
      if (ENV_RE.test(env) && !/_\d+$/.test(env)) idents.push({ kind: "env", name: env, token, line: n });
      const sym = /::([A-Za-z_]\w*)/.exec(token);
      if (sym) idents.push({ kind: "symbol", name: sym[1], token, line: n });
      // A call, `internal/pkg.Render(Opts{A,B})`: its arguments are not a path.
      let t = cleanPathToken(token.replace(/(?<=\w)\((?!.*\/).*$/, ""));
      // A Go qualified name, `internal/pkg.Symbol`: the package path plus a symbol.
      const goSym = t ? /^(.+\/[\w-]+)\.([A-Z]\w*)(?:\(\))?$/.exec(t) : null;
      if (goSym && !EXT_RE.test(t!)) {
        t = goSym[1];
        idents.push({ kind: "symbol", name: goSym[2], token, line: n });
      }
      if (t && (t.includes("/") || EXT_RE.test(t))) refs.push({ kind: "path", token: t, line: n, soft });
    }
    if (symbols && parts.length === 1) {
      const m = /^(?:[A-Za-z_]\w*\.)+([A-Za-z_]\w{3,})(?:\(\))?$|^([A-Za-z_]\w{3,})\(\)$/.exec(parts[0]);
      const name = m?.[1] ?? m?.[2];
      if (name && !EXT_RE.test(parts[0])) idents.push({ kind: "symbol", name, token: parts[0], line: n });
    }
  };
  for (const { n, text, fenced } of bodyLines(raw)) {
    const soft = fenced || NEGATION_RE.test(text) || CREATION_RE.test(text);
    if (fenced) {
      addTokens(text, n, true, false);
      continue;
    }
    const prose = text.replace(/(`+)(.+?)\1/g, (_m, _tick, code: string) => {
      addTokens(code, n, soft, true);
      return " ";
    });
    for (const target of parseMarkdownLinkTargets(prose)) {
      if (!target || /^(?:[a-z][a-z0-9+.-]*:|#)/i.test(target)) continue;
      const t = target.replace(/#.*$/, "");
      if (t) {
        let decoded = t;
        try {
          decoded = decodeURI(t);
        } catch {
          // keep the raw target
        }
        refs.push({ kind: "link", token: decoded, line: n, soft: false });
      }
    }
  }
  return { refs, idents };
}

// ── Duplication and narrative candidates ──────────────────────────────────

function normalizeSentence(s: string): string {
  return s
    .toLowerCase()
    .replace(/[*_`[\]()>#|]/g, "")
    .replace(/\s+/g, " ")
    .replace(/[.!?:;,\s]+$/, "")
    .trim();
}

/** Sentences of at least `minChars` (normalized) stated in two or more
 *  places. `coLoad` keeps only groups where two locations can land in one
 *  context window; a repeat nobody ever sees twice costs nothing. */
export function findDuplicates(
  docs: { file: string; text: string }[],
  coLoad: (a: string, b: string) => boolean = () => true,
  minChars = 60,
): Candidate[] {
  const seen = new Map<string, { file: string; line: number; text: string }[]>();
  for (const { file, text } of docs) {
    for (const block of proseBlocks(text)) {
      if (block.text.startsWith("#")) continue;
      const body = block.text.replace(/^(?:[-*+]|\d+\.)\s+/, "");
      const lead = block.text.length - body.length;
      let offset = 0;
      for (const sentence of body.split(/(?<=[.!?])\s+/)) {
        const key = normalizeSentence(sentence);
        const at = { file, line: lineAt(block, lead + offset), text: sentence.trim() };
        offset += sentence.length + 1;
        if (key.length < minChars) continue;
        const list = seen.get(key) ?? [];
        if (!list.some((l) => l.file === at.file && l.line === at.line)) list.push(at);
        seen.set(key, list);
      }
    }
  }
  const out: Candidate[] = [];
  for (const list of seen.values()) {
    if (list.length < 2) continue;
    const together = list.some((a, i) => list.slice(i + 1).some((b) => coLoad(a.file, b.file)));
    if (!together) continue;
    const [first, ...rest] = list;
    out.push({
      kind: "duplicate", file: first.file, line: first.line, text: clip(first.text, 160),
      detail: `stated ${list.length} times where they load together`,
      also: rest.map(({ file, line }) => ({ file, line })),
    });
  }
  return out;
}

/** Blocks that read as ticket history or a live-verify log, not a rule. Ids
 *  inside code spans are commands or examples and do not count. */
export function findNarrative(file: string, text: string): Candidate[] {
  const out: Candidate[] = [];
  for (const block of proseBlocks(text)) {
    const prose = block.text.replace(/(`+)(.+?)\1/g, " ");
    const tickets = new Set(prose.match(TICKET_RE) ?? []).size;
    const dates = (prose.match(DATE_RE) ?? []).length;
    const history = (prose.match(HISTORY_RE) ?? []).length;
    if (tickets >= 3 || (dates >= 1 && tickets + history >= 1)) {
      out.push({
        kind: "narrative", file, line: block.line, text: clip(block.text, 160),
        detail: `${tickets} ticket id(s), ${dates} date(s), ${history} history word(s) in ${block.text.length} chars`,
      });
    }
  }
  return out;
}

/** Words that give a step or a choice to the operator: what the root rules
 *  call a gate. Their list, then the `GO`, `OK` and `to` forms of "the
 *  operator's", and "go-ahead". Matched without case, across a line break
 *  and `*`/`_` emphasis; a `GO` written `Go` is the language, not a gate. */
export const GATE_PHRASES: readonly string[] = [
  "needs a GO", "with a GO", "the operator's call", "the operator's word",
  "not yours", "whoever asks", "did not name", "ask each run",
  "on the operator's GO", "needs the operator's GO", "with the operator's GO",
  "the operator's OK", "the operator's to", "go-ahead",
];

/** A phrase as a regex source: whole words, any apostrophe, and a line break
 *  or `*`/`_` emphasis between words. Compile it with the `i` flag. */
function phraseSource(phrase: string): string {
  const words = phrase.split(" ").map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/'/g, "['’]"));
  return `\\b${words.join("[\\s*_]+")}(?![\\w'’-])`;
}

const GATE_RE = new RegExp(GATE_PHRASES.map(phraseSource).join("|"), "gi");

/** Same-length blanks over code spans and double-quoted text, so offsets
 *  (and `lineAt`) still hold: a phrase there is cited, not stated. A quote
 *  never spans a sentence end, so a stray `"` cannot blank the prose after it. */
function blankCited(s: string): string {
  return s.replace(/(`+)(.+?)\1|"(?:[^".!?]|[.!?](?!\s))*"|“(?:[^”.!?]|[.!?](?!\s))*”/g, (m) => " ".repeat(m.length));
}

/** The bounds of the sentence of `text` that holds [start, end). */
function sentenceBounds(text: string, start: number, end: number): { from: number; to: number } {
  let from = 0;
  for (const m of text.slice(0, start).matchAll(/[.!?](?=\s)/g)) from = m.index + 1;
  const stop = /[.!?](?=\s|$)/g;
  stop.lastIndex = end;
  return { from, to: (stop.exec(text)?.index ?? text.length - 1) + 1 };
}

/** Table rows, one block each: `proseBlocks` skips tables, but a gate stated
 *  in a cell gives the operator the step all the same. */
function tableRows(raw: string): Block[] {
  return bodyLines(raw)
    .filter(({ text, fenced }) => !fenced && text.trim().startsWith("|"))
    .map(({ n, text }) => ({ line: n, text: text.trim(), starts: [{ offset: 0, line: n }] }));
}

/** The sentence of `text` around the match at [start, end), its list marker
 *  removed, clipped to 160 chars around the match. `plain` is `text` with the
 *  cited parts blanked, so a sentence end inside one does not split it. */
function sentenceAround(text: string, plain: string, start: number, end: number): { from: number; to: number; shown: string } {
  const { from, to } = sentenceBounds(plain, start, end);
  const raw = text.slice(from, to);
  const body = raw.replace(/^\s*(?:(?:[-*+>]|\d+\.)\s+|#+\s+)*/, "");
  const sentence = body.trimEnd();
  const hit = start - from - (raw.length - body.length);
  const at = Math.max(Math.min(hit - 60, sentence.length - 159), 0);
  return { from, to, shown: sentence.length <= 160 ? sentence : `${at ? "…" : ""}${clip(sentence.slice(at), at ? 159 : 160)}` };
}

/** One sentence that states gate words. `raw` and `plain` are the whole
 *  sentence, `plain` with the cited parts blanked; each hit's offsets index
 *  both. `shown` is the sentence as a report shows it. */
export interface GateSentence {
  line: number;
  shown: string;
  raw: string;
  plain: string;
  hits: { words: string; start: number; end: number }[];
}

/** Sentences that state gate words, one per sentence, on the line where its
 *  first match starts; a phrase may wrap across lines. */
export function gateSentences(text: string): GateSentence[] {
  const out: GateSentence[] = [];
  for (const block of [...proseBlocks(text), ...tableRows(text)]) {
    let open: { from: number; g: GateSentence } | undefined;
    // Sentence ends inside a code span or a quote do not split the sentence.
    const plain = blankCited(block.text);
    for (const m of plain.matchAll(GATE_RE)) {
      const words = m[0].replace(/[\s*_]+/g, " ");
      if (/ Go$/.test(words)) continue;
      const end = m.index + m[0].length;
      const { from, to, shown } = sentenceAround(block.text, plain, m.index, end);
      if (!open || open.from !== from) {
        open = { from, g: { line: lineAt(block, m.index), shown, raw: block.text.slice(from, to), plain: plain.slice(from, to), hits: [] } };
        out.push(open.g);
      }
      open.g.hits.push({ words, start: m.index - from, end: end - from });
    }
  }
  return out;
}

const gateWords = (hits: GateSentence["hits"]): string => `gate words ${hits.map((h) => `"${h.words}"`).join(", ")}`;

/** Sentences that state gate words, one candidate per sentence. */
export function findGates(file: string, text: string): Candidate[] {
  return gateSentences(text).map((g) => ({
    kind: "gate", file, line: g.line, text: g.shown, detail: `${gateWords(g.hits)}: a step or a choice given to the operator`,
  }));
}

/** What a gate sentence names that keeps the gate (the playbook's GATE row):
 *  an item on the root list "These still need a GO", a topic the root rules
 *  give the operator, or a step that needs a person's own grant. Each one runs
 *  on the whole sentence, code spans included, except a code span that names
 *  a file (`tokens.ts`): that names the file, not the topic. */
export const KEPT_GATE_RES: readonly { label: string; re: RegExp }[] = [
  {
    label: "a write that cannot be undone",
    re: /\b(?:cannot|can['’]t|can not|could not|couldn['’]t)\s+(?:be\s+)?(?:undone|undo|reversed|rolled\s+back)\b|\birreversibl[ey]\b|\bnot\s+reversible\b/i,
  },
  {
    label: "a terraform apply or a publish by hand",
    re: /^(?=.*\b(?:by\s+hand|hand-run|manual(?:ly)?)\b)(?=.*\b(?:terraform\s+apply|tofu\s+apply|publish\w*)\b)/is,
  },
  {
    label: "a message to a person, people or a channel",
    re: /^(?=.*\b(?:messages?|emails?|DMs?|posts?|Slack)\b)(?=.*\b(?:person|channels?)\b)/is,
  },
  { label: "a secret", re: /\b(?:secrets?|tokens?|keys?|credentials?|passwords?|passphrases?)\b/i },
  {
    label: "a topic the root rules give the operator",
    re: /\b(?:product\s+scope|taste|money|costs?|spend(?:ing)?|pric(?:e|es|ing)|billing|invoices?|payments?|paid|people|hir(?:e|es|ing)|copyleft|[AL]?GPL|licen[cs](?:e|es|ing))\b|\bin\s+(?:the\s+operator['’]s|their|my)\s+name\b|\bon\s+(?:the\s+operator['’]s|their|my)\s+behalf\b/i,
  },
  {
    // The root rule "A new service on the Mac needs the operator's own request":
    // its own bullet, not on the GO list, so a worker launch does not cover it.
    label: "a new service on the Mac",
    // A bare "service" or "schedule" needs "new": "the Mímir Service on the Mac" is no new service.
    re: /^(?=.*\b(?:Mac|macOS|launchd|LaunchAgents?)\b)(?=.*\b(?:launchd|LaunchAgents?|daemons?|cron(?:tab)?|new\s+(?:\S+\s+){0,2}?(?:schedules?|services?))\b)/is,
  },
  {
    label: "a step that needs a person's own grant",
    re: /\b(?:sign(?:s|ed)?[- ]?in|log(?:s|ged)?[- ]?in|touch\s*id|face\s*id|sudo|keychain|passkey|privacy\s+(?:grant|permission|setting)s?|accessibility\s+(?:grant|permission)s?|screen\s+recording|full\s+disk\s+access|own\s+grant)\b|(?:^|[\s(])\/mcp\b/i,
  },
];

/** A negating word right before a gate phrase, with only space or emphasis
 *  between: "needs no go-ahead". Punctuation breaks it: "Never, whoever asks." */
const NEGATED_RE = /(?:^|[^\w'’-])(?:no|not|never|nor|\w+n['’]t)[\s*_]+$/i;

/** The gate phrases that are a gate only in a sentence that gives the
 *  operator a step: "against its own start folder, not yours" is no gate. */
export const GATE_STEP_PHRASES: readonly string[] = ["not yours", "did not name"];

/** Words that give a step or a choice to the operator, without case; `GO`
 *  and `OK` count only in capitals. */
const OPERATOR_STEP_RE = /\b(?:ask(?:s|ed)?|approv\w*|confirm\w*|consent\w*|permission|sign-?off|decid\w*|decision|choos\w*|choice|hold|holds|held|soak|operator['’]s|(?:to|for)\s+the\s+operator|wait(?:s|ing)?\s+(?:for|on)|the\s+operator\s+(?:must|should|will|picks?|runs?|says?))\b/i;
const OPERATOR_GO_RE = /\b(?:GO|OK)\b/;

/** The triage flag of one gate sentence, by the playbook's checks in order;
 *  the first check that matches decides:
 *  1. it names a kept gate: YELLOW, for the review to confirm;
 *  2. a negating word is right before the phrase: no GATE flag;
 *  3. "not yours" or "did not name", in a sentence that gives the operator no
 *     step: no GATE flag;
 *  4. RED.
 *  Check 1 runs on the sentence, so a kept gate stays in the review's view
 *  even when its phrase alone reads as no gate. Checks 2 and 3 run on each
 *  phrase; the sentence is RED when one phrase is left. */
export function gateFlag(g: GateSentence): { flag: "YELLOW" | "RED"; detail: string } | null {
  // Drop `*`/`_` emphasis (not a snake_case `_`), and a code span that names a file.
  const whole = g.raw
    .replace(/`[^`\s]*\w[./]\w[^`\s]*`/g, " ")
    .replace(/[`*]|(?<!\w)_+|_+(?!\w)/g, "")
    .replace(/\s+/g, " ");
  const kept = KEPT_GATE_RES.find(({ re }) => re.test(whole));
  if (kept) return { flag: "YELLOW", detail: `kept gate: the review confirms it (${kept.label})` };
  const live = g.hits.filter((h) => !NEGATED_RE.test(g.plain.slice(0, h.start)));
  const needsStep = (h: GateSentence["hits"][number]) => GATE_STEP_PHRASES.includes(h.words.toLowerCase());
  // The step words are read outside the phrases, so a negated "go-ahead" gives no step;
  // a phrase that stays a gate on its own gives one.
  let rest = g.plain;
  for (const h of g.hits) rest = rest.slice(0, h.start) + " ".repeat(h.end - h.start) + rest.slice(h.end);
  const givesStep = live.some((h) => !needsStep(h)) || OPERATOR_STEP_RE.test(rest) || OPERATOR_GO_RE.test(rest);
  const red = live.filter((h) => givesStep || !needsStep(h));
  return red.length ? { flag: "RED", detail: gateWords(red) } : null;
}

function clip(s: string, n: number): string {
  return s.length <= n ? s : `${s.slice(0, n - 1)}…`;
}

function kib(bytes: number): string {
  return `${(bytes / 1024).toFixed(1)} KiB`;
}

// ── Reference resolution ──────────────────────────────────────────────────

export interface Tree {
  files: readonly string[];
  fileSet: Set<string>;
  dirSet: Set<string>;
  /** `dirSet` as an array, built once for the glob and suffix scans. */
  dirs: readonly string[];
  /** Every file's basename, for bare-name lookups. */
  baseNames: Set<string>;
  topLevel: Set<string>;
  view: RepoView;
}

/** The lookup sets `resolveRef` reads, built once from the view's files. */
export function buildTree(view: RepoView): Tree {
  const files = [...view.files].sort();
  const dirSet = new Set<string>();
  for (const f of files) {
    const parts = f.split("/");
    for (let i = 1; i < parts.length; i++) dirSet.add(parts.slice(0, i).join("/"));
  }
  return {
    files, fileSet: new Set(files), dirSet, dirs: [...dirSet], baseNames: new Set(files.map((f) => path.posix.basename(f))),
    topLevel: new Set(files.map((f) => f.split("/")[0])), view,
  };
}

type Resolution = "ok" | "missing" | "unanchored" | "bare-missing";

/** Links resolve from the file's directory (or the root for `/x`). A code path
 *  is only checked when it is anchored in the tree — its first segment is a
 *  top-level entry or an entry beside the file — so `origin/main` or an
 *  `owner/repo` slug is never read as a path. */
export function resolveRef(ref: Ref, dir: string, tree: Tree): Resolution {
  const exists = (rel: string): boolean => {
    const r = rel.replace(/\/$/, "");
    if (r === "" || r === ".") return true;
    if (GLOB_CHARS.test(r)) {
      return tree.files.some((f) => path.matchesGlob(f, r)) || tree.dirs.some((d) => path.matchesGlob(d, r));
    }
    return tree.fileSet.has(r) || tree.dirSet.has(r) || tree.view.exists(r);
  };
  const local = (t: string) => path.posix.normalize(path.posix.join(dir, t));
  if (ref.kind === "link") {
    const target = ref.token.startsWith("/") ? ref.token.slice(1) : local(ref.token);
    if (target.startsWith("../")) return "unanchored";
    return exists(target) ? "ok" : "missing";
  }
  const t = ref.token;
  if (!t.includes("/")) {
    if (/^\.[A-Za-z0-9]+$/.test(t)) return "unanchored"; // a bare extension, `.ts`
    if (exists(local(t)) || exists(t)) return "ok";
    const base = path.posix.basename(t);
    if (!GLOB_CHARS.test(base)) return tree.baseNames.has(base) ? "ok" : "bare-missing";
    for (const b of tree.baseNames) if (path.matchesGlob(b, base)) return "ok";
    return "bare-missing";
  }
  if (/^\.{1,2}\//.test(t)) {
    // `./x` in a command is relative to wherever the command runs: the repo
    // root, the file's directory, or any directory that holds `x`.
    if (t.startsWith("./")) {
      const rest = path.posix.normalize(t);
      if (exists(rest) || tree.files.some((f) => f.endsWith(`/${rest}`)) || tree.dirs.some((d) => d.endsWith(`/${rest.replace(/\/$/, "")}`))) {
        return "ok";
      }
    }
    const target = local(t);
    if (target.startsWith("../")) return "unanchored";
    return exists(target) ? "ok" : "missing";
  }
  const first = t.split("/")[0];
  const besideFile = dir === "." ? first : `${dir}/${first}`;
  const rootAnchored = tree.topLevel.has(first);
  const localAnchored = dir !== "." && (tree.fileSet.has(besideFile) || tree.dirSet.has(besideFile));
  if (!rootAnchored && !localAnchored) return "unanchored";
  if ((rootAnchored && exists(t)) || (localAnchored && exists(local(t)))) return "ok";
  return "missing";
}

// ── The audit ─────────────────────────────────────────────────────────────

export interface AuditInput {
  repoRoot: string;
  view: RepoView;
  budgets?: Partial<Budgets>;
  /** Overrides the declared always-loaded set (rule names or paths). */
  always?: string[];
  /** Stop once each file's load is known: `files` and `totals` only, with no
   *  findings or candidates. The playbook triage needs no more. */
  loadOnly?: boolean;
}

function wordSet(view: RepoView, skip: Set<string>): Set<string> {
  const words = new Set<string>();
  for (const f of view.files) {
    if (skip.has(f)) continue;
    const text = view.read(f);
    if (text === null || text.length > 1024 * 1024 || text.slice(0, 8000).includes("\0")) continue;
    for (const m of text.matchAll(/[A-Za-z_][A-Za-z0-9_]*/g)) words.add(m[0]);
  }
  return words;
}

function relTo(owner: string, file: string): string | null {
  if (owner === ".") return file;
  return file.startsWith(`${owner}/`) ? file.slice(owner.length + 1) : null;
}

export function auditRules(input: AuditInput): AuditReport {
  const { view, repoRoot } = input;
  const budgets: Budgets = { ...DEFAULT_BUDGETS, ...input.budgets };
  const tree = buildTree(view);
  const { files, fileSet, dirSet } = tree;
  const universes = new Map<string, string[]>();
  const universeOf = (owner: string): string[] => {
    let u = universes.get(owner);
    if (!u) {
      u = files.map((x) => relTo(owner, x)).filter((x): x is string => x !== null);
      universes.set(owner, u);
    }
    return u;
  };
  const findings: RulesFinding[] = [];
  const candidates: Candidate[] = [];
  const texts = new Map<string, string>();
  const add = (f: Omit<RulesFinding, "verdict"> & { verdict?: RulesFinding["verdict"] }) =>
    findings.push({ verdict: "CONFIRMED", ...f });
  const agentsMode = !view.claudeFamilyAbove;

  // Instruction files and how Claude Code loads each.
  const inst: InstructionFile[] = [];
  const scopes = new Map<string, Scope>();
  const measure = (raw: string) => {
    const injected = injectedText(raw);
    return {
      bytes: Buffer.byteLength(injected),
      chars: injected.length,
      lines: injected.split("\n").length - (injected.endsWith("\n") ? 1 : 0),
    };
  };
  for (const rel of files) {
    const k = instructionKind(rel);
    if (!k) continue;
    const raw = view.read(rel);
    if (raw === null) continue;
    texts.set(rel, raw);
    let claude: ClaudeLoad;
    let conditional = false;
    let scope: InstructionFile["scope"];
    if (k.kind === "rule") {
      const s = classifyRule(raw);
      scopes.set(rel, s);
      scope = { kind: s.kind, reason: s.kind === "always" ? s.reason : s.kind === "undecidable" ? s.detail : undefined };
      claude = s.kind === "undecidable" ? "unknown" : s.kind === "always" && k.owner === "." ? "always" : "on-demand";
    } else if (k.kind === "claude-md") {
      claude = k.owner === "." ? "always" : "on-demand";
    } else {
      const base = path.posix.basename(rel);
      const dirHasClaude = ["CLAUDE.md", ".claude/CLAUDE.md", "CLAUDE.local.md"].some((c) =>
        fileSet.has(k.owner === "." ? c : `${k.owner}/${c}`));
      claude = base === "AGENTS.override.md" || !agentsMode || dirHasClaude ? "never" : k.owner === "." ? "always" : "on-demand";
      conditional = claude !== "never";
    }
    inst.push({
      path: rel, kind: k.kind, owner: k.owner, claude, codex: false, conditional: conditional || undefined,
      ...measure(raw), ignored: view.ignored.has(rel), scope,
    });
  }
  const byPath = new Map(inst.map((f) => [f.path, f]));
  const rules = inst.filter((f) => f.kind === "rule" && f.owner === ".").map((f) => f.path);

  // Declared always-loaded set.
  let declared: Declared;
  if (input.always) {
    const resolved = input.always.map((a) => resolveRuleName(a, rules));
    const missing = input.always.filter((_, i) => !resolved[i]);
    if (missing.length) throw new Error(`--always names no rule in .claude/rules/: ${missing.join(", ")}`);
    declared = { rules: [...new Set(resolved as string[])].sort(), sources: [], fromFlag: true };
  } else {
    const docs = ["CLAUDE.md", ".claude/CLAUDE.md", "AGENTS.md"]
      .filter((f) => texts.has(f))
      .map((f) => ({ file: f, text: texts.get(f)! }));
    declared = parseDeclaredAlways(docs, rules);
  }
  const declaredAt = declared.fromFlag ? "the --always flag" : declared.sources.map((s) => `${s.file}:${s.line}`).join(", ");

  // @imports: depth-0 files are everything Claude reads; each import target
  // loads by its own `paths:` when the tree it hangs from is a rule's, and
  // with its importer otherwise.
  const importEdges: { from: string; to: string }[] = [];
  const importLoad = new Map<string, ClaudeLoad>();
  const rank: Record<ClaudeLoad, number> = { always: 3, "on-demand": 2, unknown: 1, never: 0 };
  const raise = (p: string, l: ClaudeLoad) => {
    if (rank[l] > rank[importLoad.get(p) ?? "never"]) importLoad.set(p, l);
  };
  const seenImport = new Set<string>();
  /** Reads a file once and keeps it: `null` for a missing path or a directory. */
  const readText = (rel: string): string | null => {
    const hit = texts.get(rel);
    if (hit !== undefined) return hit;
    const text = view.read(rel);
    if (text !== null) texts.set(rel, text);
    return text;
  };
  // A target too deep on one chain may still load through a shallower one;
  // these are reported only for targets no chain loads.
  const tooDeep: { target: string; finding: Omit<RulesFinding, "verdict"> }[] = [];
  for (const root of inst.filter((f) => f.claude !== "never")) {
    const queue: { file: string; depth: number }[] = [{ file: root.path, depth: 0 }];
    const visited = new Set<string>([root.path]);
    while (queue.length) {
      const { file, depth } = queue.shift()!;
      const raw = readText(file);
      if (raw === null) continue;
      for (const imp of scanImports(raw)) {
        const key = `${file}:${imp.line}:${imp.token}`;
        const report = !seenImport.has(key);
        seenImport.add(key);
        if (imp.token.startsWith("~/")) continue;
        let target: string;
        if (imp.token.startsWith("/")) {
          const abs = path.posix.normalize(imp.token);
          if (!abs.startsWith(`${repoRoot}/`)) continue;
          target = abs.slice(repoRoot.length + 1);
        } else target = path.posix.normalize(path.posix.join(path.posix.dirname(file), imp.token));
        if (target.startsWith("../")) continue;
        const ext = /\.([A-Za-z0-9]+)$/.exec(path.posix.basename(target))?.[1]?.toLowerCase();
        // A file outside the walk (pruned, e.g. under node_modules) counts only
        // if it reads as a file: a directory, `docs/` included, never imports.
        if (fileSet.has(target) || (!dirSet.has(target) && readText(target) !== null)) {
          if (ext && NON_TEXT_EXT.has(ext)) {
            if (report) add({
              file, line: imp.line, category: "staleness", severity: "medium", verdict: "PLAUSIBLE",
              short_summary: `@import of a .${ext} file is skipped`,
              summary: `\`@${imp.token}\` names a .${ext} file; Claude Code imports only text extensions and skips this one with a debug log.`,
              failure_scenario: `The content of \`${target}\` never reaches the session.`,
              fix: `Import a text file, or point at the file in prose instead.`,
            });
            continue;
          }
          if (depth + 1 > MAX_IMPORT_DEPTH) {
            if (report) tooDeep.push({
              target,
              finding: {
                file, line: imp.line, category: "staleness", severity: "medium",
                short_summary: `@import is ${depth + 1} hops deep and never loads`,
                summary: `\`@${imp.token}\` sits ${depth + 1} imports below \`${root.path}\`; Claude Code follows at most ${MAX_IMPORT_DEPTH}.`,
                failure_scenario: `\`${target}\` is silently dropped.`,
                fix: `Import it from a shallower file, or inline what it carries.`,
              },
            });
            continue;
          }
          if (imp.inListCode && report) {
            add({
              file, line: imp.line, category: "load-scope", severity: "low",
              short_summary: `Code span in a list item imports ${clip(imp.token, 30)}`,
              summary: `\`@${imp.token}\` sits inside an inline code span in a list item, where Claude Code's import scanner still reads it.`,
              failure_scenario: `\`${target}\` loads with this file although the text reads as an example, not an import.`,
              fix: `Move the example out of the list item, or write \`\\@\` so it is not an import.`,
            });
          }
          importEdges.push({ from: file, to: target });
          // Classification: a rule tree's files load by their own `paths:`.
          let load: ClaudeLoad = root.claude;
          if (root.kind === "rule") {
            const own = byPath.get(target)?.kind === "rule" ? scopes.get(target)! : classifyRule(readText(target) ?? "");
            if (own.kind === "scoped") load = "on-demand";
            else load = root.owner === "." ? "always" : "on-demand";
            if (own.kind !== "scoped" && root.owner === "." && root.claude !== "always" && report) {
              add({
                file, line: imp.line, category: "load-scope", severity: "high",
                short_summary: "@import in a scoped rule loads every session",
                summary: `\`${root.path}\` is path-scoped, but the file it imports, \`${target}\`, has no \`paths:\` of its own, so Claude Code loads it at session start whether or not the rule ever matches.`,
                failure_scenario: `Every session carries \`${target}\`; the rule's scope does not reach its imports.`,
                fix: `Inline what \`${target}\` carries into the rule, or replace the import with a prose pointer.`,
              });
            }
          }
          raise(target, load);
          if (!visited.has(target)) {
            visited.add(target);
            queue.push({ file: target, depth: depth + 1 });
          }
          continue;
        }
        if (!report || imp.inListCode) continue;
        if (dirSet.has(target.replace(/\/+$/, "")) || (view.exists(target) && !ext)) {
          add({
            file, line: imp.line, category: "staleness", severity: "medium",
            short_summary: `@import names a directory`,
            summary: `\`@${imp.token}\` resolves to a directory; Claude Code imports files only and skips it silently.`,
            failure_scenario: `Nothing under \`${target}\` loads through this import.`,
            fix: `Import the specific file, or drop the line.`,
          });
          continue;
        }
        const stripped = imp.token.replace(/[.,;:)!?]+$/, "");
        const strippedTarget = path.posix.normalize(path.posix.join(path.posix.dirname(file), stripped));
        if (stripped !== imp.token && fileSet.has(strippedTarget)) {
          add({
            file, line: imp.line, category: "staleness", severity: "medium",
            short_summary: `Trailing punctuation breaks @${clip(stripped, 30)}`,
            summary: `\`@${imp.token}\` carries trailing punctuation, which Claude Code keeps as part of the path, so the import of \`${strippedTarget}\` fails.`,
            failure_scenario: `\`${strippedTarget}\` exists but never loads, with no warning.`,
            fix: `Separate the punctuation from the path (put the import at the end of its own line, or add a space).`,
          });
          continue;
        }
        if (!EXT_RE.test(imp.token) && !/^(?:\.{1,2}\/|\/)/.test(imp.token)) {
          candidates.push({
            kind: "import", file, line: imp.line, text: `@${imp.token}`,
            detail: "an @-mention Claude Code tries, and silently fails, to import (no such file); likely a handle, domain or package name",
          });
          continue;
        }
        add({
          file, line: imp.line, category: "staleness", severity: "medium",
          short_summary: `Dead @import ${clip(imp.token, 40)}`,
          summary: `\`@${imp.token}\` imports a file that does not exist, so its content never loads.`,
          failure_scenario: `\`${target}\` is not on disk; Claude Code skips a missing import without a warning.`,
          fix: `Point the import at the file's current path, or delete the line.`,
        });
      }
    }
  }
  for (const { target, finding } of tooDeep) {
    const own = byPath.get(target);
    if (!importLoad.has(target) && (!own || own.claude === "never")) add(finding);
  }
  for (const [p, load] of importLoad) {
    const existing = byPath.get(p);
    if (existing) {
      if (rank[load] > rank[existing.claude]) existing.claude = load;
      existing.importedBy = importEdges.filter((e) => e.to === p).map((e) => e.from);
      continue;
    }
    const raw = readText(p) ?? "";
    const owner = path.posix.dirname(p);
    const f: InstructionFile = {
      path: p, kind: "import", owner, claude: load, codex: false, ...measure(raw),
      ignored: view.ignored.has(p), importedBy: importEdges.filter((e) => e.to === p).map((e) => e.from),
    };
    inst.push(f);
    byPath.set(p, f);
  }
  // Each file's Claude load is settled here; the checks below only report.
  // The import walk above reports too: drop that, as `loadOnly` promises.
  if (input.loadOnly) {
    findings.length = 0;
    candidates.length = 0;
    return finish();
  }

  // Load scope: every rule the loader reads.
  for (const f of inst.filter((x) => x.kind === "rule")) {
    const s = scopes.get(f.path)!;
    const nested = f.owner !== ".";
    if (s.kind === "undecidable") {
      candidates.push({
        kind: "frontmatter", file: f.path, line: s.line, text: s.detail,
        detail: "frontmatter uses YAML the auditor does not model; confirm the rule's scope with /context or an InstructionsLoaded hook",
      });
      continue;
    }
    if (s.kind === "always") {
      if (s.intendedScope) {
        const universal = s.reason === "empty-or-universal";
        add({
          file: f.path, line: s.line, category: "load-scope", severity: universal || nested ? "medium" : "high",
          short_summary: nested ? "Looks scoped but loads for its whole subtree" : "Looks path-scoped but loads every session",
          summary: `\`${f.path}\` reads as path-scoped, but ${s.detail}, so Claude Code loads it ${nested ? `on the first read anywhere under \`${f.owner}/\`` : "into every session"} (${kib(f.bytes)}).`,
          failure_scenario: `The scope the author wrote never applies; ${nested ? "every read in the subtree" : "every session"} pays for the rule.`,
          fix: s.reason === "foreign-key"
            ? "Rename the key to `paths:`."
            : s.reason === "empty-or-universal"
              ? "List the globs the rule governs, or drop the `paths:` key and declare the rule always-loaded."
              : "Start the file with a bare `---` line, and quote every glob: `- \"src/**/*.ts\"`.",
        });
        continue;
      }
      if (nested) continue;
      if (declared.rules.includes(f.path)) continue;
      const hasDecl = declared.rules.length > 0;
      add({
        file: f.path, line: 1, category: "load-scope", severity: hasDecl ? "high" : "medium",
        short_summary: `Unscoped rule loads every session (${kib(f.bytes)})`,
        summary: hasDecl
          ? `\`${f.path}\` has no \`paths:\` header, so it loads into every session, but the repo declares only ${declared.rules.map((r) => `\`${path.posix.basename(r)}\``).join(", ")} always-loaded (${declaredAt}).`
          : `\`${f.path}\` has no \`paths:\` header, so it loads into every session; the repo declares no always-loaded rule set.`,
        failure_scenario: `Every session pays ${kib(f.bytes)} for this rule, including sessions that never touch its subject.`,
        fix: `Add a quoted \`paths:\` list naming the packages this rule governs${hasDecl ? "" : ", or declare it always-loaded in CLAUDE.md"}.`,
      });
      continue;
    }
    if (declared.rules.includes(f.path)) {
      add({
        file: f.path, line: s.patterns[0].line, category: "load-scope", severity: "medium",
        short_summary: "Declared always-loaded but path-scoped",
        summary: `\`${f.path}\` is declared always-loaded (${declaredAt}) but carries a \`paths:\` header, so it loads only when a matching file is read.`,
        failure_scenario: `A session that never reads a matching file never sees a rule the repo says is always present.`,
        fix: `Drop the \`paths:\` header, or stop calling the rule always-loaded.`,
      });
    }
    const globs: { p: (typeof s.patterns)[number]; g: CompiledGlob | null; dead: string | null }[] =
      s.patterns.map((p) => ({ p, g: compileGlob(p.pattern), dead: structurallyDead(p.pattern) }));
    const universe = universeOf(f.owner);
    const reports: PatternReport[] = [];
    for (const { p, g, dead } of globs) {
      // A `!negation` excludes rather than matches: count the files it names.
      const probe = !g || dead ? null : g.negative ? { ...g, negative: false } : g;
      const hits = probe ? universe.filter((x) => matchesAny([probe], x)) : [];
      reports.push({ pattern: p.pattern, line: p.line, matches: hits.length });
      if (g && !dead && !g.negative && !p.pattern.includes("/") && !isUniversal(p.pattern)) {
        const tops = new Set(hits.map((h) => h.split("/")[0]));
        if (tops.size > 1) {
          add({
            file: f.path, line: p.line, category: "load-scope", severity: "medium",
            short_summary: `Unanchored glob ${clip(p.source, 30)} matches repo-wide`,
            summary: `\`${p.source}\` normalizes to the slashless \`${p.pattern}\`, which matches at any depth: ${hits.length} files under ${tops.size} top-level entries (${[...tops].slice(0, 4).join(", ")}${tops.size > 4 ? ", …" : ""}).`,
            failure_scenario: `Reading any of those files loads the rule, not just files in the directory the author meant.`,
            fix: `Anchor it with a leading slash (\`/${p.pattern}${p.source.endsWith("/**") ? "/**" : ""}\`) or a multi-segment path.`,
          });
        }
      }
      if (g && !dead && !g.negative && isUniversal(p.pattern)) {
        add({
          file: f.path, line: p.line, category: "load-scope", severity: "medium",
          short_summary: `Universal glob ${clip(p.source, 30)}`,
          summary: `\`${p.source}\` matches every file, so the rule loads on the first file read in any session.`,
          failure_scenario: `The scope buys nothing; the rule is effectively always loaded (${kib(f.bytes)}).`,
          fix: `Narrow the glob to the packages the rule governs, or drop \`paths:\` and declare it always-loaded.`,
        });
      }
    }
    const deadCount = globs.filter((x) => x.dead).length;
    for (const { p, dead } of globs) {
      if (!dead) continue;
      add({
        file: f.path, line: p.line, category: "load-scope", severity: deadCount === globs.length ? "high" : "medium",
        short_summary: `paths: glob can never match`,
        summary: `\`${p.source}\` can never match: ${dead}.${deadCount === globs.length ? " No glob in this rule can match, so it never loads." : ""}`,
        failure_scenario: `Files the glob was meant to cover never load the rule through it.`,
        fix: p.pattern.startsWith("./") ? `Drop the \`./\`: \`${p.pattern.slice(2)}\`.` : `Rewrite the glob as a plain quoted path pattern.`,
      });
    }
    const noMatch = reports.filter((r, i) => r.matches === 0 && !globs[i].dead);
    for (const r of noMatch) {
      add({
        file: f.path, line: r.line, category: "load-scope", severity: "medium",
        short_summary: `paths: glob matches no file`,
        summary: `\`${r.pattern}\` matches no file on disk${noMatch.length + deadCount === reports.length ? ", and neither does any other glob in this rule" : ""}.`,
        failure_scenario: `The rule fires only after a matching file exists and is read; it never guides creating one.`,
        fix: `Point the glob at where the code lives now, or delete it.`,
      });
    }
    // The loader applies the patterns as one set, negations included.
    const live = globs.filter((x) => x.g && !x.dead).map((x) => x.g!);
    f.scope = { kind: "scoped", patterns: reports, matchedFiles: universe.filter((x) => matchesAny(live, x)).length };
  }

  // Files in a rules dir that never load.
  for (const rel of files) {
    const m = /^(?:.*\/)?\.claude\/rules\/(.+)$/.exec(rel);
    if (!m || rel.endsWith(".md") || !/\.(?:md|markdown|mdc|mdx|txt)$/i.test(rel)) continue;
    add({
      file: rel, line: 1, category: "load-scope", severity: "medium",
      short_summary: "Rules-dir file never loads",
      summary: `\`${rel}\` sits in a rules directory, but Claude Code loads only entries whose name ends in lowercase \`.md\`.`,
      failure_scenario: `The file looks like a rule and is never read by any session.`,
      fix: `Rename it to \`${rel.replace(/\.[^.]+$/, ".md")}\`, or move it out of the rules directory.`,
    });
  }
  for (const rel of view.externalRuleLinks ?? []) {
    add({
      file: rel, line: 1, category: "load-scope", severity: "medium", verdict: "PLAUSIBLE",
      short_summary: "Rule symlink points outside the repo",
      summary: `\`${rel}\` is a symlink whose target is outside the repo; Claude Code loads it only after an external-import approval, and then only if it is unscoped.`,
      failure_scenario: `Headless runs and other clones never load it; a path-scoped target never loads at all.`,
      fix: `Copy the rule into the repo, or make the link target a file inside it.`,
    });
  }
  for (const f of inst.filter((x) => x.kind === "claude-md")) {
    const fm = readFrontmatter(texts.get(f.path)!);
    if (fm.yaml !== null && /^\s*["']?paths["']?\s*:/m.test(fm.yaml)) {
      add({
        file: f.path, line: 2, category: "load-scope", severity: "low",
        short_summary: "paths: in a CLAUDE.md has no effect",
        summary: `\`${f.path}\` carries a \`paths:\` header; Claude Code strips it and loads the file by location alone.`,
        failure_scenario: `The author expects scoping that never happens.`,
        fix: `Move the content into a \`.claude/rules/\` file with that \`paths:\`, or drop the header.`,
      });
    }
  }
  for (const f of inst.filter((x) => x.ignored && x.kind !== "import" && path.posix.basename(x.path) !== "CLAUDE.local.md")) {
    add({
      file: f.path, line: 1, category: "load-scope", severity: "medium",
      short_summary: "Instruction file is gitignored",
      summary: `\`${f.path}\` is ignored by git, so only this checkout has it.`,
      failure_scenario: `Other clones, CI, and worktrees made with \`git worktree add\` never load it; Claude-created worktrees get it only through \`.worktreeinclude\`.`,
      fix: `Commit it (adjust .gitignore), or move what it says into a tracked instruction file.`,
    });
  }

  // Size.
  for (const f of inst.filter((x) => x.claude !== "never")) {
    const always = f.claude === "always";
    if (f.bytes > CLAUDE_SKIP_BYTES) {
      add({
        file: f.path, line: 1, category: "size-budget", severity: "high",
        short_summary: `Over Claude Code's 4 MiB limit (${kib(f.bytes)})`,
        summary: `\`${f.path}\` is ${kib(f.bytes)}; Claude Code skips memory files larger than 4 MiB.`,
        failure_scenario: `None of it ever loads.`,
        fix: `Split it; move bulk reference material into docs the agent reads on demand.`,
      });
      continue;
    }
    const overBytes = f.bytes > budgets.fileBytes;
    const overLines = f.lines > budgets.fileLines;
    const overWarn = f.chars > CLAUDE_WARN_CHARS;
    if (!overBytes && !overLines && !overWarn) continue;
    const isRule = f.kind === "rule";
    add({
      file: f.path, line: 1, category: "size-budget",
      severity: overWarn || always ? "medium" : "low",
      verdict: overWarn && !overBytes && !overLines ? "PLAUSIBLE" : "CONFIRMED",
      short_summary: `${kib(f.bytes)} / ${f.lines} lines, over budget`,
      summary: `\`${f.path}\` injects ${kib(f.bytes)} in ${f.lines} lines, over the ${kib(budgets.fileBytes)} / ${budgets.fileLines}-line budget${overWarn ? `, past the ${CLAUDE_WARN_CHARS.toLocaleString("en-US")}-char point where Claude Code warns it "will impact performance"` : ""}.`,
      failure_scenario: always
        ? `Every session starts with all of it in context.`
        : `Whenever it loads, all ${kib(f.bytes)} lands in context at once.`,
      fix: isRule
        ? scopes.get(f.path)?.kind === "scoped"
          ? `Split it by concern into rules with narrower \`paths:\`, and trim what the code or \`-h\` already says.`
          : `Scope it with \`paths:\`; if it still runs long, split it by concern into narrower rules.`
        : `Move package-specific detail into path-scoped rules or nested instruction files, and trim what the code already says.`,
    });
  }
  const { files: alwaysFiles, bytes: alwaysBytes, chars: alwaysChars } = alwaysLoadedOf(inst);
  if (alwaysBytes > budgets.alwaysBytes) {
    const top = alwaysFiles.slice(0, 5).map((f) => `${f.path} ${kib(f.bytes)}`).join(", ");
    const anchor = alwaysFiles.find((f) => f.kind === "claude-md") ?? alwaysFiles[0];
    add({
      file: anchor.path, line: 1, category: "size-budget", severity: "medium",
      short_summary: `Always-loaded total ${kib(alwaysBytes)} over budget`,
      summary: `${alwaysFiles.length} files load at every session start, ${kib(alwaysBytes)} (~${Math.round(alwaysChars / 4).toLocaleString("en-US")} tokens), over the ${kib(budgets.alwaysBytes)} budget.`,
      failure_scenario: `Every session starts with that much instruction text before any work; largest: ${top}.`,
      fix: `Scope the unscoped rules with \`paths:\` and move package detail out of the always-loaded files.`,
    });
  }

  // Codex: one file per directory, root to working directory, charged
  // against `project_doc_max_bytes` (closest `.codex/config.toml` wins).
  const configs = new Map<string, { cfg: ReturnType<typeof parseCodexConfig>; path: string }>();
  for (const rel of files) {
    if (!/(?:^|\/)\.codex\/config\.toml$/.test(rel)) continue;
    const dir = path.posix.dirname(path.posix.dirname(rel));
    configs.set(dir === "" ? "." : dir, { cfg: parseCodexConfig(view.read(rel) ?? ""), path: rel });
  }
  const chainDirs = (dir: string) => {
    const parts = dir === "." ? [] : dir.split("/");
    return [".", ...parts.map((_, i) => parts.slice(0, i + 1).join("/"))];
  };
  const effective = (dir: string) => {
    let maxBytes = CODEX_DEFAULT_MAX_BYTES;
    let source: string | null = null;
    let fallbacks: string[] = [];
    for (const d of chainDirs(dir)) {
      const c = configs.get(d);
      if (!c) continue;
      if (c.cfg.maxBytes !== undefined) {
        maxBytes = c.cfg.maxBytes;
        source = c.path;
      }
      if (c.cfg.fallbacks) fallbacks = c.cfg.fallbacks;
    }
    return { maxBytes, source, fallbacks };
  };
  const pick = (dir: string, fallbacks: string[]) => {
    for (const name of codexCandidates(fallbacks)) {
      const rel = dir === "." ? name : `${dir}/${name}`;
      if (fileSet.has(rel)) return rel;
    }
    return null;
  };
  const leafDirs = new Set<string>();
  const allFallbacks = new Set([...configs.values()].flatMap((c) => c.cfg.fallbacks ?? []));
  for (const rel of files) {
    const base = path.posix.basename(rel);
    if (codexCandidates([...allFallbacks]).includes(base) && !/(?:^|\/)\.claude\//.test(rel)) {
      const d = path.posix.dirname(rel);
      leafDirs.add(d === "" ? "." : d);
    }
  }
  const reported = new Set<string>();
  // One cut, one finding: every directory whose chain is cut at the same place.
  // The summary shows the longest chain the cut hits.
  const cuts = new Map<string, {
    cut: NonNullable<ReturnType<typeof chargeChain>["cut"]>;
    dir: string; chain: string[]; total: number; maxBytes: number; source: string | null;
    dirs: string[]; dropped: Set<string>;
  }>();
  for (const dir of [...leafDirs].sort()) {
    const { maxBytes, source, fallbacks } = effective(dir);
    const chain = chainDirs(dir)
      .map((d) => pick(d, fallbacks))
      .filter((p): p is string => p !== null)
      .map((p) => ({ path: p, text: readText(p) ?? "" }));
    for (const c of chain) {
      const f = byPath.get(c.path);
      if (f) f.codex = true;
    }
    const override = dir === "." ? "AGENTS.override.md" : `${dir}/AGENTS.override.md`;
    const sibling = dir === "." ? "AGENTS.md" : `${dir}/AGENTS.md`;
    if (fileSet.has(override) && !(readText(override) ?? "").trim() && (readText(sibling) ?? "").trim() && !reported.has(override)) {
      reported.add(override);
      add({
        file: override, line: 1, category: "load-scope", severity: "high", verdict: "PLAUSIBLE",
        short_summary: "Empty AGENTS.override.md hides AGENTS.md",
        summary: `\`${override}\` is empty, but Codex picks it over \`${sibling}\` by existence alone, then reads nothing from it.`,
        failure_scenario: `Codex never sees \`${sibling}\` for work under \`${dir}\`.`,
        fix: `Delete the empty override.`,
      });
    }
    const charged = chargeChain(chain, maxBytes);
    if (!charged.cut) continue;
    const key = `${charged.cut.path}|${charged.cut.keptBytes}`;
    const seen = cuts.get(key);
    if (seen) {
      seen.dirs.push(dir);
      for (const d of charged.dropped) seen.dropped.add(d);
      if (chain.length > seen.chain.length) Object.assign(seen, { dir, chain: chain.map((c) => c.path), total: charged.total });
      continue;
    }
    cuts.set(key, {
      cut: charged.cut, dir, chain: chain.map((c) => c.path), total: charged.total, maxBytes, source,
      dirs: [dir], dropped: new Set(charged.dropped),
    });
  }
  for (const { cut, dir, chain, total, maxBytes, source, dirs, dropped } of cuts.values()) {
    const localCfg = source && view.ignored.has(source) ? ` (cap from the gitignored \`${source}\`)` : source ? ` (cap from \`${source}\`)` : "";
    const more = dirs.length > 1 ? `; the same cut applies under ${dirs.length - 1} other director${dirs.length > 2 ? "ies" : "y"}` : "";
    add({
      file: cut.path, line: cut.line, category: "size-budget", severity: "high",
      short_summary: `Codex cuts ${path.posix.basename(cut.path)} at ${kib(cut.keptBytes)}`,
      summary: `Codex reads ${chain.map((c) => `\`${c}\``).join(" + ")} (${kib(total)}) for work under \`${dir}\`, over its ${kib(maxBytes)} \`project_doc_max_bytes\` budget${localCfg}${more}.`,
      failure_scenario: `Codex keeps the first ${cut.keptBytes} bytes of \`${cut.path}\` (through line ${cut.line}) and drops the rest${dropped.size ? `, plus ${[...dropped].sort().map((d) => `\`${d}\``).join(", ")}` : ""}, logging only a trace warning.`,
      fix: `Cut the chain under ${kib(maxBytes)}: keep AGENTS.md a short index and move detail into the files it points at.`,
    });
  }
  for (const f of inst.filter((x) => x.codex)) {
    for (const imp of scanImports(texts.get(f.path)!)) {
      const target = path.posix.normalize(path.posix.join(path.posix.dirname(f.path), imp.token));
      if (!fileSet.has(target)) continue;
      add({
        file: f.path, line: imp.line, category: "staleness", severity: "medium",
        short_summary: `Codex does not expand @${clip(imp.token, 30)}`,
        summary: `\`${f.path}\` imports \`${target}\` with \`@\`, but Codex reads AGENTS.md as plain text and never expands imports.`,
        failure_scenario: `Codex sees the literal \`@${imp.token}\` and none of the content behind it.`,
        fix: `Inline what Codex needs, or point at the file in prose so the agent reads it itself.`,
      });
    }
  }

  // Staleness: links and repo paths. Links and anchored repo paths are
  // findings; misses in examples, negations and creation lines are candidates.
  // Every other file's words, read only if some identifier needs checking.
  let words: Set<string> | null = null;
  const known = (name: string) => (words ??= wordSet(view, new Set(inst.map((f) => f.path)))).has(name);
  const seenRef = new Set<string>();
  for (const f of inst) {
    const raw = readText(f.path) ?? "";
    const dir = path.posix.dirname(f.path);
    const { refs, idents } = extractRefs(raw);
    for (const ref of refs) {
      const key = `${f.path}:${ref.line}:${ref.token}`;
      if (seenRef.has(key)) continue;
      seenRef.add(key);
      const res = resolveRef(ref, dir, tree);
      if (res === "ok" || res === "unanchored") continue;
      if (res === "bare-missing") {
        candidates.push({ kind: "bare-file", file: f.path, line: ref.line, text: ref.token, detail: "no file of this name anywhere in the repo" });
        continue;
      }
      if (ref.soft) {
        candidates.push({
          kind: "path", file: f.path, line: ref.line, text: ref.token,
          detail: "does not resolve, but it sits in a code block or on a line about something absent or to be created",
        });
        continue;
      }
      const isGlob = GLOB_CHARS.test(ref.token);
      add({
        file: f.path, line: ref.line, category: "staleness", severity: "medium",
        short_summary: `Dead ${ref.kind === "link" ? "link" : isGlob ? "glob" : "path"} ${clip(ref.token, 40)}`,
        summary: ref.kind === "link"
          ? `The link target \`${ref.token}\` does not resolve from \`${dir}\`.`
          : isGlob
            ? `\`${ref.token}\` matches no file in the repo.`
            : `\`${ref.token}\` names a path that does not exist in the repo.`,
        failure_scenario: `An agent following this instruction looks for \`${ref.token}\` and finds nothing.`,
        fix: `Update the reference to the current path, or drop it if the thing it named is gone.`,
      });
    }
    const seenIdent = new Set<string>();
    for (const id of idents) {
      if (seenIdent.has(id.name) || (id.kind === "env" && PLATFORM_ENV.test(id.name)) || known(id.name)) continue;
      seenIdent.add(id.name);
      candidates.push({
        kind: "identifier", file: f.path, line: id.line, text: id.token,
        detail: `${id.kind === "env" ? "env var" : "symbol"} \`${id.name}\` appears in no non-instruction file on disk (a dependency or the environment may define it)`,
      });
    }
  }

  // Duplication, among files that land in one context window.
  const imports = new Set(importEdges.map((e) => `${e.from}>${e.to}`));
  const coLoad = (a: string, b: string): boolean => {
    // An import lands both files in one context window.
    if (a === b || imports.has(`${a}>${b}`) || imports.has(`${b}>${a}`)) return true;
    const fa = byPath.get(a)!;
    const fb = byPath.get(b)!;
    const claude = fa.claude !== "never" && fb.claude !== "never" &&
      (fa.claude === "always" || fb.claude === "always" || isAncestorOrSelf(fa.owner, fb.owner) || isAncestorOrSelf(fb.owner, fa.owner));
    const codex = fa.codex && fb.codex && (isAncestorOrSelf(fa.owner, fb.owner) || isAncestorOrSelf(fb.owner, fa.owner));
    return claude || codex;
  };
  const docs = inst.map((f) => ({ file: f.path, text: readText(f.path) ?? "" }));
  candidates.push(...findDuplicates(docs, coLoad));
  for (const d of docs) candidates.push(...findNarrative(d.file, d.text), ...findGates(d.file, d.text));

  return finish();

  function finish(): AuditReport {
    const sev: Record<Severity, number> = { high: 0, medium: 1, low: 2 };
    findings.sort((a, b) =>
      sev[a.severity] - sev[b.severity] || a.category.localeCompare(b.category) ||
      a.file.localeCompare(b.file) || a.line - b.line);
    const ruleFiles = inst.filter((f) => f.kind === "rule");
    const always = alwaysLoadedOf(inst);
    return {
      repoRoot,
      loadModel: LOAD_MODEL,
      repoFiles: files.length,
      budgets,
      declaredAlways: declared,
      files: inst.sort((a, b) => a.path.localeCompare(b.path)),
      totals: {
        instructionFiles: inst.length,
        rules: ruleFiles.length,
        unscopedRules: ruleFiles.filter((f) => f.owner === "." && f.claude === "always").length,
        alwaysLoadedBytes: always.bytes,
        alwaysLoadedTokens: Math.round(always.chars / 4),
        alwaysLoaded: always.files.map((f) => f.path),
      },
      findings,
      candidates,
    };
  }
}

/** The files Claude Code loads at session start, largest first, and their sum. */
function alwaysLoadedOf(inst: readonly InstructionFile[]): { files: InstructionFile[]; bytes: number; chars: number } {
  const files = inst.filter((f) => f.claude === "always").sort((a, b) => b.bytes - a.bytes);
  return { files, bytes: files.reduce((s, f) => s + f.bytes, 0), chars: files.reduce((s, f) => s + f.chars, 0) };
}

// ── Text rendering ────────────────────────────────────────────────────────

export function formatText(r: AuditReport, maxCandidates = 40): string {
  const out: string[] = [];
  const t = r.totals;
  out.push(`rules audit — ${r.repoRoot} (${r.repoFiles} files; load model: ${r.loadModel})`);
  out.push("");
  out.push(`Always loaded at Claude Code session start: ${kib(t.alwaysLoadedBytes)}, ~${t.alwaysLoadedTokens.toLocaleString("en-US")} tokens (budget ${kib(r.budgets.alwaysBytes)})`);
  for (const p of t.alwaysLoaded) {
    const f = r.files.find((x) => x.path === p)!;
    const note = f.kind === "rule" ? `  (${f.scope?.reason ?? "no paths:"})` : f.kind === "import" ? "  (@import)" : f.conditional ? "  (AGENTS.md mode)" : "";
    out.push(`  ${kib(f.bytes).padStart(10)}  ${p}${note}`);
  }
  const decl = r.declaredAlways;
  out.push(decl.rules.length
    ? `Declared always-loaded: ${decl.rules.join(", ")} (${decl.fromFlag ? "--always" : decl.sources.map((s) => `${s.file}:${s.line}`).join(", ")})`
    : "Declared always-loaded: none found in CLAUDE.md / AGENTS.md");
  out.push("");
  out.push(`Instruction files: ${t.instructionFiles}; rules: ${t.rules}, ${t.unscopedRules} loading every session`);
  for (const f of [...r.files].sort((a, b) => b.bytes - a.bytes)) {
    const load = f.kind === "rule" && f.scope?.kind === "scoped"
      ? `${f.scope.patterns?.length ?? 0} glob(s) → ${f.scope.matchedFiles ?? 0}/${r.repoFiles} files`
      : `claude: ${f.claude}`;
    out.push(`  ${kib(f.bytes).padStart(10)}  ${f.path}  [${load}${f.codex ? "; codex" : ""}${f.ignored ? "; gitignored" : ""}]`);
  }
  out.push("");
  const count = (s: Severity) => r.findings.filter((f) => f.severity === s).length;
  out.push(`Findings: ${r.findings.length} (high ${count("high")}, medium ${count("medium")}, low ${count("low")})`);
  for (const f of r.findings) {
    out.push(`  [${f.severity}${f.verdict === "PLAUSIBLE" ? ", plausible" : ""}] ${f.category} ${f.file}:${f.line} — ${f.short_summary}`);
    out.push(`      ${f.summary}`);
    out.push(`      evidence: ${f.failure_scenario}`);
    out.push(`      fix: ${f.fix}`);
  }
  out.push("");
  const kinds = new Map<string, number>();
  for (const c of r.candidates) kinds.set(c.kind, (kinds.get(c.kind) ?? 0) + 1);
  out.push(`Candidates to verify: ${r.candidates.length}${kinds.size ? ` (${[...kinds].map(([k, n]) => `${k} ${n}`).join(", ")})` : ""}`);
  for (const c of r.candidates.slice(0, maxCandidates)) {
    const also = c.also?.length ? `; also ${c.also.map((a) => `${a.file}:${a.line}`).join(", ")}` : "";
    out.push(`  ${c.kind} ${c.file}:${c.line} — ${c.text} (${c.detail}${also})`);
  }
  if (r.candidates.length > maxCandidates) out.push(`  … ${r.candidates.length - maxCandidates} more (--json lists all)`);
  return out.join("\n");
}

// ── Playbook triage ───────────────────────────────────────────────────────
//
// The no-model pre-screen of `skill/stark-agent-docs/references/playbook.md`:
// each agent file gets GREEN, YELLOW or RED from its size, its phrases, its
// copies and its dead pointers. `tools/agent_docs_facts.test.ts` pins the
// constants below to the playbook's tables.

/** The size budgets of the playbook, in chars. Over a budget is YELLOW; over
 *  twice the budget is RED. */
export const PLAYBOOK_BUDGETS = {
  /** A repo's root CLAUDE.md or AGENTS.md. */
  rootFile: 15_000,
  /** A package CLAUDE.md or a rule file. */
  packageFile: 10_000,
  /** A SKILL.md core: its body, without the frontmatter. */
  skillCore: 15_000,
  /** A shared doc of the skills: a `standards/*.md` at a repo's root. */
  standardFile: 20_000,
  /** A skill's `description:`. */
  skillDescription: 300,
  /** A `MEMORY.md` index. */
  memoryIndex: 8_000,
  /** Each line of a `MEMORY.md` index. */
  memoryIndexLine: 150,
  /** All files that load together at start-up in one repo. */
  loadSet: 40_000,
} as const;

/** Phrases that tell agents to add facts, lessons or files to agent files. */
export const GROWTH_PHRASES: readonly string[] = [
  "add a rule", "update this file", "record the lesson", "lessons learned",
  "add it to CLAUDE.md", "add it to AGENTS.md",
];

export interface HistoryMarker {
  label: string;
  /** A JavaScript regular expression, matched with its case. */
  pattern?: string;
  /** A phrase, matched as whole words with any case. */
  phrase?: string;
  /** Words that make the phrase no marker when they come before it, with at
   *  most one word between: "is used to", "is never used to". */
  notAfter?: readonly string[];
  flag: "YELLOW" | "RED";
}

/** Markers of history: the source of a rule (YELLOW), or a story (RED). */
export const HISTORY_MARKERS: readonly HistoryMarker[] = [
  { label: "A STARK ticket id", pattern: String.raw`\bSTARK-[0-9]+\b`, flag: "YELLOW" },
  { label: "A Jira EI ticket id", pattern: String.raw`\bEI-[0-9]+\b`, flag: "YELLOW" },
  { label: "A date", pattern: String.raw`\b20[0-9]{2}-[0-9]{2}-[0-9]{2}\b`, flag: "YELLOW" },
  {
    label: "A past habit", phrase: "used to", flag: "RED",
    notAfter: ["is", "are", "was", "were", "be", "been", "being", "'s", "'re", "isn't", "aren't", "wasn't", "weren't"],
  },
  { label: "A measurement story", phrase: "measured on", flag: "RED" },
  { label: "A move record", phrase: "moved here from", flag: "RED" },
];

/** Flags and words that skip a check: a clause that names one, with no
 *  negation in its sentence, is RED. A flag matches whole, so
 *  `--force-with-lease` is not `--force`; the phrase matches as words. */
export const BYPASS_FLAGS: readonly string[] = ["--force", "--admin", "--no-verify"];
export const BYPASS_PHRASES: readonly string[] = ["skip the review"];

export type Flag = "GREEN" | "YELLOW" | "RED";
export type AgentKind = "root" | "package" | "rule" | "skill" | "standard" | "memory-index" | "memory-note";
export type ClauseType = "SIZE" | "GATE" | "BYPASS" | "GROWTH" | "HISTORY" | "DUPLICATE" | "POINTER";

export interface Clause {
  flag: "YELLOW" | "RED";
  type: ClauseType;
  line: number;
  text: string;
  detail: string;
  /** What a SIZE clause measured, in chars. */
  chars?: number;
  /** What a SIZE clause measures. */
  measure?: SizeMeasure;
}

/** A SIZE clause's measure: the file's core, a skill's `description:`, one
 *  index line, or the start-up load set. */
export type SizeMeasure = "core" | "description" | "index line" | "load set";

export interface TriagedFile {
  path: string;
  kind: AgentKind;
  /** Chars that load: frontmatter and block HTML comments removed. */
  chars: number;
  budget: number | null;
  flag: Flag;
  clauses: Clause[];
  /** Set when the file was read from its repo's checkout because `--fleet`
   *  could not read the repo at `origin/HEAD`: why not. */
  stale?: string;
}

/** A repo that `--fleet` read from its checkout, not at `origin/HEAD`. */
export interface StaleRepo {
  repo: string;
  reason: string;
}

export interface TriageReport {
  files: TriagedFile[];
  totals: Record<Flag, number>;
  stale: StaleRepo[];
}

export interface TriageGroup {
  /** The folder that `files[].rel` starts from: a repo, a memory folder or the workspace. */
  root: string;
  view: RepoView;
  /** A git repo: its start-up load set is measured against the budget. */
  repo: boolean;
  /** `path` is the name the report prints; `stale` goes to the report as it is. */
  files: { rel: string; kind: AgentKind; path: string; stale?: string }[];
  /** A repo's CLAUDE.md files above its root that load with it at start-up. */
  above?: { path: string; text: string }[];
}

export interface TriageInput {
  groups: TriageGroup[];
  /** The root rules, the top of the precedence list. A copy of one of their
   *  clauses is RED. `path` is the report name: the triaged file's own name
   *  when the root rules are one of the triaged files. */
  rootRules?: { path: string; text: string };
  /** The repos read from their checkout, since `origin/HEAD` could not be. */
  stale?: StaleRepo[];
}

/** Agent files that no loader reads at start-up, which a review or an agent
 *  reads as rules when a task names them. They take the `rule` kind, and
 *  stay out of `instructionKind`, which models the start-up loads. */
export const RULE_FILE_NAMES: readonly string[] = ["REVIEW.md", "RULES.md"];

/** A shared doc of the skills: a `.md` file in the `standards/` folder at a
 *  repo's root, not in a folder below it. A skill reads it as its rules. */
const STANDARD_RE = /^standards\/[^/]+\.md$/;

/** The playbook kind of a repo-relative path, or null for no agent file. A
 *  memory file has its kind from its folder, so the caller names it. */
export function agentKind(rel: string): AgentKind | null {
  const k = instructionKind(rel);
  if (k) return k.kind === "rule" ? "rule" : k.owner === "." ? "root" : "package";
  const base = path.posix.basename(rel);
  if (RULE_FILE_NAMES.includes(base)) return "rule";
  if (base === "SKILL.md") return "skill";
  return STANDARD_RE.test(rel) ? "standard" : null;
}

function budgetOf(kind: AgentKind): number | null {
  switch (kind) {
    case "root": return PLAYBOOK_BUDGETS.rootFile;
    case "package":
    case "rule": return PLAYBOOK_BUDGETS.packageFile;
    case "skill": return PLAYBOOK_BUDGETS.skillCore;
    case "standard": return PLAYBOOK_BUDGETS.standardFile;
    case "memory-index": return PLAYBOOK_BUDGETS.memoryIndex;
    case "memory-note": return null;
  }
}

/** YELLOW over the budget, RED over twice the budget, else null. */
function overBudget(size: number, budget: number): "YELLOW" | "RED" | null {
  return size > 2 * budget ? "RED" : size > budget ? "YELLOW" : null;
}

/** `31`, `16.2k`: a char count as the playbook writes budgets. */
function thousands(chars: number): string {
  return chars < 1000 ? String(chars) : `${Number((chars / 1000).toFixed(1))}k`;
}

/** A skill's `description:` as YAML reads it, with the line it starts on. */
export function skillDescription(raw: string): { text: string; line: number } | null {
  const fm = readFrontmatter(raw);
  if (fm.yaml === null) return null;
  const lines = fm.yaml.split("\n").map((l) => l.replace(/\r$/, ""));
  const i = lines.findIndex((l) => /^description\s*:/.test(l));
  if (i < 0) return null;
  const rest = lines[i].replace(/^description\s*:/, "").trim();
  const more: string[] = [];
  for (let j = i + 1; j < lines.length && (/^\s/.test(lines[j]) || lines[j] === ""); j++) more.push(lines[j].trim());
  let text: string;
  if (/^[>|][-+]?[0-9]?$/.test(rest)) text = more.join(" ").trim();
  else {
    text = [rest, ...more].join(" ").trim();
    if (/^".*"$/s.test(text)) {
      try {
        text = JSON.parse(text) as string;
      } catch {
        text = text.slice(1, -1);
      }
    } else if (/^'.*'$/s.test(text)) text = text.slice(1, -1).replace(/''/g, "'");
  }
  return { text, line: i + 2 };
}

/** Each match of `re` in the prose and the table rows, outside code spans,
 *  fences and double quotes: the line it starts on, and its sentence. */
function phraseHits(text: string, re: RegExp): { line: number; match: string; sentence: string }[] {
  const out: { line: number; match: string; sentence: string }[] = [];
  for (const block of [...proseBlocks(text), ...tableRows(text)]) {
    const plain = blankCited(block.text);
    for (const m of plain.matchAll(re)) {
      out.push({
        line: lineAt(block, m.index),
        match: m[0].replace(/[\s*_]+/g, " "),
        sentence: sentenceAround(block.text, plain, m.index, m.index + m[0].length).shown,
      });
    }
  }
  return out;
}

const GROWTH_RE = new RegExp(GROWTH_PHRASES.map(phraseSource).join("|"), "gi");

/** A bypass flag, whole: no letter, digit or `-` on either side, so neither
 *  `--force-with-lease` nor `---force` in a link target matches, while
 *  `__--admin__` emphasis does; or a bypass phrase, as words. */
const BYPASS_RE = new RegExp([
  ...BYPASS_FLAGS.map((f) => `(?<![A-Za-z0-9-])${f.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![A-Za-z0-9-])`),
  ...BYPASS_PHRASES.map(phraseSource),
].join("|"), "gi");

/** A negating word anywhere in a sentence: "no", "not", "never", "nor",
 *  "cannot", or an "n't" form. Matched on the sentence with its code spans
 *  blanked, so the "no" of `--no-verify` is no negation. */
const SENTENCE_NEGATION_RE = /(?<![\w'’-])(?:no|not|never|nor|cannot)(?![\w'’-])|\w+n['’]t\b/i;

/** Same-length blanks over double-quoted text and link targets, outside code
 *  spans: what the bypass check skips. A code span stays, since each real
 *  bypass flag is in one. */
function blankQuotesAndLinks(s: string): string {
  return s.replace(/(`+)(.+?)\1|\]\([^)\s]*\)|"(?:[^".!?]|[.!?](?!\s))*"|“(?:[^”.!?]|[.!?](?!\s))*”/g, (m, tick: string | undefined) => {
    if (tick) return m;
    return m[0] === "]" ? `]${" ".repeat(m.length - 1)}` : " ".repeat(m.length);
  });
}

/** Each sentence that names a bypass flag or phrase, in a code span too, and
 *  holds no negating word outside its code spans and quotes: one per sentence,
 *  on the line where its first match starts. */
export function bypassSentences(text: string): { line: number; shown: string; words: string[] }[] {
  const out: { line: number; shown: string; words: string[] }[] = [];
  for (const block of [...proseBlocks(text), ...tableRows(text)]) {
    const plain = blankCited(block.text);
    let open: { from: number; hit: { line: number; shown: string; words: string[] } | null } | undefined;
    for (const m of blankQuotesAndLinks(block.text).matchAll(BYPASS_RE)) {
      const { from, to, shown } = sentenceAround(block.text, plain, m.index, m.index + m[0].length);
      const words = m[0].replace(/[\s*_]+/g, " ");
      if (open?.from === from) {
        if (open.hit && !open.hit.words.some((w) => w.toLowerCase() === words.toLowerCase())) open.hit.words.push(words);
        continue;
      }
      const negated = SENTENCE_NEGATION_RE.test(plain.slice(from, to));
      open = { from, hit: negated ? null : { line: lineAt(block, m.index), shown, words: [words] } };
      if (open.hit) out.push(open.hit);
    }
  }
  return out;
}

function markerRe(m: HistoryMarker): RegExp {
  if (m.pattern) return new RegExp(m.pattern, "g");
  // `\b` holds before `'s` too: "it's" has a word boundary before its apostrophe.
  const words = m.notAfter?.map((w) => w.replace(/'/g, "['’]")).join("|");
  const not = words ? `(?<!\\b(?:${words})(?:[\\s*_]+[\\w'’]+)?[\\s*_]+)` : "";
  return new RegExp(not + phraseSource(m.phrase!), "gi");
}

const MARKER_RES = HISTORY_MARKERS.map((m) => ({ m, re: markerRe(m) }));

/** The checks that read one file alone: size, phrases and markers. */
export function triageText(kind: AgentKind, raw: string): { chars: number; budget: number | null; clauses: Clause[] } {
  const clauses: Clause[] = [];
  const chars = injectedText(raw).length;
  const budget = budgetOf(kind);
  const size = budget === null ? null : overBudget(chars, budget);
  if (size) {
    clauses.push({
      flag: size, type: "SIZE", line: 1, text: `${thousands(chars)} chars`, chars, measure: "core",
      detail: `over the ${thousands(budget!)} budget${size === "RED" ? " twice over" : ""}`,
    });
  }
  if (kind === "skill") {
    const d = skillDescription(raw);
    const over = d && overBudget(d.text.length, PLAYBOOK_BUDGETS.skillDescription);
    if (d && over) {
      clauses.push({
        flag: over, type: "SIZE", line: d.line, text: clip(d.text, 80), chars: d.text.length, measure: "description",
        detail: `description: ${d.text.length} chars, over the ${PLAYBOOK_BUDGETS.skillDescription} budget${over === "RED" ? " twice over" : ""}`,
      });
    }
  }
  if (kind === "memory-index") {
    raw.split("\n").forEach((line, i) => {
      const len = line.replace(/\r$/, "").length;
      const over = overBudget(len, PLAYBOOK_BUDGETS.memoryIndexLine);
      if (over) {
        clauses.push({
          flag: over, type: "SIZE", line: i + 1, text: clip(line, 80), chars: len, measure: "index line",
          detail: `index line: ${len} chars, over the ${PLAYBOOK_BUDGETS.memoryIndexLine} budget${over === "RED" ? " twice over" : ""}`,
        });
      }
    });
  }
  for (const g of gateSentences(raw)) {
    const gate = gateFlag(g);
    if (gate) clauses.push({ ...gate, type: "GATE", line: g.line, text: g.shown });
  }
  for (const b of bypassSentences(raw)) {
    clauses.push({ flag: "RED", type: "BYPASS", line: b.line, text: b.shown, detail: `bypass words ${b.words.map((w) => `"${w}"`).join(", ")}` });
  }
  for (const h of phraseHits(raw, GROWTH_RE)) {
    clauses.push({ flag: "RED", type: "GROWTH", line: h.line, text: h.sentence, detail: `growth words "${h.match}"` });
  }
  for (const { m, re } of MARKER_RES) {
    for (const h of phraseHits(raw, re)) {
      clauses.push({ flag: m.flag, type: "HISTORY", line: h.line, text: h.sentence, detail: `${m.label[0].toLowerCase()}${m.label.slice(1)} "${h.match}"` });
    }
  }
  return { chars, budget, clauses };
}

/** A template segment of a path: `NNN`, `XXX`, `YYYY`. */
const PLACEHOLDER_RE = /(?:^|[/._-])(?:N{3,}|X{3,}|Y{4})(?=[/._-]|$)/;

/** Pointers that resolve to nothing (a pointer says what to read). A dead
 *  link or `@import` is RED: it resolves from the file, so it is dead. A code
 *  path to a Markdown doc that is not in this repo is YELLOW: it may name a
 *  doc in another repo. Each check leans to a miss:
 *  - a code path to code, a build output, a tag, a glob or a template
 *    (`docs/adr/NNN-title.md`) is a reference, not a pointer, and whether it
 *    is stale needs the review;
 *  - a soft line (a fence, a negation, a creation) may name a thing that is
 *    gone on purpose;
 *  - a code path is often relative to a package, so one that names a doc
 *    anywhere in the repo counts as found;
 *  - a skill's or a standard's code paths name files of the repo it runs in,
 *    so only its links and the paths that start beside it (`references/…`)
 *    are checked. */
export function deadPointers(rel: string, kind: AgentKind, raw: string, tree: Tree): Clause[] {
  const out: Clause[] = [];
  const dir = path.posix.dirname(rel);
  const seen = new Set<string>();
  const besideSkill = (token: string) => {
    const first = path.posix.join(dir, token.split("/")[0]);
    return token.includes("/") && (tree.fileSet.has(first) || tree.dirSet.has(first));
  };
  const inSomePackage = (token: string) => {
    const tail = `/${path.posix.normalize(token)}`;
    return tree.baseNames.has(path.posix.basename(tail)) && tree.files.some((f) => f.endsWith(tail));
  };
  for (const ref of extractRefs(raw).refs) {
    const key = `${ref.line}:${ref.token}`;
    if (ref.soft || seen.has(key)) continue;
    seen.add(key);
    if (ref.kind === "path") {
      if (!/\.mdx?$/i.test(ref.token) || GLOB_CHARS.test(ref.token) || PLACEHOLDER_RE.test(ref.token)) continue;
      if ((kind === "skill" || kind === "standard") && !/^\.{1,2}\//.test(ref.token) && !besideSkill(ref.token)) continue;
    }
    if (resolveRef(ref, dir, tree) !== "missing") continue;
    if (ref.kind === "link") {
      out.push({ flag: "RED", type: "POINTER", line: ref.line, text: ref.token, detail: "dead link" });
    } else if (!inSomePackage(ref.token)) {
      out.push({ flag: "YELLOW", type: "POINTER", line: ref.line, text: ref.token, detail: "no such doc in this repo" });
    }
  }
  if (kind === "root" || kind === "package" || kind === "rule") {
    for (const imp of scanImports(raw)) {
      if (imp.inListCode || /^[~/]/.test(imp.token)) continue;
      if (!EXT_RE.test(imp.token) && !/^\.{1,2}\//.test(imp.token)) continue;
      const target = path.posix.normalize(path.posix.join(dir, imp.token));
      const stripped = path.posix.normalize(path.posix.join(dir, imp.token.replace(/[.,;:)!?]+$/, "")));
      if (target.startsWith("../") || tree.view.exists(target) || tree.view.exists(stripped)) continue;
      out.push({ flag: "RED", type: "POINTER", line: imp.line, text: `@${imp.token}`, detail: "dead @import" });
    }
  }
  return out;
}

/** Triage every file of every group: one flag per file, from its clauses. */
export function triage(input: TriageInput): TriageReport {
  const files: (TriagedFile & { raw: string })[] = [];
  const byPath = new Map<string, TriagedFile>();
  for (const g of input.groups) {
    const tree = buildTree(g.view);
    const mine = new Map<string, TriagedFile>();
    for (const f of g.files) {
      const raw = g.view.read(f.rel);
      if (raw === null) continue;
      const t = triageText(f.kind, raw);
      const file = {
        path: f.path, kind: f.kind, chars: t.chars, budget: t.budget, flag: "GREEN" as Flag, clauses: t.clauses,
        ...(f.stale === undefined ? {} : { stale: f.stale }), raw,
      };
      file.clauses.push(...deadPointers(f.rel, f.kind, raw, tree));
      files.push(file);
      byPath.set(file.path, file);
      mine.set(f.rel, file);
    }
    if (!g.repo || !mine.size) continue;
    // The start-up load set: the repo's files by the load emulation of
    // `rules_load_lib.ts`, and the CLAUDE.md files above it.
    const inRepo = auditRules({ repoRoot: g.root, view: g.view, loadOnly: true }).files.filter((f) => f.claude === "always");
    const loaded = [
      ...inRepo.map((f) => ({ path: mine.get(f.path)?.path ?? f.path, chars: f.chars })),
      ...(g.above ?? []).map((a) => ({ path: a.path, chars: injectedText(a.text).length })),
    ];
    const chars = loaded.reduce((s, f) => s + f.chars, 0);
    const over = overBudget(chars, PLAYBOOK_BUDGETS.loadSet);
    // The root CLAUDE.md carries it when it is triaged; else the first loaded file that is.
    const anchor = mine.get("CLAUDE.md") ?? inRepo.map((f) => mine.get(f.path)).find((f) => f);
    if (!over || !anchor) continue;
    anchor.clauses.push({
      flag: over, type: "SIZE", line: 1, text: `${thousands(chars)} chars in ${loaded.length} files`, chars, measure: "load set",
      detail: `start-up load set over the ${thousands(PLAYBOOK_BUDGETS.loadSet)} budget${over === "RED" ? " twice over" : ""} (${loaded.map((f) => f.path).join(", ")})`,
    });
  }

  // Copies: of a root rule (RED), or of another agent file (YELLOW).
  const root = input.rootRules;
  const docs = files.map((f) => ({ file: f.path, text: f.raw }));
  if (root && !byPath.has(root.path)) docs.push({ file: root.path, text: root.text });
  for (const c of findDuplicates(docs)) {
    const locs = [{ file: c.file, line: c.line }, ...(c.also ?? [])];
    if (new Set(locs.map((l) => l.file)).size < 2) continue;
    const rootLoc = root ? locs.find((l) => l.file === root.path) : undefined;
    for (const l of locs) {
      const target = byPath.get(l.file);
      if (!target || l.file === rootLoc?.file) continue;
      const others = locs.filter((o) => o.file !== l.file);
      target.clauses.push(rootLoc
        ? { flag: "RED", type: "DUPLICATE", line: l.line, text: c.text, detail: `a copy of the root rules at ${rootLoc.file}:${rootLoc.line}` }
        : {
          flag: "YELLOW", type: "DUPLICATE", line: l.line, text: c.text,
          detail: `also at ${others.slice(0, 2).map((o) => `${o.file}:${o.line}`).join(", ")}${others.length > 2 ? `, +${others.length - 2}` : ""}`,
        });
    }
  }

  const totals: Record<Flag, number> = { GREEN: 0, YELLOW: 0, RED: 0 };
  const out = files.map(({ raw: _raw, ...f }) => {
    // The root rules define the gates and hold the kept ones; nothing ranks above them.
    if (f.path === root?.path) f.clauses = f.clauses.filter((c) => c.type !== "GATE");
    f.clauses.sort((a, b) => a.line - b.line || a.type.localeCompare(b.type));
    f.flag = f.clauses.some((c) => c.flag === "RED") ? "RED" : f.clauses.length ? "YELLOW" : "GREEN";
    totals[f.flag]++;
    return f;
  });
  return { files: out, totals, stale: input.stale ?? [] };
}

/** What a SIZE clause measures, keyed by its text for one index line of many. */
function sizeKind(c: Clause): string | undefined {
  return c.measure === "index line" ? `index line ${c.text}` : c.measure;
}

export interface NewReds {
  /** Each head RED clause that its base file does not have. */
  added: { path: string; clause: Clause }[];
  /** The head RED clauses that its base file has too. */
  kept: number;
}

/**
 * The RED clauses the head adds. `pairs` maps a head path to its base path.
 * A clause matches by its type and text, not its line, since a PR moves lines;
 * each base clause matches one head clause. A SIZE clause matches by what it
 * measures, and is new when the base has no RED of that kind, or when its
 * chars grew. The load set is the repo's, not one file's, so it matches the
 * base's load set on whichever file carries it. Each other RED of a file with
 * no base file is new. With `grownIsNew` false, a SIZE clause whose kind the
 * base has is kept whatever its chars: a caller that swaps head and base to
 * find the clauses that are gone sets it.
 */
export function newReds(
  head: TriageReport, base: TriageReport, pairs: Map<string, string>, { grownIsNew = true }: { grownIsNew?: boolean } = {},
): NewReds {
  const baseFiles = new Map(base.files.map((f) => [f.path, f]));
  const isRed = (c: Clause) => c.flag === "RED";
  const baseLoad = base.files.flatMap((f) => f.clauses).find((c) => isRed(c) && c.measure === "load set");
  const added: NewReds["added"] = [];
  let kept = 0;
  for (const f of head.files) {
    const was = pairs.has(f.path) ? baseFiles.get(pairs.get(f.path)!) : undefined;
    const wasRed = was?.clauses.filter(isRed) ?? [];
    const sizes = new Map(wasRed.filter((c) => c.type === "SIZE").map((c) => [sizeKind(c), c]));
    if (baseLoad) sizes.set("load set", baseLoad);
    const left = new Map<string, number>();
    const key = (c: Clause) => `${c.type}\0${c.text}`;
    for (const c of wasRed) if (c.type !== "SIZE") left.set(key(c), (left.get(key(c)) ?? 0) + 1);
    for (const c of f.clauses.filter(isRed)) {
      if (c.type === "SIZE") {
        const kind = sizeKind(c);
        const before = kind === undefined ? undefined : sizes.get(kind)?.chars;
        if (before === undefined || c.chars === undefined) added.push({ path: f.path, clause: c });
        else if (c.chars <= before || !grownIsNew) kept++;
        else added.push({ path: f.path, clause: { ...c, detail: `${c.detail}, grown from ${before} to ${c.chars} chars` } });
      } else if (left.get(key(c))) {
        left.set(key(c), left.get(key(c))! - 1);
        kept++;
      } else added.push({ path: f.path, clause: c });
    }
  }
  return { added, kept };
}

/** The heading of the stale list in the text and the push. */
const STALE_HEAD = "Stale, read from the checkout, not origin/HEAD";

const TYPE_ORDER: readonly ClauseType[] = ["SIZE", "GATE", "BYPASS", "GROWTH", "HISTORY", "DUPLICATE", "POINTER"];

/** One line per file, then each RED clause as `path:line`, then the stale
 *  repos with their reasons, then the totals. A stale file's line ends in
 *  `· STALE`. */
export function formatTriage(r: TriageReport): string {
  const out: string[] = [];
  for (const f of r.files) {
    const counts = TYPE_ORDER.map((t) => [t, f.clauses.filter((c) => c.type === t).length] as const)
      .filter(([, n]) => n).map(([t, n]) => ` · ${t} ${n}`).join("");
    const size = f.budget === null ? `${thousands(f.chars)} chars` : `${thousands(f.chars)}/${thousands(f.budget)} chars`;
    out.push(`${f.flag.padEnd(6)}  ${f.path}  ${size}${counts}${f.stale === undefined ? "" : " · STALE"}`);
  }
  const red = r.files.flatMap((f) => f.clauses.filter((c) => c.flag === "RED").map((c) => ({ f, c })));
  if (red.length) {
    out.push("", "RED clauses:");
    for (const { f, c } of red) out.push(`  ${f.path}:${c.line}  ${c.type}  ${c.detail}: ${c.text}`);
  }
  if (r.stale.length) {
    out.push("", `${STALE_HEAD}:`);
    for (const s of r.stale) out.push(`  ${s.repo}  ${s.reason}`);
  }
  const t = r.totals;
  out.push("", `${r.files.length} agent file${r.files.length === 1 ? "" : "s"}: GREEN ${t.GREEN} · YELLOW ${t.YELLOW} · RED ${t.RED}`);
  return out.join("\n");
}

/** The longest `--brief` output: odin cuts a tool's answer at 45,000 chars
 *  (`ANSWER_CHARS`), so this leaves room for the newline and a line of the
 *  caller, as `--since` does. */
export const BRIEF_MAX_CHARS = 44_800;
/** The longest `text` or `detail` of a RED clause in the brief. */
export const BRIEF_FIELD_CHARS = 300;

/** The flag counts of one triage group: a repo, a memory folder or the workspace. */
export interface BriefRow {
  repo: string;
  GREEN: number;
  YELLOW: number;
  RED: number;
}

export interface BriefClause {
  path: string;
  line: number;
  type: ClauseType;
  text: string;
  detail: string;
}

/** The short form of a triage report, for one tool answer. */
export interface BriefReport {
  totals: Record<Flag, number>;
  repos: BriefRow[];
  red: BriefClause[];
  /** The RED clauses that `formatBrief` left out to stay under its limit. */
  more?: number;
  stale: StaleRepo[];
}

/** The totals, one row of flag counts for each group in the order of the
 *  report, and each RED clause. `repoOf` names the group of a file's path. */
export function briefReport(r: TriageReport, repoOf: (path: string) => string): BriefReport {
  const rows = new Map<string, BriefRow>();
  const red: BriefClause[] = [];
  for (const f of r.files) {
    const repo = repoOf(f.path);
    let row = rows.get(repo);
    if (!row) rows.set(repo, (row = { repo, GREEN: 0, YELLOW: 0, RED: 0 }));
    row[f.flag]++;
    for (const c of f.clauses) {
      if (c.flag !== "RED") continue;
      red.push({ path: f.path, line: c.line, type: c.type, text: clip(c.text, BRIEF_FIELD_CHARS), detail: clip(c.detail, BRIEF_FIELD_CHARS) });
    }
  }
  return { totals: r.totals, repos: [...rows.values()], red, stale: r.stale };
}

/** The brief as JSON, each list item on its own line, in under `max` chars:
 *  when it is longer, the last RED clauses go, and `more` counts them. Keys
 *  past the brief's own (`settings`) print after them. */
export function formatBrief(b: BriefReport & { settings?: unknown }, max = BRIEF_MAX_CHARS): string {
  const render = (keep: number): string => {
    const { totals, repos, red, more: _more, stale, ...rest } = b;
    const left = red.length - keep;
    const ordered: Record<string, unknown> = { totals, repos, red: red.slice(0, keep), ...(left ? { more: left } : {}), stale, ...rest };
    const parts = Object.entries(ordered).map(([k, v]) => {
      const body = Array.isArray(v) && v.length ? `[\n${v.map((e) => `  ${JSON.stringify(e)}`).join(",\n")}\n]` : JSON.stringify(v);
      return `${JSON.stringify(k)}: ${body}`;
    });
    return `{\n${parts.join(",\n")}\n}`;
  };
  const all = render(b.red.length);
  if (all.length <= max) return all;
  // The most RED clauses that fit: the length grows with the count kept.
  let lo = 0;
  let hi = b.red.length - 1;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (render(mid).length <= max) lo = mid;
    else hi = mid - 1;
  }
  return render(lo);
}

/** The lines of each list in `notifySummary`: a push body has little room. */
export const NOTIFY_LIST_MAX = 10;

/** What a SIZE clause measured: "20.7k chars, over the 15k budget". */
function sizeNote(c: Clause): string {
  const detail = c.detail.replace(/ \(.*\)$/, "");
  return /^(?:over the|start-up load set)/.test(detail) ? `${c.text}, ${detail}` : detail;
}

/** The title and body of one push for a triage report: the stale repos
 *  first, since their counts are not of `origin/HEAD`; then the RED files,
 *  the most RED clauses first; then the files over budget that are not RED.
 *  Each list keeps its first `max` lines and counts the rest. */
export function notifySummary(r: TriageReport, max = NOTIFY_LIST_MAX): { title: string; body: string } {
  const t = r.totals;
  const title = `Agent-doc sweep: RED ${t.RED} · YELLOW ${t.YELLOW} · GREEN ${t.GREEN}`;
  const reds = r.files.filter((f) => f.flag === "RED")
    .map((f) => ({ f, red: f.clauses.filter((c) => c.flag === "RED") }))
    .sort((a, b) => b.red.length - a.red.length);
  const over = r.files.filter((f) => f.flag !== "RED" && f.clauses.some((c) => c.type === "SIZE"));
  const list = (head: string, lines: string[]) => [
    `${head} (${lines.length}):`,
    ...lines.slice(0, max).map((l) => `- ${l}`),
    ...(lines.length > max ? [`- +${lines.length - max} more`] : []),
  ];
  const body = [`${r.files.length} agent file${r.files.length === 1 ? "" : "s"}.`];
  if (r.stale.length) body.push(...list(STALE_HEAD, r.stale.map((s) => `${s.repo}: ${s.reason}`)));
  if (reds.length) {
    body.push(...list("RED files", reds.map(({ f, red }) => {
      const types = TYPE_ORDER.map((ty) => [ty, red.filter((c) => c.type === ty).length] as const)
        .filter(([, n]) => n).map(([ty, n]) => `${ty} ${n}`).join(", ");
      return `${f.path}: ${red.length} RED (${types})`;
    })));
  }
  if (over.length) {
    body.push(...list("Over budget, not RED", over.map((f) => {
      const notes = f.clauses.filter((c) => c.type === "SIZE").map(sizeNote);
      return `${f.path}: ${notes.slice(0, 2).join("; ")}${notes.length > 2 ? `; +${notes.length - 2} more` : ""}`;
    })));
  }
  if (!reds.length && !over.length) body.push("No file is RED or over budget.");
  if (r.stale.length > max || reds.length > max || over.length > max) body.push("The full list: rules_audit.ts --playbook with the same inputs.");
  return { title, body: body.join("\n") };
}
