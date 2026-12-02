#!/usr/bin/env node
// factory_options.ts — print the plugin's options, so Claude and Codex read the same values.
//
// Claude Code keeps the values of a plugin's `userConfig` in its user settings,
// `$CLAUDE_CONFIG_DIR/settings.json` (default `~/.claude/settings.json`), under
// `pluginConfigs["<plugin>@<marketplace>"].options`. The options dialog and
// `claude plugin configure` write that entry. Claude also fills
// `${user_config.KEY}` in skill text, but Codex fills nothing, so both
// runtimes run this tool instead. A value that is missing, of the wrong type
// or out of range is the default that `.claude-plugin/plugin.json` declares.
//
// It reads only: the plugin's own plugin.json and that one settings file.

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { precheckCli } from "./cli_args_lib.ts";
import { isMainModule } from "./main_module_lib.ts";

const USAGE = `usage: factory_options.ts [get <option>]

Print the options of this plugin as Claude Code stores them, with the default
of each option that has no valid value. Claude and Codex both read them here.

  (no verb)       print one JSON object of every option and its value
  get <option>    print the value of one option, bare

Source: pluginConfigs["<plugin>@<marketplace>"].options in
$CLAUDE_CONFIG_DIR/settings.json (default ~/.claude/settings.json), which the
options dialog and \`claude plugin configure\` write. The entry of the
marketplace this copy was installed from comes first. The defaults, types and
bounds come from userConfig in the plugin's .claude-plugin/plugin.json.
`;

export interface OptionSpec {
  type: "number" | "string" | "boolean";
  default: number | string | boolean;
  min?: number;
  max?: number;
  options?: string[];
}

export type OptionValues = Record<string, number | string | boolean>;

/** One option's stored value, checked against its spec; null when it does not fit. */
export function coerceOption(spec: OptionSpec, raw: unknown): number | string | boolean | null {
  if (spec.type === "number") {
    const n = typeof raw === "number" ? raw : typeof raw === "string" && raw.trim() !== "" ? Number(raw) : NaN;
    if (!Number.isInteger(n)) return null;
    if (spec.min !== undefined && n < spec.min) return null;
    if (spec.max !== undefined && n > spec.max) return null;
    return n;
  }
  if (spec.type === "boolean") {
    if (typeof raw === "boolean") return raw;
    if (raw === "true") return true;
    if (raw === "false") return false;
    return null;
  }
  if (typeof raw !== "string") return null;
  if (spec.options && !spec.options.includes(raw)) return null;
  return raw;
}

/** Each option's value: the stored one when it fits its spec, else its default. */
export function resolveOptions(
  specs: Record<string, OptionSpec>,
  stored: Record<string, unknown> | undefined,
): { values: OptionValues; notes: string[] } {
  const values: OptionValues = {};
  const notes: string[] = [];
  for (const [key, spec] of Object.entries(specs)) {
    const raw = stored?.[key];
    if (raw === undefined || raw === null || raw === "") {
      values[key] = spec.default;
      continue;
    }
    const value = coerceOption(spec, raw);
    if (value === null) {
      notes.push(`${key}: ${JSON.stringify(raw)} does not fit its ${spec.type} option, so it is ${JSON.stringify(spec.default)}`);
      values[key] = spec.default;
    } else values[key] = value;
  }
  return { values, notes };
}

/**
 * The stored options of `plugin`: the `<plugin>@<marketplace>` entry of the
 * marketplace this copy was installed from, when that is known and stored;
 * else the first `<plugin>@…` entry of pluginConfigs, by name. Claude leaves an
 * uninstalled plugin's entry in place, so the installed marketplace comes first.
 */
export function storedOptions(
  settings: unknown,
  plugin: string,
  marketplace?: string | null,
): { id: string | null; options: Record<string, unknown> | undefined } {
  const configs = (settings as { pluginConfigs?: unknown } | null)?.pluginConfigs;
  if (!configs || typeof configs !== "object" || Array.isArray(configs)) return { id: null, options: undefined };
  const own = marketplace ? `${plugin}@${marketplace}` : null;
  const id = own && Object.hasOwn(configs, own)
    ? own
    : Object.keys(configs).sort().find((k) => k.startsWith(`${plugin}@`)) ?? null;
  if (!id) return { id: null, options: undefined };
  const options = (configs as Record<string, { options?: unknown }>)[id]?.options;
  return { id, options: options && typeof options === "object" ? (options as Record<string, unknown>) : undefined };
}

function readJson(file: string): unknown {
  return JSON.parse(fs.readFileSync(file, "utf8"));
}

/**
 * The marketplace of an install under `…/plugins/cache/<marketplace>/<plugin>/<version>`,
 * or null for any other layout, such as a checkout or a Codex link.
 */
export function installMarketplace(pluginRoot: string, plugin: string): string | null {
  const pluginDir = path.dirname(pluginRoot);
  const marketDir = path.dirname(pluginDir);
  if (path.basename(pluginDir) !== plugin || path.basename(path.dirname(marketDir)) !== "cache") return null;
  return path.basename(marketDir);
}

function settingsFile(): string {
  const dir = process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), ".claude");
  return path.join(dir, "settings.json");
}

export function main(argv: string[]): number {
  const { positionals } = precheckCli(argv, { positionals: 2 }, USAGE);
  const [verb, key] = positionals;
  if (verb !== undefined && verb !== "get") {
    process.stderr.write(`unknown argument: ${verb}\n${USAGE}`);
    return 2;
  }
  if (verb === "get" && key === undefined) {
    process.stderr.write(`get needs a value: the option's name\n${USAGE}`);
    return 2;
  }
  if (verb === undefined && key !== undefined) {
    process.stderr.write(`unexpected positional argument: ${key}\n${USAGE}`);
    return 2;
  }

  const pluginRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  let manifest: { name?: string; userConfig?: Record<string, OptionSpec> };
  try {
    manifest = readJson(path.join(pluginRoot, ".claude-plugin", "plugin.json")) as typeof manifest;
  } catch (err) {
    process.stderr.write(`factory_options: cannot read the plugin's plugin.json: ${(err as Error).message}\n`);
    return 1;
  }
  const specs = manifest.userConfig ?? {};
  if (key !== undefined && !(key in specs)) {
    process.stderr.write(`unknown option: ${key}; the options are ${Object.keys(specs).join(", ")}\n`);
    return 2;
  }

  let settings: unknown = null;
  const file = settingsFile();
  try {
    settings = readJson(file);
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== "ENOENT") {
      process.stderr.write(`factory_options: ${file} is not readable JSON, so each option is its default: ${(err as Error).message}\n`);
    }
  }
  const plugin = manifest.name ?? "";
  const { options } = storedOptions(settings, plugin, installMarketplace(pluginRoot, plugin));
  const { values, notes } = resolveOptions(specs, options);
  for (const note of notes) process.stderr.write(`factory_options: ${note}\n`);

  if (key !== undefined) console.log(String(values[key]));
  else console.log(JSON.stringify(values));
  return 0;
}

if (isMainModule(import.meta.url)) {
  process.exit(main(process.argv.slice(2)));
}
