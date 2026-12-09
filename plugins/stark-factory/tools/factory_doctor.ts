#!/usr/bin/env node
// factory_doctor.ts — check each part stark-factory needs on this machine, one line each.
//
// The `/stark-factory-doctor` skill runs it in the checkout of the repo the
// operator will work in. Each line is ✅ (passes), ❌ (fails, with its fix),
// ⚠️ (a part the factory can do without is missing, with its fix) or ➖ (does
// not apply). The last line counts the red ones. It only reads: it runs each
// tool's version, sign-in, info or list verb, and compares the Codex skill links.

import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { precheckCli } from "./cli_args_lib.ts";
import { isMainModule } from "./main_module_lib.ts";

const USAGE = `usage: factory_doctor.ts

Check each part that stark-factory needs on this machine, and print one line for
each: ✅ passes, ❌ fails (with its fix), ⚠️ missing but optional (with its fix),
or ➖ does not apply. The last line is "<n> red". Exit 0 with no red line, 1
with one or more. Run it in the checkout of the repo you will work in: one check
reads ticketctl's map of that repo. It changes nothing.

Checks: Claude Code 2.1.287+, the Interview mod (installed and enabled), Node
24+, the plugin's options, gh's sign-in, ticketctl's providers and sign-ins, the
repo's ticket map, valkyrie 0.32.0+ on host contract 1 or 2, ghx, slackctl (with
slack_list on), jq, cmux or tmux, and, with codex on PATH, the Codex skill links
in ~/.agents/skills, and, for each factory launcher, a selected (or pinned)
agent-seats Codex account and a Codex model and effort that idun's config
($IDUN_CONFIG, else ~/.config/idun/config.json) resolves in its recorded
catalog. Launchers that resolve alike share a line.
`;

export interface Run {
  status: number | null;
  stdout: string;
}

/** What the checks read from the machine: injected, so a test runs them with no machine. */
export interface Machine {
  has(cmd: string): boolean;
  run(cmd: string, args: string[]): Run;
  home: string;
  /** `$XDG_CONFIG_HOME`, else `<home>/.config`: the folder of ticketctl's config. */
  configDir: string;
  /** idun's config file, where idun reads it: `$IDUN_CONFIG`, else `<home>/.config/idun/config.json`. */
  idunConfig: string;
  /** The plugin's own skills/ and tools/ folders, real paths. */
  skillsDir: string;
  toolsDir: string;
  readFile(file: string): Buffer | null;
  listDirs(dir: string): string[];
}

export type Mark = "ok" | "bad" | "warn" | "na";
export interface Line {
  mark: Mark;
  text: string;
  fix?: string;
}

const ICON: Record<Mark, string> = { ok: "✅", bad: "❌", warn: "⚠️", na: "➖" };

/** The host contracts of valkyrie the factory reads: 2 adds the agy runtime to 1 (idun `apps/valkyrie/docs/specs/host-contract.md`). */
export const HOST_CONTRACTS = [1, 2] as const;

export function formatLine(l: Line): string {
  return l.fix ? `${ICON[l.mark]} ${l.text}. Fix: ${l.fix}` : `${ICON[l.mark]} ${l.text}`;
}

/** `a.b.c` at or above `min`; false for anything that is not three numbers. */
export function versionAtLeast(version: string, min: [number, number, number]): boolean {
  const m = /^v?(\d+)\.(\d+)\.(\d+)/.exec(version.trim());
  if (!m) return false;
  const v = [Number(m[1]), Number(m[2]), Number(m[3])];
  for (let i = 0; i < 3; i++) {
    if (v[i] !== min[i]) return v[i] > min[i];
  }
  return true;
}

function json(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

export function runChecks(m: Machine): Line[] {
  const lines: Line[] = [];
  const ok = (text: string) => lines.push({ mark: "ok", text });
  const bad = (text: string, fix: string) => lines.push({ mark: "bad", text, fix });
  const warn = (text: string, fix: string) => lines.push({ mark: "warn", text, fix });
  const na = (text: string) => lines.push({ mark: "na", text });

  const claude = m.has("claude") ? m.run("claude", ["--version"]).stdout.trim().split(/\s+/)[0] ?? "" : "";
  if (!claude) bad("claude: not on PATH", "curl -fsSL https://claude.ai/install.sh | bash");
  else if (versionAtLeast(claude, [2, 1, 287])) ok(`claude ${claude}`);
  else bad(`claude ${claude}: older than 2.1.287, which the panes need`, "claude update");

  // The factory asks the operator through the Interview mod's `ask` tool; with no
  // mod it falls back to a `Needs you` line, so a missing mod is only a warning.
  const listed = m.has("claude") ? m.run("claude", ["plugin", "list", "--json"]) : null;
  const plugins = listed?.status === 0 ? json(listed.stdout) : null;
  if (!Array.isArray(plugins)) na("interview: no claude to read it");
  else {
    const entries = (plugins as { id?: unknown; version?: unknown; enabled?: unknown }[]).filter(
      (p) => typeof p?.id === "string" && p.id.startsWith("interview@"),
    );
    const entry = entries.find((p) => p.enabled === true) ?? entries[0];
    const version = typeof entry?.version === "string" ? entry.version : "(no version)";
    const asks = "so the factory asks with a Needs you line";
    if (!entry) warn(`interview: not installed, ${asks}`, "claude plugin install interview@bifrost");
    else if (entry.enabled === true) ok(`interview: ${version} enabled`);
    else warn(`interview: ${entry.id} ${version} is disabled, ${asks}`, `claude plugin enable ${entry.id}`);
  }

  const node = m.has("node") ? m.run("node", ["--version"]).stdout.trim() : "";
  if (!node) bad("node: not on PATH", "brew install node");
  else if (versionAtLeast(node, [24, 0, 0])) ok(`node ${node}`);
  else bad(`node ${node}: older than 24, which the plugin's tools need`, "brew upgrade node");

  let cli = "gh";
  let slack = false;
  const opts = m.run("node", [path.join(m.toolsDir, "factory_options.ts")]);
  const values = opts.status === 0 ? (json(opts.stdout) as Record<string, unknown> | null) : null;
  if (values && typeof values === "object") {
    cli = String(values.code_host_cli ?? "gh");
    slack = values.slack_list === true;
    ok(`options: ${opts.stdout.trim()}`);
  } else bad(`options: the tool in ${m.toolsDir} failed, so each option is its default`, "check node, then reinstall the plugin");

  if (!m.has("gh")) bad("gh: not on PATH", "brew install gh");
  else if (m.run("gh", ["auth", "status"]).status === 0) ok("gh: signed in");
  else bad("gh: not signed in", "gh auth login");

  const cfg = path.join(m.configDir, "ticketctl", "config.toml");
  const hasTicketctl = m.has("ticketctl");
  if (!hasTicketctl) bad("ticketctl: not on PATH", "brew install GetEvinced/tap/ticketctl");
  else {
    const doc = json(m.run("ticketctl", ["providers", "--json"]).stdout) as { providers?: { name?: unknown }[] } | null;
    const provs = (doc?.providers ?? []).map((p) => p?.name).filter((n): n is string => typeof n === "string" && n !== "");
    if (provs.length === 0) {
      bad(
        "ticketctl: providers --json lists no provider (ticketctl older than 0.102.0, or no provider in the config)",
        `brew upgrade GetEvinced/tap/ticketctl, then ticketctl config init and name each provider in ${cfg}`,
      );
    }
    for (const p of provs) {
      const args = provs.length > 1 ? ["user", "me", "--provider", p] : ["user", "me"];
      if (m.run("ticketctl", args).status === 0) ok(`ticketctl: signed in to ${p}`);
      else bad(`ticketctl: no ${p} sign-in`, `set the sign-in of [${p}] in ${cfg}`);
    }
  }

  if (!hasTicketctl) na("repo map: no ticketctl to read it");
  else {
    const info = json(m.run("ticketctl", ["repo", "info", "--json"]).stdout) as { name?: unknown; work_verbs?: unknown } | null;
    const repo = typeof info?.name === "string" ? info.name : "";
    if (info?.work_verbs === true) ok(`repo map: ${repo} has a ticket project`);
    else {
      bad(
        `repo map: ${repo || "this folder"} has no ticket project`,
        `add "${repo || "<repo>"}" = "<Jira project or ClickUp list id>" under [jira.repos] or [clickup.repos] in ${cfg}`,
      );
    }
  }

  if (!m.has("valkyrie")) bad("valkyrie: not on PATH", "brew install GetEvinced/tap/valkyrie");
  else {
    const v = json(m.run("valkyrie", ["--version", "--json"]).stdout) as { version?: unknown; contract?: unknown } | null;
    const version = typeof v?.version === "string" ? v.version : "";
    // Contract 2 adds the agy runtime; the factory reads each field of 1 the same way, and takes an agy worker's null session.
    const contract = HOST_CONTRACTS.find(c => c === v?.contract);
    if (contract !== undefined && /^\d+\.\d+\.\d+$/.test(version) && versionAtLeast(version, [0, 32, 0])) {
      ok(`valkyrie ${version}: host contract ${contract}`);
    } else bad("valkyrie: the factory needs 0.32.0 or later with host contract 1 or 2", "brew upgrade GetEvinced/tap/valkyrie");
  }

  if (m.has("ghx")) ok("ghx: on PATH");
  else if (cli === "ghx") {
    bad("ghx: not on PATH, and code_host_cli is ghx: the workers run ghx pr-open and ghx pr-merge", "brew install GetEvinced/tap/ghx");
  } else warn("ghx: not on PATH, so the Orchestrator skips the branch cleanup of each run", "brew install GetEvinced/tap/ghx");

  if (!slack) na("slackctl: slack_list is off");
  else if (!m.has("slackctl")) bad("slackctl: not on PATH, and slack_list is on", "brew install GetEvinced/tap/slackctl");
  else if (m.run("slackctl", ["auth", "test"]).status === 0) ok("slackctl: the read token works");
  else bad("slackctl: auth test failed, and slack_list is on", "set the read and write tokens in ~/.config/slackctl/config.toml");

  if (m.has("jq")) ok("jq: on PATH");
  else bad("jq: not on PATH", "brew install jq");

  if (m.has("cmux")) ok("terminal: cmux");
  else if (m.has("tmux")) ok("terminal: tmux");
  else bad("terminal: neither cmux nor tmux is on PATH", "brew install tmux");

  const skills = m.listDirs(m.skillsDir);
  if (!m.has("codex")) na("codex: not installed");
  else if (skills.length === 0) bad(`codex: no skill folder in ${m.skillsDir}`, "reinstall the plugin");
  else {
    const missing: string[] = [];
    const other: string[] = [];
    for (const name of skills) {
      const linked = m.readFile(path.join(m.home, ".agents", "skills", name, "SKILL.md"));
      const own = m.readFile(path.join(m.skillsDir, name, "SKILL.md"));
      if (linked === null) missing.push(name);
      else if (own === null || !linked.equals(own)) other.push(name);
    }
    if (missing.length === 0 && other.length === 0) ok("codex: each skill in ~/.agents/skills matches this plugin");
    if (missing.length > 0) {
      bad(
        `codex: not linked: ${missing.join(" ")}`,
        `mkdir -p ~/.agents/skills; for n in ${missing.join(" ")}; do ln -sfn "${m.skillsDir}/$n" ~/.agents/skills/$n; done`,
      );
    }
    if (other.length > 0) {
      bad(`codex: another version of: ${other.join(" ")}`, `update the folder each one links to (ls -l ~/.agents/skills), or link it to ${m.skillsDir}`);
    }
  }

  // valkyrie launches a Codex worker through agent-seats, on the account, model and effort
  // idun's config gives its launcher: a missing account, or a model or effort the recorded
  // catalog does not meet, refuses the launch. Launchers that resolve alike share a line.
  if (!m.has("codex")) {
    na("agent-seats: codex is not installed");
    na("codex model: codex is not installed");
  } else {
    const raw = m.readFile(m.idunConfig);
    const parsed = raw === null ? null : json(raw.toString("utf8"));
    // idun refuses a config whose root is not an object, as it refuses one that is not JSON.
    const cfg = parsed !== null && typeof parsed === "object" && !Array.isArray(parsed) ? (parsed as IdunConfig) : null;
    const per = FACTORY_LAUNCHERS.map((launcher) => ({
      launcher,
      account: codexKey(cfg, launcher, "account", null),
      model: codexKey(cfg, launcher, "model", CODEX_MODEL_DEFAULT),
      effort: codexKey(cfg, launcher, "effort", CODEX_EFFORT_DEFAULT),
    }));

    // A pinned account is the --account valkyrie passes; with no pin, agent-seats runs the selected one.
    const hasSeats = m.has("agent-seats");
    const seatsFix = `${hasSeats ? "" : "brew install GetEvinced/tap/agent-seats, then "}agent-seats codex add <name> (a browser sign-in), then agent-seats codex use <name>`;
    const seats = hasSeats ? m.run("agent-seats", ["codex", "list", "--json"]) : null;
    const list = seats?.status === 0 ? (json(seats.stdout) as { selected?: unknown; accounts?: unknown } | null) : null;
    const selected = typeof list?.selected === "string" ? list.selected : "";
    const accounts = Array.isArray(list?.accounts) ? (list.accounts as { name?: unknown }[]).map((a) => a?.name) : [];
    for (const { label, item, source } of byValue(per, (p) => [p.account])) {
      const name = `agent-seats${label}`;
      const pin = item.account;
      if (pin.value !== null && accounts.includes(pin.value)) ok(`${name}: Codex account ${pin.value} is pinned (${source((p) => p.account)})`);
      else if (pin.value === null && selected !== "" && accounts.includes(selected)) ok(`${name}: Codex account ${selected} is selected`);
      else if (!hasSeats) bad(`${name}: not on PATH, and valkyrie runs each Codex worker through it`, seatsFix);
      else if (list === null) bad(`${name}: codex list --json failed, so no Codex account is selected`, seatsFix);
      else if (pin.value !== null) {
        bad(
          `${name}: the pinned Codex account ${pin.value} (${source((p) => p.account)}) is not in agent-seats' list, so valkyrie cannot launch a Codex worker`,
          `agent-seats codex add ${pin.value} (a browser sign-in), or unset ${source((p) => p.account)} in ${m.idunConfig}`,
        );
      } else bad(`${name}: no Codex account is selected, so valkyrie cannot launch a Codex worker`, seatsFix);
    }

    const syncFix = `${m.has("idun") ? "" : "brew install GetEvinced/tap/idun, then "}idun agents sync --yes`;
    const catalog = catalogOf(cfg);
    if (raw !== null && cfg === null) {
      bad(`codex model: ${m.idunConfig} is not ${parsed === null ? "valid JSON" : "a JSON object"}`, `fix the JSON in ${m.idunConfig}`);
    } else {
      for (const { label, item, source } of byValue(per, (p) => [p.model, p.effort])) {
        const name = `codex model${label}`;
        const model = item.model.value;
        const effort = item.effort.value;
        const family = model === null ? null : selectorFamily(model);
        const resolved = family === null ? model : newestOfFamily(family, catalog, effort);
        const entry = Array.isArray(catalog) && resolved !== null
          ? (catalog as { slug?: unknown; reasoningLevels?: unknown }[]).find((e) => e?.slug === resolved)
          : undefined;
        if (model === null) ok(`${name}: null, so Codex picks its own`);
        else if (family === null && model.startsWith("newest:")) {
          bad(`${name}: ${model} is not a newest:<family> selector`, `set ${source((p) => p.model)} in ${m.idunConfig} to a model or newest:<family>, such as newest:sol`);
        } else if (family !== null && raw === null) bad(`${name}: no idun config at ${m.idunConfig}, so ${model} matches no model`, syncFix);
        else if (family !== null && resolved === null) {
          bad(`${name}: ${model} matches no unhidden gpt-<version>-${family} in idun's catalog (agents.installed.codex.models)`, syncFix);
        } else if (Array.isArray(catalog) && entry === undefined) {
          // valkyrie refuses a model that a recorded catalog does not list.
          bad(`${name}: ${model} is not in idun's catalog (agents.installed.codex.models)`, syncFix);
        } else if (entry !== undefined && effort !== null && !(Array.isArray(entry.reasoningLevels) && entry.reasoningLevels.includes(effort))) {
          bad(`${name}: ${resolved} does not list effort ${effort} (${source((p) => p.effort)}) in idun's catalog`, syncFix);
        } else if (family !== null) ok(`${name}: ${model} matches an unhidden model in idun's catalog`);
        else ok(`${name}: ${model}`);
      }
    }
  }
  return lines;
}

/** The launchers that start a factory worker, each of which may run on Codex. */
const FACTORY_LAUNCHERS = ["orchestrator", "executor", "solo-agent", "supervisor"] as const;

/** A Codex key of one launcher: its value (null is no value) and the key it came from. */
interface CodexSetting {
  value: string | null;
  source: string;
}

type CodexLayer = { model?: unknown; effort?: unknown; account?: unknown };

/** The parts of idun's config the Codex checks read. */
interface IdunConfig {
  agents?: { codex?: CodexLayer; launchers?: Record<string, { codex?: CodexLayer } | undefined> };
}

/**
 * One Codex key of a launcher, as idun layers it: `agents.launchers.<cmd>.codex`, else
 * `agents.codex`, else idun's default. An explicit null is a value: no pin, or Codex picks.
 */
function codexKey(cfg: IdunConfig | null, launcher: string, key: keyof CodexLayer, fallback: string | null): CodexSetting {
  const layers: [string, CodexLayer | undefined][] = [
    [`agents.launchers.${launcher}.codex.${key}`, cfg?.agents?.launchers?.[launcher]?.codex],
    [`agents.codex.${key}`, cfg?.agents?.codex],
  ];
  for (const [source, layer] of layers) {
    const v = layer?.[key];
    if (v === null || (typeof v === "string" && v !== "")) return { value: v, source };
  }
  return { value: fallback, source: `idun's default ${key}` };
}

/**
 * Launchers grouped by the values of their settings: one group has no label, else each
 * names its launchers. `source` names the keys a setting came from across the group.
 */
function byValue<T extends { launcher: string }>(
  items: T[],
  key: (t: T) => CodexSetting[],
): { label: string; item: T; source: (pick: (t: T) => CodexSetting) => string }[] {
  const groups = new Map<string, T[]>();
  for (const t of items) {
    const k = JSON.stringify(key(t).map((s) => s.value));
    groups.set(k, [...(groups.get(k) ?? []), t]);
  }
  return [...groups.values()].map((g) => ({
    label: groups.size > 1 ? ` (${g.map((t) => t.launcher).join(", ")})` : "",
    item: g[0]!,
    source: (pick) => [...new Set(g.map((t) => pick(t).source))].join(", "),
  }));
}

/** The Codex model and effort valkyrie launches on when idun's config names none (idun's model_defaults.json). */
export const CODEX_MODEL_DEFAULT = "newest:sol";
export const CODEX_EFFORT_DEFAULT = "xhigh";

/** The family of a `newest:<family>` selector, as idun reads it, or null for any other value. */
export function selectorFamily(model: string): string | null {
  return /^newest:([a-z][a-z0-9]*(?:-[a-z0-9]+)*)$/.exec(model)?.[1] ?? null;
}

function catalogOf(cfg: unknown): unknown {
  const installed = (cfg as { agents?: { installed?: { codex?: { models?: unknown } } } } | null)?.agents?.installed;
  return installed?.codex?.models;
}

/**
 * The model a `newest:<family>` selector resolves to in a recorded Codex catalog, as idun
 * resolves it: the newest entry whose slug is `gpt-<version>-<family>` and whose visibility
 * is not `hide`, preferring one that lists `effort`; null when none is. An entry of any
 * other shape is skipped.
 */
export function newestOfFamily(family: string, models: unknown, effort: string | null): string | null {
  if (!Array.isArray(models)) return null;
  type Best = { slug: string; version: number[] } | null;
  const newer = (best: Best, version: number[]) => {
    if (best === null) return true;
    for (let i = 0; i < Math.max(version.length, best.version.length); i++) {
      const diff = (version[i] ?? 0) - (best.version[i] ?? 0);
      if (diff !== 0) return diff > 0;
    }
    return false;
  };
  let any: Best = null;
  let withEffort: Best = null;
  for (const e of models as ({ slug?: unknown; visibility?: unknown; reasoningLevels?: unknown } | null)[]) {
    if (typeof e?.slug !== "string" || e.visibility === "hide") continue;
    const match = /^gpt-(\d+(?:\.\d+)*)-([a-z][a-z0-9]*(?:-[a-z0-9]+)*)$/.exec(e.slug);
    if (match?.[2] !== family) continue;
    const version = match[1]!.split(".").map(Number);
    if (newer(any, version)) any = { slug: e.slug, version };
    if (effort !== null && Array.isArray(e.reasoningLevels) && e.reasoningLevels.includes(effort) && newer(withEffort, version)) {
      withEffort = { slug: e.slug, version };
    }
  }
  return (withEffort ?? any)?.slug ?? null;
}

/** idun's config path, as idun resolves it: a trimmed `$IDUN_CONFIG` (a leading `~/` is home), else the default. */
export function idunConfigPath(env: NodeJS.ProcessEnv, home: string): string {
  const set = env.IDUN_CONFIG?.trim();
  if (!set) return path.join(home, ".config", "idun", "config.json");
  if (set === "~") return home;
  return set.startsWith("~/") ? path.join(home, set.slice(2)) : set;
}

function onPath(cmd: string): boolean {
  return (process.env.PATH ?? "").split(path.delimiter).some((dir) => {
    if (!dir) return false;
    try {
      fs.accessSync(path.join(dir, cmd), fs.constants.X_OK);
      return true;
    } catch {
      return false;
    }
  });
}

export function realMachine(): Machine {
  const toolsDir = path.dirname(fileURLToPath(import.meta.url));
  return {
    has: onPath,
    run(cmd, args) {
      const r = spawnSync(cmd, args, { encoding: "utf8", timeout: 30_000, stdio: ["ignore", "pipe", "ignore"] });
      return { status: r.error ? null : r.status, stdout: r.stdout ?? "" };
    },
    home: os.homedir(),
    configDir: process.env.XDG_CONFIG_HOME || path.join(os.homedir(), ".config"),
    idunConfig: idunConfigPath(process.env, os.homedir()),
    skillsDir: path.join(path.dirname(toolsDir), "skills"),
    toolsDir,
    readFile(file) {
      try {
        return fs.readFileSync(file);
      } catch {
        return null;
      }
    },
    listDirs(dir) {
      try {
        return fs.readdirSync(dir, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name).sort();
      } catch {
        return [];
      }
    },
  };
}

export function main(argv: string[]): number {
  precheckCli(argv, {}, USAGE);
  const lines = runChecks(realMachine());
  for (const l of lines) console.log(formatLine(l));
  const red = lines.filter((l) => l.mark === "bad").length;
  console.log(`${red} red`);
  return red === 0 ? 0 : 1;
}

if (isMainModule(import.meta.url)) {
  process.exit(main(process.argv.slice(2)));
}
