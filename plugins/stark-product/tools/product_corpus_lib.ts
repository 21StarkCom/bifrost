// product_corpus_lib.ts: the source files of a repo, read once and searched
// many times, to find the literals that the feature map declares.
//
// Ported from acumen.py of VGrss/Acumen (Apache-2.0); see ../NOTICE.md.

import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { PRODUCT_DIR } from "./product_layout_lib.ts";
import { escapeRe } from "./product_markdown_lib.ts";

const SKIP_DIRS = new Set([
  ".git", "node_modules", PRODUCT_DIR, ".acumen", ".agents", ".claude", ".cursor", "dist", "build", "out", ".next", ".nuxt",
  ".svelte-kit", "vendor", "venv", ".venv", "__pycache__", "coverage", ".turbo", ".cache", "target",
]);
const SKIP_EXT = new Set([
  ".md", ".mdx", ".txt", ".rst", ".lock", ".png", ".jpg", ".jpeg", ".gif", ".webp", ".ico", ".svg", ".pdf", ".zip", ".gz",
  ".mp4", ".mov", ".webm", ".woff", ".woff2", ".ttf", ".otf", ".eot", ".map",
]);
const SKIP_NAMES = new Set(["package-lock.json", "yarn.lock", "pnpm-lock.yaml", "bun.lockb"]);
const MAX_FILE_BYTES = 2_000_000;
const WORD = "[A-Za-z0-9_]";

export class Corpus {
  readonly paths: string[];
  #texts: string[] | null = null;

  readonly root: string;

  constructor(root: string) {
    this.root = root;
    this.paths = this.#list().map((p) => p.replaceAll("\\", "/")).filter((p) => {
      const parts = p.split("/"), name = parts.pop()!;
      return !parts.some((d) => SKIP_DIRS.has(d)) && !SKIP_NAMES.has(name) && !SKIP_EXT.has(path.extname(name).toLowerCase());
    });
  }

  /** What git tracks or would track; every file when this is no git repo. */
  #list(): string[] {
    const git = spawnSync("git", ["ls-files", "-z", "-co", "--exclude-standard"], { cwd: this.root, encoding: "utf8", maxBuffer: 1 << 28 });
    if (git.status === 0) return git.stdout.split("\0").filter(Boolean);
    const walk = (dir: string): string[] => {
      let entries: fs.Dirent[];
      try {
        entries = fs.readdirSync(path.join(this.root, dir), { withFileTypes: true });
      } catch {
        return []; // a folder that cannot be read
      }
      return entries.flatMap((e) => {
        const rel = dir ? `${dir}/${e.name}` : e.name;
        return e.isDirectory() ? (SKIP_DIRS.has(e.name) ? [] : walk(rel)) : [rel];
      });
    };
    return walk("");
  }

  get texts(): string[] {
    return (this.#texts ??= this.paths.flatMap((p) => {
      try {
        const full = path.join(this.root, p);
        if (fs.statSync(full).size > MAX_FILE_BYTES) return [];
        const raw = fs.readFileSync(full);
        return raw.subarray(0, 8192).includes(0) ? [] : [raw.toString("utf8")];
      } catch {
        return []; // a deleted file that git still lists, a dangling link, a submodule
      }
    }));
  }

  hasText = (needle: string): boolean => this.texts.some((t) => t.includes(needle));

  hasQuoted(needle: string): boolean {
    return ["'", '"', "`"].some((q) => this.hasText(q + needle + q));
  }

  /** A quoted match, else a whole word: the names of handlers and webhooks. */
  hasAnchor(needle: string): boolean {
    if (this.hasQuoted(needle)) return true;
    const re = new RegExp(`(?<!${WORD})${escapeRe(needle)}(?!${WORD})`);
    return this.texts.some((t) => re.test(t));
  }

  /** A file path with these parts in a row: settings/billing is app/settings/billing/page.tsx. */
  hasPathChain(segments: string[]): boolean {
    const want = `/${segments.join("/")}/`;
    return this.paths.some((p) => {
      const parts = p.toLowerCase().split("/");
      parts.push(path.parse(parts.pop()!).name);
      return `/${parts.join("/")}/`.includes(want);
    });
  }
}

/** true or false when the literal can be looked up; null when it cannot. */
export function routeFound(corpus: Corpus, value: string): boolean | null {
  const fixed = value.split(/[:[{*]/)[0]!.replace(/\/+$/, "");
  if (!fixed) return null; // "/" or fully dynamic
  if (corpus.hasText(fixed)) return true;
  const segments = fixed.toLowerCase().split("/").filter(Boolean);
  return segments.length ? corpus.hasPathChain(segments) : null;
}

export function commandFound(corpus: Corpus, value: string): boolean | null {
  const tokens = value.split(/\s+/).filter(Boolean).slice(1).filter((t) => !/^[<[{-]/.test(t));
  return tokens.length ? tokens.every((t) => corpus.hasQuoted(t)) : null;
}
