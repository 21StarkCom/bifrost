// Writes the index.md of an OKF bundle: an entry for each note, from its title and its `description`. It names each
// note that has no description, and leaves the entry that a person wrote for it. The entry of a note that is gone
// goes, and each other line stays. It makes the first index.md itself, and follows no symlink.
// Usage: bun --cwd=/ okf-index.ts <absolute folder> [--write]
import { existsSync, lstatSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, isAbsolute, join, resolve } from "node:path";
const USAGE = "usage: bun --cwd=/ okf-index.ts <absolute folder> [--write]";
const args = process.argv.slice(2), [dir = "", flag] = args;
if (args.some((a) => ["help", "--help", "-h"].includes(a))) {
  console.log(USAGE);
  process.exit(0);
}
// With --cwd=/, a relative folder or none would mean the whole disk.
if (!isAbsolute(dir) || args.length > 2 || (flag !== undefined && flag !== "--write")) {
  console.error(USAGE);
  process.exit(2);
}
const path = join(dir, "index.md");
const there = lstatSync(path, { throwIfNoEntry: false });
if (there && !there.isFile()) throw new Error(`${path} is no file: a write goes to what is behind it`);
const old = there
  ? readFileSync(path, "utf8")
  : `---\nokf_version: "0.3"\ntitle: ${JSON.stringify(basename(resolve(dir)))}\n---\n`;
const notesIn = (at: string): string[] =>
  readdirSync(join(dir, at), { withFileTypes: true })
    .filter((e) => !e.name.startsWith("."))
    .flatMap((e) =>
      e.isDirectory() ? notesIn(join(at, e.name))
      : e.isFile() && /(?<!^index|^log)\.md$/i.test(e.name) ? [join(at, e.name)]
      : [],
    );
/** One line of at most `max` characters, with no invisible one; `""` for the `<words>` of a template. */
const oneLine = (v: unknown, max: number): string => {
  const text = typeof v === "object" ? "" : String(v ?? "").replace(/^\s*<(?![a-z]+:)[^>]*>\s*$/i, "");
  const all = [...text.replace(/\s+/g, " ").replace(/[\p{Cc}\p{Cf}\p{DI}]/gu, "").trim()];
  return all.length <= max ? all.join("") : all.slice(0, Math.max(0, max - 1)).join("") + (max > 0 ? "…" : "");
};
/** Plain words: no link, image, tag or code. */
const plain = (text: string): string => text.replace(/[\\[\]<>!`]/g, "\\$&");
const link = (f: string): string =>
  f.split("/").map((s) => encodeURIComponent(s).replace(/[()]/g, (c) => (c === "(" ? "%28" : "%29"))).join("/");
const keysOf = (f: string): Record<string, unknown> => {
  try {
    return Object(Bun.YAML.parse(/^---[ \t]*\r?\n([\s\S]*?)\n---/.exec(readFileSync(join(dir, f), "utf8"))?.[1] ?? ""));
  } catch {
    return {}; // the validator names it
  }
};
const entry = (f: string): string => {
  const m = keys.get(f)!;
  const title = oneLine(m["title"], 300) || oneLine(f, 300), d = oneLine(m["description"], 300 - [...title].length);
  return `[${plain(title)}](${link(f)})${d && ` - ${plain(d)}`}`;
};
/** The path in the bundle that a link names; `""` for one out of the bundle. */
const named = (target: string): string => {
  try {
    const t = decodeURIComponent(target);
    return t === "" || t.split("/").includes("..") ? "" : join(t).replace(/^\//, "");
  } catch {
    return "";
  }
};
const files = notesIn("").sort(), left = new Set(files), keys = new Map(files.map((f) => [f, keysOf(f)]));
const bare = (f: string): boolean => oneLine(keys.get(f)!["description"], 300) === "";
/** A code fence or a comment, to its end or to the end of the text: a line in it is no entry. A code span stays. */
const SAMPLE =
  /^[ \t]*(?:(?:[*+-]|\d+[.)])[ \t]+)*(`{3,}(?!.*`)|~{3,})[^]*?(?:\n[ \t]*\1[`~]*[ \t]*$|$(?![^]))|`[^`\n]+`|<!--[^]*?(?:-->|$(?![^]))/gm;
const show = (text: string): string =>
  text.replace(SAMPLE, (part) => (/^`[^`]/.test(part) ? part : part.replace(/./g, "")));
/** The next line of an entry that a person wrapped: indented, and the start of nothing else. */
const MORE = /^[ \t]+(?![*+-]\s|\d+[.)]\s|#{1,6}\s|>|\||`{3}|~{3}|<!--)\S/;
const shown = show(old).split("\n");
let cut = false;
const lines = old.split("\n").flatMap((line, i) => {
  if (cut && MORE.test(line)) {
    console.log(`replaced: ${line.trim()}`);
    return [];
  }
  cut = false;
  const [, start = "", target = ""] =
    /^(\s*[*+-]\s+)\[(?:\\.|[^\]\\])*\]\(<?(?![a-z][a-z\d+.-]*:|\/\/)([^<>)]+\.md)>?\)/i.exec(shown[i]!) ?? [];
  const f = named(target);
  if (f === "" || (!files.includes(f) && existsSync(join(dir, f)))) return [line];
  const next = !files.includes(f) ? [] : [bare(f) ? line : start + entry(f)];
  left.delete(f);
  cut = next[0] !== line;
  if (cut) console.log(`replaced: ${line.trim()}`);
  return next;
});
const heading = lines.findLast((l) => l.startsWith("# ")) === "# Not grouped" ? "\n" : "\n\n# Not grouped\n\n";
const entries = [...left].map((f) => `* ${entry(f)}`).join("\n");
const text = `${lines.join("\n").trimEnd()}${left.size > 0 ? heading : ""}${entries}\n`;
// Else each run would add the same entries again.
if (!show(text).includes(entries)) {
  throw new Error(`${path} ends in a code fence or a comment that is not closed: close it`);
}
const done = text === old ? "no change" : flag === "--write" ? "written" : "not written";
console.log(`${files.length} notes, ${left.size} new entries, ${done}`);
for (const f of files) if (bare(f)) console.log(`no description: ${oneLine(f, 300)}`);
if (flag === "--write" && text !== old) writeFileSync(path, text);
