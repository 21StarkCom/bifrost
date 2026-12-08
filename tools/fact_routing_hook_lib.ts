/**
 * fact-routing hook — classifier.
 *
 * A `PostToolUse` hook fires when Claude writes a `<project>/memory/<name>.md` auto-memory
 * file. This lib decides whether that fact was mis-stored: a **product-level
 * fleet fact** belongs in the vault-ecosystem corpus, where every session can
 * find it, not in one project's private memory. When a memory reads like one,
 * the hook tells the writing session, which holds the context to route it at
 * once. No queue keeps the flag for later.
 *
 * No agent file is a target: a repo implementation fact stays in memory, and
 * the hook says nothing about it.
 *
 * Pure + injectable so the classifier is unit-tested without a real memory tree.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

export type Route = "corpus";

export interface RoutingFlag {
  route: Route;
  reason: string;
}

/** Claude Code's config dir: `$CLAUDE_CONFIG_DIR`, else `~/.claude`. */
export function claudeConfigDir(env: NodeJS.ProcessEnv = process.env, home: string = os.homedir()): string {
  return env.CLAUDE_CONFIG_DIR ? path.resolve(env.CLAUDE_CONFIG_DIR) : path.join(home, ".claude");
}

/** True for a Claude auto-memory file, `<configDir>/projects/<project>/memory/<name>.md`,
 *  and not for an ordinary repo that happens to have a memory/ dir. */
export function isAutoMemoryPath(filePath: string, configDir: string = claudeConfigDir()): boolean {
  const rel = path.relative(configDir, filePath).split(path.sep).join("/");
  return /^projects\/[^/]+\/memory\/[^/]+\.md$/.test(rel);
}

/** Best-effort frontmatter `type:` read — a line scan, no YAML dependency. */
export function frontmatterType(content: string): string | undefined {
  if (!content.startsWith("---")) return undefined;
  const end = content.indexOf("\n---", 3);
  if (end === -1) return undefined;
  const fm = content.slice(3, end);
  const m = fm.match(/^\s*type:\s*(\S+)/m);
  return m ? m[1].trim() : undefined;
}

/** Body below the frontmatter (or the whole thing if none). */
export function bodyOf(content: string): string {
  if (!content.startsWith("---")) return content;
  const end = content.indexOf("\n---", 3);
  if (end === -1) return content;
  const after = content.indexOf("\n", end + 1);
  return after === -1 ? "" : content.slice(after + 1);
}

/** Frontmatter `description:` — the memory schema's one-line fact summary. */
export function descriptionOf(content: string): string {
  if (!content.startsWith("---")) return "";
  const end = content.indexOf("\n---", 3);
  if (end === -1) return "";
  const fm = content.slice(3, end);
  const m = fm.match(/^\s*description:\s*(.+)$/m);
  return m ? m[1].trim() : "";
}

/** The description and body are the text of a memory's fact. */
export function memoryFields(content: string): [description: string, body: string] {
  return [descriptionOf(content), bodyOf(content)];
}

/** Return each kind of sensitive detail once, without returning a value. */
export function sensitiveKinds(text: string): string[] {
  const kinds = new Set<string>();
  // Only the domain distinguishes the two address kinds. Skip the two SSH
  // remote forms, ssh://user@host/path and user@host:path.
  const address = /(ssh:\/\/[^\s@]*)?[\p{L}\p{M}\p{N}_!#$%&'*+/=?^`{|}~-]@([\p{L}\p{M}\p{N}-]+(?:\.[\p{L}\p{M}\p{N}-]+)+)(:\S)?/giu;
  for (const [, sshScheme, domain, sshPath] of text.matchAll(address)) {
    if (sshScheme || sshPath) continue;
    const lower = domain.toLowerCase();
    kinds.add(lower.endsWith(".iam.gserviceaccount.com") || lower.endsWith(".iam")
      ? "service-account address"
      : "email address");
  }
  if (/(?<![a-f\d])[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}(?![a-f\d])/i.test(text)) kinds.add("UUID-shaped id");
  if (/\d{9,}/.test(text)) kinds.add("long digit run");
  if (/(?<![\p{L}\p{Nd}_-])(?:sk-|ghp_|github_pat_|xox(?!o)|AKIA|-----BEGIN)/u.test(text)) kinds.add("key prefix");
  if (/(?<![\p{L}\p{Nd}_])m[ií]mir\s+(?:item|get)(?![\p{L}\p{Nd}_])/iu.test(text.normalize())) kinds.add("Mímir reference");
  return [...kinds];
}

// Product-level "which thing / when to reach / how the fleet connects" language.
// Selection phrasing only: "is a", "is the", "owns" and a bare "instead of" turn
// up in any note that names a repo, so they say nothing about its class.
const PRODUCT_LANG =
  /\b(reach for|when to reach|\bvs\b|routes? to|which (?:tool|repo|thing)|use .{0,30} for|sibling|superseded|the tool for|product-level|capability)\b/i;

// Repo-internal / implementation markers.
const IMPL_MARKERS =
  /(\b(?:internal|cmd|pkg|tools|src|apps|packages)\/|\.(?:ts|go|py|rs|swift)\b|\bCI\b|\bgate\b|\btest(?:s|ing)?\b|\binvariant\b|\bexit code\b|\benv var\b|\bregex\b|\bfrontmatter\b|\blint\b|\bschema\b|\bstruct\b|\bfunction\b|\bmigration\b|\bcompile)/i;

// A ticket progress log ("STARK-n done, merged <sha>") pairs a ticket id with a
// completion word. The hyphen guards on both sides keep "fail-closed" and
// "done-when" from reading as "closed" and "done".
const TICKET_ID = /\bSTARK-\d+\b/i;
const TICKET_STATUS = /(?<![\w-])(?:done|merged|shipped|closed|landed|released|completed?|fixed)(?![\w-])/i;

// The note is ABOUT a ticket when its headline opens with the id ("STARK-n …",
// "Epic STARK-n …") or its filename does ("stark-n-…"). A headline that only
// cites a ticket in passing ("… a sibling of STARK-n, merged") is not a log.
const HEADLINE_TICKET = /^\W*(?:epic\s+)?STARK-\d+\b/i;
const FILENAME_TICKET = /^stark-\d+(?:-|\.md$)/i;

/** True for a ticket progress log: a note about one ticket (see HEADLINE_TICKET)
 *  whose headline (the `description:`, else the first body line) carries a
 *  completion word. The board and the merged PR already record that; it routes
 *  nowhere. */
export function isTicketLog(content: string, filePath: string): boolean {
  const headline = descriptionOf(content) || bodyOf(content).trim().split("\n")[0];
  return TICKET_STATUS.test(headline) && (HEADLINE_TICKET.test(headline) || FILENAME_TICKET.test(path.basename(filePath)));
}

/** Entities whose slug is never matched in prose. `21stark` is the GitHub org
 *  and the `~/Code/21Stark` workspace as well as a repo, so it would match every
 *  workspace path, `com.21stark.*` bundle id and the 21stark ClickUp space. */
export const UNMATCHED_SLUGS: ReadonlySet<string> = new Set(["21stark"]);

/** Match whole-word fleet slugs present in the text, less UNMATCHED_SLUGS. */
export function fleetSlugsMentioned(text: string, fleetSlugs: readonly string[]): string[] {
  const lower = text.toLowerCase();
  return fleetSlugs.filter((s) => {
    if (UNMATCHED_SLUGS.has(s.toLowerCase())) return false;
    const esc = s.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const re = new RegExp(`(^|[^a-z0-9-])${esc}([^a-z0-9-]|$)`);
    return re.test(lower);
  });
}

/**
 * Classify a just-written memory file. Returns the flag, or null when the fact
 * belongs in Claude memory (process, feedback, or a repo implementation fact)
 * or carries no routable signal. Errs toward flagging: the writing session
 * decides, and a missed fleet fact is the failure mode this exists to prevent.
 */
export function classifyMemory(
  content: string,
  filePath: string,
  fleetSlugs: readonly string[],
): RoutingFlag | null {
  if (path.basename(filePath) === "MEMORY.md") return null;

  const type = frontmatterType(content);
  // feedback = how Claude works; user = who the user is. Both belong in memory.
  if (type === "feedback" || type === "user") return null;
  if (isTicketLog(content, filePath)) return null;

  // Scan the description (where the memory schema puts the one-line fact) as
  // well as the body — a fact stated mainly in the frontmatter would otherwise
  // slip through.
  const text = memoryFields(content).join("\n").trim();
  const slugs = fleetSlugsMentioned(text, fleetSlugs);
  if (slugs.length === 0) return null;

  // A repo implementation fact stays in memory: no agent file takes it. Checked
  // BEFORE both corpus rules, since its prose trips the product-language and
  // two-slug tests by accident.
  if (IMPL_MARKERS.test(text)) return null;
  // A product-level fleet fact: names a fleet entity AND reads product-level
  // ("when to reach", relationship, selection).
  if (PRODUCT_LANG.test(text)) {
    return { route: "corpus", reason: `product-level, mentions ${slugs.slice(0, 4).join("/")} + when-to-reach language` };
  }
  // A cross-repo relationship (two+ entities, no implementation markers, no
  // explicit when-to-reach language) is still product-level.
  if (slugs.length >= 2) {
    return { route: "corpus", reason: `cross-repo relationship: ${slugs.slice(0, 4).join("/")}` };
  }
  return null;
}

/** Folder names under `repos/` or `systems/` that are scaffolding, never an
 *  entity: common words that would otherwise match in every memory note. */
export const SCAFFOLD_NAMES: ReadonlySet<string> = new Set(["contributing", "index", "readme", "template"]);

/** The fleet slugs to match when no corpus checkout answers (CI, a fresh
 *  machine): a snapshot of the vault-ecosystem entity folders, plus
 *  `folkvang`, `mux-control` (formerly `hermod`) and `design-system`, added by
 *  hand because the corpus has no folder for them yet.
 *  The hook reads this list only when the corpus yields no slugs, so where a
 *  corpus is checked out it matches a slug only once the corpus has its
 *  folder; memory_tidy unions this list with the corpus and always matches it. */
export const FALLBACK_SLUGS: readonly string[] = [
  "21stark", "alfred", "apple-developer", "atlas", "bifrost", "design-system",
  "ev-infra-group", "folkvang", "frigg", "heimdall", "hermod", "homebrew-tap",
  "idun", "infra-ai-platform", "infra-sentinel", "kotodama", "lumiere", "meridian",
  "mimir", "mimir-automations", "mux-control", "nastrond", "plume", "sleipnir", "stark-clickup",
  "stark-engineering-labs", "stark-invoices-collector", "stark-personal",
  "stark-showcase", "stark-skills", "stark-slack-indexer", "stark-stream-deck-sdk",
  "stark-tui", "stark-workspace", "tyr", "user-management-agent",
  "workplan-slack-app", "workplan-tools",
];

/** The vault-ecosystem checkout: `$ATLAS_ECOSYSTEM_PATH`, else `~/Code/Vaults/vault-ecosystem`. */
export function defaultCorpusPath(home: string = os.homedir()): string {
  return process.env.ATLAS_ECOSYSTEM_PATH || path.join(home, "Code", "Vaults", "vault-ecosystem");
}

/** Resolve the fleet slug list from a vault-ecosystem checkout, which keeps one
 *  folder per entity: `repos/<slug>/index.md` and `systems/<slug>/index.md`.
 *  Only a kebab-case folder holding an `index.md`, and not in SCAFFOLD_NAMES,
 *  counts, so a stray file or scaffold dir never becomes a slug. Empty when the
 *  corpus is absent or laid out some other way; the caller owns the fallback. */
export function resolveFleetSlugs(corpusPath: string): string[] {
  const out = new Set<string>();
  for (const sub of ["repos", "systems"]) {
    const dir = path.join(corpusPath, sub);
    let names: string[];
    try {
      names = fs.readdirSync(dir);
    } catch {
      continue; // corpus not present on this machine
    }
    for (const slug of names) {
      if (!/^[a-z0-9][a-z0-9-]*$/.test(slug)) continue; // kebab entity slugs only
      if (SCAFFOLD_NAMES.has(slug)) continue;
      if (fs.existsSync(path.join(dir, slug, "index.md"))) out.add(slug);
    }
  }
  return [...out];
}
