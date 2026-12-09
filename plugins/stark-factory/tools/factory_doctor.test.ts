import assert from "node:assert/strict";
import { test } from "node:test";
import {
  type Machine,
  type Run,
  formatLine,
  idunConfigPath,
  newestOfFamily,
  runChecks,
  selectorFamily,
  versionAtLeast,
} from "./factory_doctor.ts";

const OK: Run = { status: 0, stdout: "" };
const FAIL: Run = { status: 1, stdout: "" };
const IDUN = "/h/.config/idun/config.json";

/** `agent-seats codex list --json`'s answer: the selected account and the listed ones. */
const seats = (selected: string | null, accounts: { name: string }[]): Run => ({
  status: 0,
  stdout: JSON.stringify({ version: 1, selected, accounts }),
});

/** idun's config: `agents.codex.model` (left out when undefined), more `agents.codex` keys, and the recorded Codex catalog. */
const idun = (model: string | null | undefined, models: unknown, codex: Record<string, unknown> = {}): string =>
  JSON.stringify({ agents: { codex: { ...(model === undefined ? {} : { model }), ...codex }, installed: { codex: { version: "0.200.0", models } } } });
/** The efforts a fixture model lists: the default effort, xhigh, among them. */
const LEVELS = ["high", "xhigh"];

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
    "agent-seats codex list --json": seats("work", [{ name: "work" }]),
    ...over.answers,
  };
  const files: Record<string, string> = {
    "/p/skills/executor/SKILL.md": "x",
    "/h/.agents/skills/executor/SKILL.md": "x",
    [IDUN]: idun("newest:sol", [{ slug: "gpt-6.2-sol", visibility: "list", reasoningLevels: LEVELS }]),
    ...over.files,
  };
  return {
    has: (cmd) => !(over.missing ?? []).includes(cmd),
    run: (cmd, args) => answers[[cmd, ...args].join(" ")] ?? FAIL,
    home: "/h",
    configDir: "/h/.config",
    idunConfig: IDUN,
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
  assert.ok(lines.includes("❌ valkyrie: the factory needs 0.32.0 or later with host contract 1 or 2. Fix: brew upgrade GetEvinced/tap/valkyrie"));
});

test("a valkyrie on host contract 2, which adds the agy runtime, is green, and its line names the contract", () => {
  const m = machine({ answers: { "valkyrie --version --json": { status: 0, stdout: '{"version":"0.36.0","contract":2}' } } });
  assert.ok(text(m).includes("✅ valkyrie 0.36.0: host contract 2"));
  assert.deepEqual(red(m), []);
});

test("old tools, a missing sign-in and a wrong host contract are red, each with its fix", () => {
  const m = machine({
    answers: {
      "claude --version": { status: 0, stdout: "2.1.200 (Claude Code)" },
      "ticketctl user me --provider clickup": FAIL,
      "valkyrie --version --json": { status: 0, stdout: '{"version":"0.29.0","contract":3}' },
      "ticketctl repo info --json": { status: 0, stdout: JSON.stringify({ name: "bifrost", work_verbs: false }) },
    },
  });
  const lines = text(m);
  assert.ok(lines.includes("❌ claude 2.1.200: older than 2.1.287, which the panes need. Fix: claude update"));
  assert.ok(lines.some((l) => l.startsWith("❌ ticketctl: no clickup sign-in. Fix: set the sign-in of [clickup] in ")));
  assert.ok(lines.includes("❌ valkyrie: the factory needs 0.32.0 or later with host contract 1 or 2. Fix: brew upgrade GetEvinced/tap/valkyrie"));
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

const seatsLine = (m: Machine) => text(m).filter((l) => /^\S+ agent-seats[: ]/.test(l));
const modelLine = (m: Machine) => text(m).filter((l) => /^\S+ codex model[: ]/.test(l));
const ADD_USE = "agent-seats codex add <name> (a browser sign-in), then agent-seats codex use <name>";
const SYNC = "idun agents sync --yes";

test("with codex, a selected agent-seats account and a catalog model are two green lines after the codex line", () => {
  const lines = text(machine());
  const codex = lines.indexOf("✅ codex: each skill in ~/.agents/skills matches this plugin");
  assert.equal(lines[codex + 1], "✅ agent-seats: Codex account work is selected");
  assert.equal(lines[codex + 2], "✅ codex model: newest:sol matches an unhidden model in idun's catalog");
});

test("with no codex, the agent-seats and codex model lines do not apply", () => {
  const m = machine({ missing: ["codex", "agent-seats", "idun"] });
  assert.deepEqual(seatsLine(m), ["➖ agent-seats: codex is not installed"]);
  assert.deepEqual(modelLine(m), ["➖ codex model: codex is not installed"]);
  assert.deepEqual(red(m), []);
});

test("no selected agent-seats account is red with its add and use fix, and never names --auth-file", () => {
  const none = machine({ answers: { "agent-seats codex list --json": seats(null, [{ name: "work" }]) } });
  assert.deepEqual(seatsLine(none), [`❌ agent-seats: no Codex account is selected, so valkyrie cannot launch a Codex worker. Fix: ${ADD_USE}`]);
  assert.deepEqual(red(none), ["agent-seats: no Codex account is selected, so valkyrie cannot launch a Codex worker"]);
  const stale = machine({ answers: { "agent-seats codex list --json": seats("gone", [{ name: "work" }]) } });
  assert.equal(runChecks(stale).find((l) => l.text.startsWith("agent-seats"))?.mark, "bad");
  const empty = machine({ answers: { "agent-seats codex list --json": seats("", []) } });
  assert.equal(runChecks(empty).find((l) => l.text.startsWith("agent-seats"))?.mark, "bad");
  for (const l of [...text(none), ...text(stale), ...text(empty)]) assert.ok(!l.includes("--auth-file"));
});

test("a failed agent-seats list, or no agent-seats, is red; the install leads the fix only when it is missing", () => {
  const failed = machine({ answers: { "agent-seats codex list --json": FAIL } });
  assert.deepEqual(seatsLine(failed), [`❌ agent-seats: codex list --json failed, so no Codex account is selected. Fix: ${ADD_USE}`]);
  const garbled = machine({ answers: { "agent-seats codex list --json": { status: 0, stdout: "not json" } } });
  assert.equal(runChecks(garbled).find((l) => l.text.startsWith("agent-seats"))?.mark, "bad");
  const missing = machine({ missing: ["agent-seats"] });
  assert.deepEqual(seatsLine(missing), [
    `❌ agent-seats: not on PATH, and valkyrie runs each Codex worker through it. Fix: brew install GetEvinced/tap/agent-seats, then ${ADD_USE}`,
  ]);
});

test("a full model name is green when the catalog lists it or no catalog is recorded, and red when a catalog lacks it", () => {
  const listed = [{ slug: "gpt-6.2-sol", reasoningLevels: LEVELS }];
  assert.deepEqual(modelLine(machine({ files: { [IDUN]: idun("gpt-6.2-sol", listed) } })), ["✅ codex model: gpt-6.2-sol"]);
  assert.deepEqual(modelLine(machine({ files: { [IDUN]: idun("gpt-6.2-sol", undefined) } })), ["✅ codex model: gpt-6.2-sol"]);
  assert.deepEqual(modelLine(machine({ files: { [IDUN]: idun("gpt-6.2-sol", []) } })), [
    `❌ codex model: gpt-6.2-sol is not in idun's catalog (agents.installed.codex.models). Fix: ${SYNC}`,
  ]);
});

test("a null agents.codex.model lets Codex pick, and is green", () => {
  assert.deepEqual(modelLine(machine({ files: { [IDUN]: idun(null, []) } })), ["✅ codex model: null, so Codex picks its own"]);
});

test("a model that does not list the effort is red, as valkyrie refuses it; a null effort is not checked", () => {
  const low = [{ slug: "gpt-6.2-sol", reasoningLevels: ["low", "high"] }];
  assert.deepEqual(modelLine(machine({ files: { [IDUN]: idun("newest:sol", low) } })), [
    `❌ codex model: gpt-6.2-sol does not list effort xhigh (idun's default effort) in idun's catalog. Fix: ${SYNC}`,
  ]);
  assert.deepEqual(modelLine(machine({ files: { [IDUN]: idun("newest:sol", low, { effort: "max" }) } })), [
    `❌ codex model: gpt-6.2-sol does not list effort max (agents.codex.effort) in idun's catalog. Fix: ${SYNC}`,
  ]);
  assert.equal(modelLine(machine({ files: { [IDUN]: idun("newest:sol", low, { effort: "high" }) } }))[0]?.[0], "✅");
  assert.equal(modelLine(machine({ files: { [IDUN]: idun("gpt-6.2-sol", low, { effort: null }) } }))[0]?.[0], "✅");
});

test("a pinned agents.codex.account is checked in place of the selection", () => {
  const pin = (account: string) => ({ [IDUN]: idun("newest:sol", [{ slug: "gpt-6.2-sol", reasoningLevels: LEVELS }], { account }) });
  const none = { "agent-seats codex list --json": seats(null, [{ name: "work" }]) };
  assert.deepEqual(seatsLine(machine({ files: pin("work"), answers: none })), ["✅ agent-seats: Codex account work is pinned (agents.codex.account)"]);
  assert.deepEqual(seatsLine(machine({ files: pin("gone") })), [
    `❌ agent-seats: the pinned Codex account gone (agents.codex.account) is not in agent-seats' list, so valkyrie cannot launch a Codex worker. Fix: agent-seats codex add gone (a browser sign-in), or unset agents.codex.account in ${IDUN}`,
  ]);
});

/** idun's config with `agents.codex` and a `codex` layer for each named launcher. */
const layered = (codex: Record<string, unknown>, launchers: Record<string, Record<string, unknown>>, models: unknown): string =>
  JSON.stringify({
    agents: {
      codex,
      launchers: Object.fromEntries(Object.entries(launchers).map(([l, c]) => [l, { codex: c }])),
      installed: { codex: { models } },
    },
  });

test("a launcher's own codex model wins over agents.codex, and its line names the launchers it covers", () => {
  const catalog = [{ slug: "gpt-6.2-sol", reasoningLevels: LEVELS }];
  const astra = machine({ files: { [IDUN]: layered({ model: "newest:sol" }, { executor: { model: "newest:astra" } }, catalog) } });
  assert.deepEqual(modelLine(astra), [
    "✅ codex model (orchestrator, solo-agent, supervisor): newest:sol matches an unhidden model in idun's catalog",
    `❌ codex model (executor): newest:astra matches no unhidden gpt-<version>-astra in idun's catalog (agents.installed.codex.models). Fix: ${SYNC}`,
  ]);
  const effort = machine({ files: { [IDUN]: layered({}, { supervisor: { effort: "max" } }, catalog) } });
  assert.ok(modelLine(effort).includes(
    `❌ codex model (supervisor): gpt-6.2-sol does not list effort max (agents.launchers.supervisor.codex.effort) in idun's catalog. Fix: ${SYNC}`,
  ));
  const same = machine({ files: { [IDUN]: layered({ effort: "max" }, { executor: { effort: "max" } }, catalog) } });
  assert.deepEqual(modelLine(same), [
    `❌ codex model: gpt-6.2-sol does not list effort max (agents.codex.effort, agents.launchers.executor.codex.effort) in idun's catalog. Fix: ${SYNC}`,
  ]);
  const picks = machine({ files: { [IDUN]: layered({ model: "newest:astra" }, Object.fromEntries(["orchestrator", "executor", "solo-agent", "supervisor"].map((l) => [l, { model: null }])), catalog) } });
  assert.deepEqual(modelLine(picks), ["✅ codex model: null, so Codex picks its own"]);
});

test("a launcher's own codex account pin is checked for that launcher only", () => {
  const m = machine({ files: { [IDUN]: layered({}, { "solo-agent": { account: "gone" } }, [{ slug: "gpt-6.2-sol", reasoningLevels: LEVELS }]) } });
  assert.deepEqual(seatsLine(m), [
    "✅ agent-seats (orchestrator, executor, supervisor): Codex account work is selected",
    `❌ agent-seats (solo-agent): the pinned Codex account gone (agents.launchers.solo-agent.codex.account) is not in agent-seats' list, so valkyrie cannot launch a Codex worker. Fix: agent-seats codex add gone (a browser sign-in), or unset agents.launchers.solo-agent.codex.account in ${IDUN}`,
  ]);
});

test("a missing agents.codex.model is newest:sol, and another family resolves by its own slug", () => {
  assert.deepEqual(modelLine(machine({ files: { [IDUN]: idun(undefined, [{ slug: "gpt-6.2-sol", visibility: "list", reasoningLevels: LEVELS }]) } })), [
    "✅ codex model: newest:sol matches an unhidden model in idun's catalog",
  ]);
  const astra = machine({ files: { [IDUN]: idun("newest:astra", [{ slug: "gpt-6.2-astra", reasoningLevels: LEVELS }, { slug: "gpt-6.2-sol", visibility: "hide" }]) } });
  assert.deepEqual(modelLine(astra), ["✅ codex model: newest:astra matches an unhidden model in idun's catalog"]);
});

test("a catalog with models but no visible -sol model is red, with the sync fix", () => {
  const catalog = [
    { slug: "gpt-6.2-sol", visibility: "hide" },
    { slug: "gpt-6.2-astra", visibility: "list" },
    { slug: "gpt-6.2-sol-mini", visibility: "list" },
    { slug: "codex-sol", visibility: "list" },
    "gpt-6.3-sol",
  ];
  const m = machine({ files: { [IDUN]: idun("newest:sol", catalog) } });
  const want = "codex model: newest:sol matches no unhidden gpt-<version>-sol in idun's catalog (agents.installed.codex.models)";
  assert.deepEqual(modelLine(m), [`❌ ${want}. Fix: ${SYNC}`]);
  assert.deepEqual(red(m), [want]);
  assert.deepEqual(red(machine({ files: { [IDUN]: idun("newest:sol", undefined) } })), [want]);
});

test("no idun config is red; the idun install leads the fix only when idun is missing", () => {
  const m = machine({ readFile: (f) => (f === IDUN ? null : Buffer.from("x")) });
  assert.deepEqual(modelLine(m), [`❌ codex model: no idun config at ${IDUN}, so newest:sol matches no model. Fix: ${SYNC}`]);
  const noIdun = machine({ missing: ["idun"], readFile: (f) => (f === IDUN ? null : Buffer.from("x")) });
  assert.ok(modelLine(noIdun)[0]?.endsWith(`Fix: brew install GetEvinced/tap/idun, then ${SYNC}`));
});

test("a bad selector and a config that is not JSON are red, each with its own fix", () => {
  const bad = machine({ files: { [IDUN]: idun("newest:Sol", [{ slug: "gpt-6.2-sol" }]) } });
  assert.deepEqual(modelLine(bad), [
    `❌ codex model: newest:Sol is not a newest:<family> selector. Fix: set agents.codex.model in ${IDUN} to a model or newest:<family>, such as newest:sol`,
  ]);
  const broken = machine({ files: { [IDUN]: "{ not json" } });
  assert.deepEqual(modelLine(broken), [`❌ codex model: ${IDUN} is not valid JSON. Fix: fix the JSON in ${IDUN}`]);
  const array = machine({ files: { [IDUN]: "[]" } });
  assert.deepEqual(modelLine(array), [`❌ codex model: ${IDUN} is not a JSON object. Fix: fix the JSON in ${IDUN}`]);
});

test("newestOfFamily picks the newest unhidden gpt-<version>-<family>, preferring one that lists the effort, as idun does", () => {
  assert.equal(newestOfFamily("sol", [{ slug: "gpt-6-sol" }, null], null), "gpt-6-sol");
  assert.equal(newestOfFamily("sol-mini", [{ slug: "gpt-6.2.1-sol-mini", visibility: "list" }], null), "gpt-6.2.1-sol-mini");
  assert.equal(newestOfFamily("sol", [{ slug: "gpt-6.2-sol-mini" }, { slug: "gpt-x-sol" }, { slug: "gpt-6.2-sol", visibility: "hide" }], null), null);
  assert.equal(newestOfFamily("sol", { slug: "gpt-6.2-sol" }, null), null);
  const two = [{ slug: "gpt-6.10-sol", reasoningLevels: ["high"] }, { slug: "gpt-6.9-sol", reasoningLevels: ["xhigh"] }];
  assert.equal(newestOfFamily("sol", two, null), "gpt-6.10-sol");
  assert.equal(newestOfFamily("sol", two, "xhigh"), "gpt-6.9-sol");
  assert.equal(newestOfFamily("sol", two, "max"), "gpt-6.10-sol");
  assert.equal(selectorFamily("newest:sol"), "sol");
  assert.equal(selectorFamily("newest:"), null);
  assert.equal(selectorFamily("gpt-6.2-sol"), null);
});

test("idun's config path is a trimmed $IDUN_CONFIG with ~ expanded, else ~/.config/idun/config.json, never XDG", () => {
  assert.equal(idunConfigPath({}, "/h"), "/h/.config/idun/config.json");
  assert.equal(idunConfigPath({ IDUN_CONFIG: "  ", XDG_CONFIG_HOME: "/x" }, "/h"), "/h/.config/idun/config.json");
  assert.equal(idunConfigPath({ IDUN_CONFIG: " /t/idun.json " }, "/h"), "/t/idun.json");
  assert.equal(idunConfigPath({ IDUN_CONFIG: "~/c/idun.json" }, "/h"), "/h/c/idun.json");
  assert.equal(idunConfigPath({ IDUN_CONFIG: "~" }, "/h"), "/h");
});
