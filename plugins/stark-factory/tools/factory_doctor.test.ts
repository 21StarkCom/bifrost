import assert from "node:assert/strict";
import { test } from "node:test";
import { type Machine, type Run, formatLine, runChecks, versionAtLeast } from "./factory_doctor.ts";

const OK: Run = { status: 0, stdout: "" };
const FAIL: Run = { status: 1, stdout: "" };

/** A machine where each tool is present and green, with the answers overridable per command line. */
function machine(over: Partial<Machine> & { answers?: Record<string, Run>; missing?: string[]; files?: Record<string, string> } = {}): Machine {
  const answers: Record<string, Run> = {
    "claude --version": { status: 0, stdout: "2.1.334 (Claude Code)\n" },
    "claude plugin list --json": { status: 0, stdout: JSON.stringify([{ id: "interview@bifrost", version: "0.3.0", enabled: true }]) },
    "node --version": { status: 0, stdout: "v24.1.0\n" },
    "node /p/tools/factory_options.ts": { status: 0, stdout: '{"max_workers":3,"code_host_cli":"gh","slack_list":false}\n' },
    "gh auth status": OK,
    "ticketctl providers --json": { status: 0, stdout: JSON.stringify({ providers: [{ name: "jira" }, { name: "clickup" }] }) },
    "ticketctl user me --provider jira": OK,
    "ticketctl user me --provider clickup": OK,
    "ticketctl repo info --json": { status: 0, stdout: JSON.stringify({ name: "bifrost", work_verbs: true }) },
    "valkyrie --version --json": { status: 0, stdout: '{"version":"0.32.0","contract":1}' },
    "slackctl auth test": OK,
    ...over.answers,
  };
  const files: Record<string, string> = {
    "/p/skills/executor/SKILL.md": "x",
    "/h/.agents/skills/executor/SKILL.md": "x",
    ...over.files,
  };
  return {
    has: (cmd) => !(over.missing ?? []).includes(cmd),
    run: (cmd, args) => answers[[cmd, ...args].join(" ")] ?? FAIL,
    home: "/h",
    configDir: "/h/.config",
    skillsDir: "/p/skills",
    toolsDir: "/p/tools",
    readFile: (f) => (f in files ? Buffer.from(files[f]!) : null),
    listDirs: () => ["executor"],
    ...over,
  };
}

const text = (m: Machine) => runChecks(m).map(formatLine);
const red = (m: Machine) => runChecks(m).filter((l) => l.mark === "bad").map((l) => l.text);

test("versionAtLeast compares three numbers, with or without a v", () => {
  assert.ok(versionAtLeast("2.1.287", [2, 1, 287]));
  assert.ok(versionAtLeast("2.2.0", [2, 1, 287]));
  assert.ok(!versionAtLeast("2.1.286", [2, 1, 287]));
  assert.ok(versionAtLeast("v24.0.0", [24, 0, 0]));
  assert.ok(!versionAtLeast("v22.9.9", [24, 0, 0]));
  assert.ok(!versionAtLeast("dev", [0, 28, 0]));
});

test("a green machine prints no red line, one sign-in line per provider, and ➖ for an off Slack List", () => {
  const lines = text(machine());
  assert.deepEqual(red(machine()), []);
  assert.ok(lines.includes("✅ ticketctl: signed in to jira") && lines.includes("✅ ticketctl: signed in to clickup"));
  assert.ok(lines.includes("✅ valkyrie 0.32.0: host contract 1"));
  assert.ok(lines.includes("➖ slackctl: slack_list is off"));
  assert.ok(lines.includes("✅ codex: each skill in ~/.agents/skills matches this plugin"));
});

test("one provider signs in with no --provider", () => {
  const m = machine({
    answers: {
      "ticketctl providers --json": { status: 0, stdout: JSON.stringify({ providers: [{ name: "jira" }] }) },
      "ticketctl user me": OK,
    },
  });
  assert.deepEqual(red(m), []);
});

test("a valkyrie older than 0.32.0 is red on host contract 1: the orchestrator's watch passes --stall", () => {
  const lines = text(machine({ answers: { "valkyrie --version --json": { status: 0, stdout: '{"version":"0.31.0","contract":1}' } } }));
  assert.ok(lines.includes("❌ valkyrie: the factory needs 0.32.0 or later with host contract 1. Fix: brew upgrade GetEvinced/tap/valkyrie"));
});

test("old tools, a missing sign-in and a wrong host contract are red, each with its fix", () => {
  const m = machine({
    answers: {
      "claude --version": { status: 0, stdout: "2.1.200 (Claude Code)" },
      "ticketctl user me --provider clickup": FAIL,
      "valkyrie --version --json": { status: 0, stdout: '{"version":"0.29.0","contract":2}' },
      "ticketctl repo info --json": { status: 0, stdout: JSON.stringify({ name: "bifrost", work_verbs: false }) },
    },
  });
  const lines = text(m);
  assert.ok(lines.includes("❌ claude 2.1.200: older than 2.1.287, which the panes need. Fix: claude update"));
  assert.ok(lines.some((l) => l.startsWith("❌ ticketctl: no clickup sign-in. Fix: set the sign-in of [clickup] in ")));
  assert.ok(lines.includes("❌ valkyrie: the factory needs 0.32.0 or later with host contract 1. Fix: brew upgrade GetEvinced/tap/valkyrie"));
  assert.ok(lines.some((l) => l.startsWith('❌ repo map: bifrost has no ticket project. Fix: add "bifrost" = ')));
  assert.equal(red(m).length, 4);
});

test("ghx is red only when code_host_cli names it, else a warning", () => {
  assert.deepEqual(runChecks(machine({ missing: ["ghx"] })).find((l) => l.text.startsWith("ghx"))?.mark, "warn");
  const m = machine({
    missing: ["ghx"],
    answers: { "node /p/tools/factory_options.ts": { status: 0, stdout: '{"max_workers":3,"code_host_cli":"ghx","slack_list":true}' } },
  });
  assert.deepEqual(red(m), ["ghx: not on PATH, and code_host_cli is ghx: the workers run ghx pr-open and ghx pr-merge"]);
  assert.ok(text(m).includes("✅ slackctl: the read token works"));
});

test("a failed options tool is red, and the options fall to their defaults", () => {
  const m = machine({ missing: ["ghx"], answers: { "node /p/tools/factory_options.ts": FAIL } });
  assert.deepEqual(red(m), ["options: the tool in /p/tools failed, so each option is its default"]);
  assert.equal(runChecks(m).find((l) => l.text.startsWith("ghx"))?.mark, "warn");
});

test("missing tools are red, and the repo map does not apply with no ticketctl", () => {
  const m = machine({ missing: ["gh", "ticketctl", "valkyrie", "jq", "cmux", "tmux", "codex"] });
  assert.deepEqual(red(m), [
    "gh: not on PATH",
    "ticketctl: not on PATH",
    "valkyrie: not on PATH",
    "jq: not on PATH",
    "terminal: neither cmux nor tmux is on PATH",
  ]);
  assert.ok(text(m).includes("➖ repo map: no ticketctl to read it"));
  assert.ok(text(m).includes("➖ codex: not installed"));
});

test("a Codex skill that is not linked, or links another version, is red", () => {
  const notLinked = machine({ readFile: (f) => (f.startsWith("/p/") ? Buffer.from("x") : null) });
  assert.ok(red(notLinked).includes("codex: not linked: executor"));
  const other = machine({ files: { "/h/.agents/skills/executor/SKILL.md": "y" } });
  assert.ok(red(other).includes("codex: another version of: executor"));
});

test("a skills folder that lists no skill is red, not a match", () => {
  assert.deepEqual(red(machine({ listDirs: () => [] })), ["codex: no skill folder in /p/skills"]);
});

const plugins = (entries: unknown): Record<string, Run> => ({
  "claude plugin list --json": { status: 0, stdout: JSON.stringify(entries) },
});
const interview = (m: Machine) => text(m).filter((l) => l.includes("interview:"));

test("an enabled Interview mod is one green line, right after the Claude Code line", () => {
  const lines = text(machine());
  assert.deepEqual(interview(machine()), ["✅ interview: 0.3.0 enabled"]);
  assert.equal(lines.indexOf("✅ interview: 0.3.0 enabled"), lines.indexOf("✅ claude 2.1.334") + 1);
});

test("a disabled Interview mod is a warning with its enable command, and adds no red", () => {
  const m = machine({ answers: plugins([{ id: "interview@bifrost", version: "0.3.0", enabled: false }]) });
  assert.deepEqual(interview(m), [
    "⚠️ interview: interview@bifrost 0.3.0 is disabled, so the factory asks with a Needs you line. Fix: claude plugin enable interview@bifrost",
  ]);
  assert.deepEqual(red(m), []);
});

test("a missing Interview mod is a warning with its install command, and adds no red", () => {
  const m = machine({ answers: plugins([{ id: "stark-factory@bifrost", version: "0.10.1", enabled: true }]) });
  assert.deepEqual(interview(m), [
    "⚠️ interview: not installed, so the factory asks with a Needs you line. Fix: claude plugin install interview@bifrost",
  ]);
  assert.deepEqual(red(m), []);
});

test("the Interview line does not apply when no claude can list the plugins", () => {
  const none = ["➖ interview: no claude to read it"];
  assert.deepEqual(interview(machine({ missing: ["claude"] })), none);
  assert.deepEqual(interview(machine({ answers: { "claude plugin list --json": FAIL } })), none);
  assert.deepEqual(interview(machine({ answers: { "claude plugin list --json": { status: 0, stdout: "Installed plugins:\n" } } })), none);
  assert.deepEqual(interview(machine({ answers: plugins({ plugins: [] }) })), none);
});

test("of two Interview entries, the enabled one wins, else the first", () => {
  const second = machine({
    answers: plugins([
      { id: "interview@old", version: "0.1.0", enabled: false },
      { id: "interview@bifrost", version: "0.3.0", enabled: true },
    ]),
  });
  assert.deepEqual(interview(second), ["✅ interview: 0.3.0 enabled"]);
  const neither = machine({
    answers: plugins([
      { id: "interview@old", version: "0.1.0", enabled: false },
      { id: "interview@bifrost", version: "0.3.0", enabled: false },
    ]),
  });
  assert.ok(interview(neither)[0]?.endsWith("Fix: claude plugin enable interview@old"));
});

test("ticketctl's config path comes from the machine's config folder", () => {
  const m = machine({ answers: { "ticketctl user me --provider clickup": FAIL } });
  assert.ok(text(m).includes("❌ ticketctl: no clickup sign-in. Fix: set the sign-in of [clickup] in /h/.config/ticketctl/config.toml"));
});
