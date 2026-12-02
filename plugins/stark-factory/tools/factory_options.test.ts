import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { test } from "node:test";
import { type OptionSpec, coerceOption, installMarketplace, resolveOptions, storedOptions } from "./factory_options.ts";

const tool = path.join(import.meta.dirname, "factory_options.ts");
const manifest = JSON.parse(
  fs.readFileSync(path.join(import.meta.dirname, "..", ".claude-plugin", "plugin.json"), "utf8"),
) as { name: string; userConfig: Record<string, OptionSpec> };

// Each run gets its own HOME and CLAUDE_CONFIG_DIR, so the real settings stay out of it.
function run(settings: unknown, ...args: string[]) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "factory-options-"));
  const config = path.join(dir, "claude");
  fs.mkdirSync(config);
  if (settings !== undefined) {
    fs.writeFileSync(path.join(config, "settings.json"), typeof settings === "string" ? settings : JSON.stringify(settings));
  }
  try {
    const r = spawnSync(process.execPath, [tool, ...args], {
      cwd: dir, env: { HOME: dir, PATH: "/usr/bin:/bin", CLAUDE_CONFIG_DIR: config }, encoding: "utf8", timeout: 30_000,
    });
    return { status: r.status, stdout: r.stdout, stderr: r.stderr };
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

test("plugin.json declares the three options the skills read, with the defaults they name", () => {
  assert.equal(manifest.name, "stark-factory");
  assert.deepEqual(Object.keys(manifest.userConfig).sort(), ["code_host_cli", "max_workers", "slack_list"]);
  assert.equal(manifest.userConfig.max_workers!.default, 3);
  assert.equal(manifest.userConfig.code_host_cli!.default, "gh");
  assert.equal(manifest.userConfig.slack_list!.default, false);
});

test("no settings file prints each default", () => {
  const r = run(undefined);
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(JSON.parse(r.stdout), { max_workers: 3, code_host_cli: "gh", slack_list: false });
  assert.equal(r.stderr, "");
});

test("the values that claude plugin configure stores win over the defaults", () => {
  const r = run({ pluginConfigs: { "stark-factory@bifrost": { options: { max_workers: 5, code_host_cli: "ghx", slack_list: true } } } });
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(JSON.parse(r.stdout), { max_workers: 5, code_host_cli: "ghx", slack_list: true });
});

test("an option left out keeps its default", () => {
  const r = run({ pluginConfigs: { "stark-factory@bifrost": { options: { max_workers: 5 } } } });
  assert.deepEqual(JSON.parse(r.stdout), { max_workers: 5, code_host_cli: "gh", slack_list: false });
});

test("another plugin's entry and another marketplace's name are read by the plugin's name", () => {
  const r = run({ pluginConfigs: {
    "other@bifrost": { options: { max_workers: 7 } },
    "stark-factory@team-market": { options: { max_workers: 6 } },
  } });
  assert.equal(JSON.parse(r.stdout).max_workers, 6);
});

test("a bad value is the default, with a note on stderr", () => {
  const r = run({ pluginConfigs: { "stark-factory@bifrost": { options: { max_workers: 12, code_host_cli: "hub", slack_list: "yes" } } } });
  assert.equal(r.status, 0);
  assert.deepEqual(JSON.parse(r.stdout), { max_workers: 3, code_host_cli: "gh", slack_list: false });
  assert.match(r.stderr, /max_workers: 12 does not fit/);
  assert.match(r.stderr, /code_host_cli: "hub" does not fit/);
  assert.match(r.stderr, /slack_list: "yes" does not fit/);
});

test("unparsable settings print each default and say why", () => {
  const r = run("{not json");
  assert.equal(r.status, 0);
  assert.deepEqual(JSON.parse(r.stdout), { max_workers: 3, code_host_cli: "gh", slack_list: false });
  assert.match(r.stderr, /is not readable JSON/);
});

test("get prints one value, bare", () => {
  const settings = { pluginConfigs: { "stark-factory@bifrost": { options: { max_workers: 5, slack_list: true } } } };
  assert.equal(run(settings, "get", "max_workers").stdout, "5\n");
  assert.equal(run(settings, "get", "code_host_cli").stdout, "gh\n");
  assert.equal(run(settings, "get", "slack_list").stdout, "true\n");
});

test("a bad argument exits 2 with the usage, and help exits 0 before any read", () => {
  for (const args of [["get"], ["get", "nope"], ["set", "max_workers"], ["--json"], ["get", "max_workers", "extra"]]) {
    const r = run(undefined, ...args);
    assert.equal(r.status, 2, `${args.join(" ")}: ${r.stdout}${r.stderr}`);
  }
  for (const args of [["--help"], ["-h"], ["help"]]) {
    const r = run("{not json", ...args);
    assert.equal(r.status, 0);
    assert.match(r.stdout, /^usage: factory_options\.ts/);
    assert.equal(r.stderr, "");
  }
});

test("coerceOption reads the string forms that a settings file can hold", () => {
  const n: OptionSpec = { type: "number", default: 3, min: 1, max: 8 };
  assert.equal(coerceOption(n, "5"), 5);
  assert.equal(coerceOption(n, 2.5), null);
  assert.equal(coerceOption(n, 0), null);
  assert.equal(coerceOption(n, "x"), null);
  const b: OptionSpec = { type: "boolean", default: false };
  assert.equal(coerceOption(b, "true"), true);
  assert.equal(coerceOption(b, false), false);
  assert.equal(coerceOption(b, 1), null);
  const s: OptionSpec = { type: "string", default: "gh", options: ["gh", "ghx"] };
  assert.equal(coerceOption(s, "ghx"), "ghx");
  assert.equal(coerceOption(s, 1), null);
});

test("installMarketplace reads the marketplace of a cache install, and null elsewhere", () => {
  assert.equal(installMarketplace("/u/.claude/plugins/cache/bifrost/stark-factory/0.7.0", "stark-factory"), "bifrost");
  assert.equal(installMarketplace("/u/Code/bifrost/plugins/stark-factory", "stark-factory"), null);
  assert.equal(installMarketplace("/u/.claude/plugins/cache/bifrost/other/0.7.0", "stark-factory"), null);
});

test("storedOptions and resolveOptions survive odd settings shapes", () => {
  assert.deepEqual(storedOptions(null, "stark-factory"), { id: null, options: undefined });
  assert.deepEqual(storedOptions({ pluginConfigs: [] }, "stark-factory"), { id: null, options: undefined });
  assert.deepEqual(storedOptions({ pluginConfigs: { "stark-factory@x": {} } }, "stark-factory"), { id: "stark-factory@x", options: undefined });
  assert.deepEqual(storedOptions({ pluginConfigs: { "stark-factory-progress@x": { options: { a: 1 } } } }, "stark-factory"), { id: null, options: undefined });
  const both = { pluginConfigs: {
    "stark-factory@a-old": { options: { max_workers: 2 } },
    "stark-factory@bifrost": { options: { max_workers: 6 } },
  } };
  assert.equal(storedOptions(both, "stark-factory", "bifrost").id, "stark-factory@bifrost");
  assert.equal(storedOptions(both, "stark-factory", "gone").id, "stark-factory@a-old");
  assert.equal(storedOptions(both, "stark-factory").id, "stark-factory@a-old");
  const { values, notes } = resolveOptions(manifest.userConfig, { max_workers: "", slack_list: null });
  assert.deepEqual(values, { max_workers: 3, code_host_cli: "gh", slack_list: false });
  assert.deepEqual(notes, []);
});
