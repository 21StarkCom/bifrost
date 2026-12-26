// Ported from acumen.py of VGrss/Acumen (Apache-2.0); see ../NOTICE.md.

import path from "node:path";
import { product, PRODUCT_DIR, skillName } from "./product_layout_lib.ts";

export const OLD_FILE = ".acumen.md", OLD_DIR = ".acumen";
const ALIASES = new Map([["teach-acumen", "teach"], ["product-thinking", "thinking"], ["critique-product", "critique"]]);
const SKILLS = new Set([...ALIASES.keys(), "scout", "persona", "features", "value", "diagnose", "workshop", "increment",
  "roadmap", "brand", "narrate", "changelog", "catchup", "cheatsheet", "orientation", "defensibility"]);

export function destination(rel: string) {
  if (rel === OLD_FILE) return product("product.md");
  if (rel === OLD_DIR || rel.startsWith(OLD_DIR + "/")) return PRODUCT_DIR + rel.slice(OLD_DIR.length);
  return rel;
}

function rebase(root: string, from: string, to: string, url: string) {
  if (/^(?:[a-z][a-z0-9+.-]*:|[/#?])/i.test(url)) return url;
  const name = url.split(/[?#]/, 1)[0];
  if (!name) return url;
  const target = path.relative(root, path.resolve(root, path.dirname(from), name));
  const next = destination(target);
  const dir = path.resolve(root, path.dirname(to));
  if (path.resolve(dir, name) === path.resolve(root, next)) return url;
  const relative = path.relative(dir, path.resolve(root, next)) || ".";
  return relative + (name.endsWith("/") ? "/" : "") + url.slice(name.length);
}

function prose(text: string, routes: boolean) {
  const updated = text.replace(/\bacumen:(feature-index|state-chart|agents):/g, "product:$1:")
    .replace(/\bacumen\.py\b/g, "product_docs.ts")
    .replace(/(?<![\p{L}\p{N}_.-])\.acumen\.md(?![\p{L}\p{N}_-])/gu, product("product.md"))
    .replace(/(?<![\p{L}\p{N}_.-])\.acumen(?=\/)/gu, PRODUCT_DIR);
  if (routes) return updated;
  return updated.replace(/(^|[\s`"'([>{*])\/([a-z-]+)(?=$|[\s`"')\]}*,:;!]|[?.](?![\p{L}\p{N}_]))/gu,
    (all, prefix: string, name: string) => SKILLS.has(name) ? prefix + skillName(ALIASES.get(name) ?? name) : all);
}

// A bare Markdown destination ends at whitespace or the enclosing parenthesis.
function linkEnd(text: string, start: number) {
  let depth = 0;
  for (let i = start; i < text.length; i++) {
    const c = text[i];
    if (/\s/.test(c) || (c === ")" && !depth)) return i;
    if (c === "\\") i++;
    else if (c === "(") depth++;
    else if (c === ")") depth--;
  }
  return text.length;
}

// A reference definition is a destination and at most a title. A footnote or a "[Note]: text" line is prose.
const OPEN = /(\]\(\s*|^ {0,3}\[(?!\^)[^\]\r\n]+\]:\s*(?=(?:<[^>\r\n]*>|\S+)(?!\S)[ \t]*(?:$|["'(])))/;
const ABSOLUTE = /(?:\b[a-zA-Z][\w+.-]*:\/\/|(?<![\p{L}\p{N}_./-])\/(?=\.acumen\b|[^\s`<>]*\/))[^\s`<>]*/u;

/** The H2 sections that hold literals of the product: a route `/value` there is not a skill. */
function literalSections(from: string) {
  if (/^\.acumen\/features\/states\/[^/]+\.md$/i.test(from)) return /^(States|Transitions|Rules|Chart)\s*(?:\n|$)/;
  if (/^\.acumen\/features\/[^/]+\.md$/i.test(from)) return /^(How users reach it|What proves it works)\s*(?:\n|$)/;
  return from === `${OLD_DIR}/value.md` ? /^Metrics\s*(?:\n|$)/ : null;
}

export function rewriteMarkdown(root: string, from: string, to: string, text: string) {
  const literals = literalSections(from);
  const tokens = new RegExp(`${OPEN.source}|${ABSOLUTE.source}|^## |^[ \\t]*\`\`\`[^\\r\\n]*`, "gmu");
  let result = "", offset = 0, routes = false, fence = false;
  for (let m = tokens.exec(text); m; m = tokens.exec(text)) {
    result += prose(text.slice(offset, m.index), routes);
    offset = tokens.lastIndex;
    if (m[0].trimStart().startsWith("```")) {
      fence = !fence;
      result += prose(m[0], routes);
      continue;
    }
    result += m[0];
    // `list[0](item)` in code is a call, not a link. An odd count of backticks before it opens a code span.
    const before = text.slice(text.lastIndexOf("\n", m.index) + 1, m.index);
    if (m[1] && (fence || before.split("`").length % 2 === 0)) continue;
    if (m[1]) {
      const start = tokens.lastIndex;
      const end = text[start] === "<" ? text.indexOf(">", start + 1) : -1;
      const angle = end >= 0;
      const url = text.slice(start + Number(angle), angle ? end : linkEnd(text, start));
      const next = rebase(root, from, to, url);
      result += angle ? `<${next}>` : next;
      tokens.lastIndex = angle ? end + 1 : start + url.length;
    } else if (literals && m[0] === "## ") {
      routes = literals.test(text.slice(tokens.lastIndex));
    }
    offset = tokens.lastIndex;
  }
  return result + prose(text.slice(offset), routes);
}

export function rewriteIgnore(text: string) {
  return text.replace(/^(!?\/?(?:\*\*\/)?)\.acumen(\.md)?(?=\/|[ \t]*\r?$)/gm,
    (_, prefix: string, md: string | undefined) => prefix + (md ? product("product.md") : PRODUCT_DIR));
}
