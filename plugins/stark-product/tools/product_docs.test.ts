// Ported from acumen.py of VGrss/Acumen (Apache-2.0); see ../NOTICE.md.
// Regression cases from tests/test_acumen.py.

import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test, type TestContext } from "node:test";
import { compare, splitLines } from "./product_markdown_lib.ts";

const CLI = path.join(import.meta.dirname, "product_docs.ts");
const FIXTURES = path.resolve(import.meta.dirname, "../fixtures");
const SEARCH = ".product/features/search-notes.md", MACHINE = ".product/features/states/subscription.md";

function project(t: TestContext, empty = false) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "stark-product-"));
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
  const root = path.join(tmp, "project");
  if (empty) fs.mkdirSync(root);
  else fs.cpSync(path.join(FIXTURES, "project"), root, { recursive: true });
  const file = (rel: string) => path.join(root, rel);
  const read = (rel: string) => fs.readFileSync(file(rel), "utf8");
  function write(rel: string, text: string | Buffer) {
    fs.mkdirSync(path.dirname(file(rel)), { recursive: true });
    fs.writeFileSync(file(rel), text);
  }
  function edit(rel: string, before: string, after: string) {
    const text = read(rel);
    assert.ok(text.includes(before), `${before} missing from ${rel}`);
    write(rel, text.replace(before, after));
  }
  function call(...args: string[]) {
    const p = spawnSync(process.execPath, [CLI, ...args], { cwd: root, encoding: "utf8" });
    assert.ifError(p.error);
    return p;
  }
  function run(code: number, ...args: string[]) {
    const p = call(...args);
    assert.equal(p.status, code, p.stdout + p.stderr);
    assert.equal(p.stderr, "");
    return p.stdout;
  }
  function lint(kind: "increment" | "critique", code: number, before?: string, after = "") {
    const name = kind + "-good.md";
    fs.copyFileSync(path.join(FIXTURES, "artifacts", name), file(name));
    if (before) edit(name, before, after);
    return run(code, "lint", name);
  }
  const git = (...args: string[]) => execFileSync("git", args, { cwd: root, encoding: "utf8" });
  return { root, file, read, write, edit, call, run, lint, git };
}

test("fixture is clean", (t) => {
  const p = project(t);
  assert.match(p.run(0, "check"), /\nOK\n$/);
  const report = JSON.parse(p.run(0, "check", "--json"));
  assert.equal(report.index, "ok");
  assert.equal(report.state_machines[0].chart, "ok");
  assert.equal(report.state_machines[0].transitions, 7);
});

test("context reports health", (t) => {
  const out = project(t).run(0, "context");
  assert.match(out, /health: OK/);
  assert.match(out, /2 features/);
});

const checks: [string, string, string, string, string][] = [
  ["unknown persona in feature", SEARCH, "`weekly-reporter`", "`admin`", "persona: admin not found"],
  ["removed event is drift", "app/search/page.tsx", "'search_performed'", "'search_done'", "event: search_performed not found"],
  ["metric outside registry", SEARCH, "`search-success-rate`", "`searches`", "metric: searches not found"],
  ["confidence is computed", ".product/value.md", "| unknown | Likely |", "| unknown | Proven |", "the columns compute 'Likely'"],
  ["persona limit and fields", ".product/personas.md", "## Prioritization", "## Admin\n\n- **Job**: seats\n\n## Prioritization",
    "persona 'Admin' missing **Context**"],
  ["value chain role", ".product/value-chain.md", "| Own |", "| Helps |", "Our role must be Own, Assist, or None"],
  ["broken never rule gives path", MACHINE, "| * | canceled |",
    "| canceled | active | support reactivates | admin | — | none |\n| * | canceled |",
    "never: canceled -> active BROKEN via canceled -[support reactivates]-> active"],
  ["unreachable state", MACHINE, "- `canceled` — No access [end]", "- `canceled` — No access [end]\n- `legacy` — Old plan [derived]",
    "'legacy' can't be reached from any start state"],
];
for (const [name, file, before, after, finding] of checks) {
  test(name, (t) => {
    const p = project(t);
    p.edit(file, before, after);
    const out = p.run(1, "check");
    assert.ok(out.includes(finding), out);
  });
}

test("stale index then write", (t) => {
  const p = project(t);
  p.edit(".product/features/billing-settings.md", "owner: unowned", "owner: @sam");
  assert.match(p.run(1, "check"), /README index is stale/);
  p.run(0, "check", "--write");
  p.run(0, "check");
});

test("good increment", (t) => { project(t).lint("increment", 0); });

const increments: [string, string, string, string[], number?][] = [
  ["bet one sentence", "before 10:00.", "before 10:00. It is great.", ["bet-one-sentence"]],
  ["missing baseline", "| Success | 62% |", "| Success | [current] |", ["missing-baseline", "placeholder"]],
  ["two success metrics", "| Counter |", "| Success |", ["one-success-metric"]],
  ["proof in prose", "| `saved_search_run` |", "| track usage |", ["Usage proof must be an exact literal"]],
  ["small scope", "## Product Parts", "## Wireframes\n\nA sketch.\n\n## Product Parts", ["size-scope"]],
  ["slop tells", "**Default behavior:**", "Users want a seamless list, etc.\n\n**Default behavior:**",
    ["unsupported-claim", "buzzword", "vague-scope"], 0],
  ["bet block required", "- **For:** Weekly Reporter\n", "", ["bet-slot"]],
  ["bet measure needs baseline", "62% → 75%", "goes up", ["measure needs baseline"]],
  ["bet unknown is a warning", "`search-success-rate` 62% → 75%", "unknown", ["bet-unknown"], 0],
];
for (const [name, before, after, findings, code = 1] of increments) {
  test(name, (t) => {
    const out = project(t).lint("increment", code, before, after);
    for (const finding of findings) assert.ok(out.includes(finding), out);
  });
}

test("bet registries", (t) => {
  const p = project(t);
  assert.match(p.lint("increment", 0, "**For:** Weekly Reporter", "**For:** Power user"), /bet-persona/);
  assert.match(p.lint("increment", 0, "`search-success-rate` 62%", "`report-time` 62%"), /bet-metric/);
});

test("agents block", (t) => {
  const p = project(t);
  assert.match(p.run(1, "agents"), /absent/);
  p.run(0, "agents", "--write");
  const first = p.read("CLAUDE.md");
  assert.match(first, /state the bet/);
  assert.match(first, /`stark-product:features` skill/);
  assert.doesNotMatch(first, /acumen|\.ts/i);
  p.run(0, "agents", "--write");
  assert.equal(p.read("CLAUDE.md"), first);
  assert.equal(first.match(/product:agents:start/g)?.length, 1);
});

test("good critique", (t) => { project(t).lint("critique", 0); });
test("critique total", (t) => {
  assert.match(project(t).lint("critique", 1, "**30/40**", "**32/40**"), /the scores add up to 30\/40/);
});
test("critique verdict", (t) => {
  assert.match(project(t).lint("critique", 1, "**Tighten it**", "**Tighten it** or Ship it"), /verdict/);
});
test("context separates roadmap and document inventories from missing context", (t) => {
  const p = project(t);
  const before = JSON.parse(p.run(0, "context", "--json"));
  assert.deepEqual(before.docs, {
    roadmap: { file: ".product/roadmap.md", skill: "/stark-product:roadmap", exists: false, state: "missing" },
    increments: { count: 0, latest: null }, reports: { count: 0, latest: null },
  });
  assert.deepEqual(before.missing.map((e: { file: string }) => e.file), [".product/competitors.md", "DESIGN.md"]);
  assert.equal(before.files[0].skill, "/stark-product:teach");
  assert.ok(!("reports" in before));
  p.write(".product/roadmap.md", "# Roadmap\n_Last updated: 2000-01-01_\n");
  const earlier = new Date(Date.now() - 45 * 86400000);
  fs.utimesSync(p.file(".product/roadmap.md"), earlier, earlier);
  for (const dir of ["reports", "increments"]) {
    p.write(`.product/${dir}/z.md`, "first");
    p.write(`.product/${dir}/a.md`, "second");
    p.write(`.product/${dir}/notes.txt`, "ignore");
    fs.utimesSync(p.file(`.product/${dir}/z.md`), earlier, earlier);
  }
  const { docs, health } = JSON.parse(p.run(0, "context", "--json"));
  assert.equal(health.ok, true);
  assert.equal(docs.roadmap.age_days, 45);
  assert.equal(docs.roadmap.state, "aging");
  assert.ok(docs.roadmap.header_drift);
  assert.deepEqual(docs.increments, { count: 2, latest: "a.md" });
  assert.deepEqual(docs.reports, docs.increments);
  assert.match(p.run(0, "context"), /roadmap\.md .*aging.*\n  increments\/ .*latest a\.md\n  reports\/ .*latest a\.md/);
  assert.match(p.run(1, "lint", ".product/reports/a.md"), /report-frontmatter/);
  p.run(0, "lint", ".product/reports/a.md", "--type", "generic");
});

test("linked AGENTS.md stays linked and has a single current block", (t) => {
  const p = project(t);
  p.write("CLAUDE.md", "# Local rules\n");
  fs.symlinkSync("CLAUDE.md", p.file("AGENTS.md"));
  assert.deepEqual(JSON.parse(p.run(0, "agents", "--write", "--json")), { "CLAUDE.md": "ok", "AGENTS.md": "ok" });
  p.edit("CLAUDE.md", "## Product", "## Stale");
  p.run(0, "agents", "--write");
  assert.equal(fs.readlinkSync(p.file("AGENTS.md")), "CLAUDE.md");
  assert.equal(p.read("AGENTS.md").match(/product:agents:start/g)?.length, 1);
  assert.match(p.read("CLAUDE.md"), /^# Local rules\n\n<!-- product:agents:start -->\n## Product/);
});

test("check and context distinguish absent and old layouts, then prefer .product", (t) => {
  const p = project(t, true);
  const old = "this repo has the old Acumen layout; run product_docs.ts migrate --write";
  for (const cmd of ["context", "check"]) {
    assert.equal(p.run(2, cmd), "no product context here; run /stark-product:teach\n");
  }
  p.write(".acumen.md", "old");
  for (const cmd of ["context", "check"]) assert.equal(p.run(2, cmd), old + "\n");
  fs.unlinkSync(p.file(".acumen.md"));
  p.write(".acumen/features.md", "# Old\n");
  for (const cmd of ["context", "check"]) assert.deepEqual(JSON.parse(p.run(2, cmd, "--json")), { error: old });
  p.write(".product/features.md", "# Old\n");
  assert.equal(p.run(0, "check"),
    "warning: legacy .product/features.md: run /stark-product:features to split it into .product/features/\n\nOK\n");
});

test("migrate plans without writes, moves tracked and untracked files and reports remaining lines", (t) => {
  const p = project(t, true);
  p.git("init", "--quiet");
  p.write(".acumen.md", "# Notes\n[Personas](.acumen/personas.md)\n");
  p.write(".acumen/personas.md", "[Back](../.acumen.md)\n");
  p.write(".acumen/other data.bin", Buffer.from([0, 1, 255]));
  p.write(".gitignore", "# .acumen/ comment\n/.acumen.md\n.acumen/draft.md\n!.acumen/published.md\n");
  p.write("AGENTS.md", "# Rules\n<!-- acumen:agents:start -->\nOld\n<!-- acumen:agents:end -->\nKeep this.\n");
  fs.symlinkSync("AGENTS.md", p.file("CLAUDE.md"));
  p.write("notes.md", "Keep this\n.acumen.md\nand .acumen/\n");
  p.git("add", "-f", "--", ".acumen.md", ".acumen", "notes.md", "AGENTS.md", "CLAUDE.md");
  p.write(".acumen/draft.md", "Run /scout");
  p.write(".acumen/nested/local.txt", "No edits: .acumen/ and /scout");
  p.write("untracked.md", ".acumen/");
  const snapshot = p.git("ls-files", "--stage");
  const plan = JSON.parse(p.run(0, "migrate", "--json"));
  assert.equal(plan.written, false);
  assert.equal(plan.moves.length, 5);
  assert.deepEqual(plan.left, ["notes.md:2", "notes.md:3"]);
  assert.ok(plan.edits.includes(".gitignore"));
  assert.equal(plan.edits.filter((name: string) => ["AGENTS.md", "CLAUDE.md"].includes(name)).length, 1);
  assert.match(p.run(0, "migrate"), /notes\.md:2/);
  assert.equal(p.git("ls-files", "--stage"), snapshot);
  assert.equal(fs.existsSync(p.file(".product")), false);
  assert.match(p.read("AGENTS.md"), /Old/);
  assert.deepEqual(JSON.parse(p.run(0, "migrate", "--write", "--json")), { ...plan, written: true });
  assert.equal(p.git("ls-files", "--", ".product"), ".product/other data.bin\n.product/personas.md\n.product/product.md\n");
  assert.equal(p.git("ls-files", "--", ".acumen", ".acumen.md"), "");
  assert.deepEqual(fs.readFileSync(p.file(".product/other data.bin")), Buffer.from([0, 1, 255]));
  assert.equal(p.read(".product/nested/local.txt"), "No edits: .acumen/ and /scout");
  assert.equal(p.read(".product/draft.md"), "Run /stark-product:scout");
  assert.equal(p.read(".product/product.md"), "# Notes\n[Personas](personas.md)\n");
  assert.equal(p.read(".product/personas.md"), "[Back](product.md)\n");
  assert.equal(p.read(".gitignore"), "# .acumen/ comment\n/.product/product.md\n.product/draft.md\n!.product/published.md\n");
  assert.equal(p.read("notes.md"), "Keep this\n.acumen.md\nand .acumen/\n");
  assert.equal(fs.readlinkSync(p.file("CLAUDE.md")), "AGENTS.md");
  assert.match(p.read("AGENTS.md"), /<!-- product:agents:end -->\nKeep this\.\n$/);
  p.run(0, "agents");
  assert.ok(!fs.existsSync(p.file(".acumen")) && !fs.existsSync(p.file(".acumen.md")));
  p.run(2, "migrate", "--write");
});

test("migrate rebases links and protects URLs, routes, filenames, fragments and absolute paths", (t) => {
  const p = project(t, true);
  p.write(".acumen.md", [
    "[Code](src/a.ts#L9) ![Diagram](img/plot(1).png) [nested](.acumen/features/a.md?q=1#proof \"title\")",
    "[anchor](#start) [abs](/.acumen/a.md) [web](https://example.org/.acumen.md) [email](mailto:test@example.org)",
    "[ref]: <docs/my file.md> \"Read this\"",
    "[multi](\n  .acumen/features/a.md#here\n) [nested](docs/a((b)).md) `/.acumen.md` `/repo/.acumen/a.md`",
    "`/features.md` /features?q=1 https://example.com/.acumen/features/",
    "`.acumen.md` and .acumen/features/ plus /teach-acumen, /product-thinking and `/critique-product`.",
    "docs/features, /features/item and /features.",
  ].join("\n"));
  const skills = ["scout", "persona", "features", "value", "diagnose", "workshop", "increment", "roadmap", "brand",
    "narrate", "changelog", "catchup", "cheatsheet", "orientation", "defensibility"];
  p.write(".acumen/features/a.md", [
    "[Root](../../.acumen.md#user) [other](../../src/a.ts) [map](../features/a.md)",
    "## How users reach it", "- route: `/features`", "## What proves it works", "- verify: `/value`",
    "## Gotchas", skills.map((s) => `/${s}`).join(" "),
    "<!-- acumen:feature-index:start -->", "<!-- acumen:state-chart:end -->", "<!-- acumen:agents:start -->",
    "<!-- Generated by acumen.py. Do not edit by hand; run `acumen.py check --write`. -->",
  ].join("\n"));
  p.run(0, "migrate", "--write");
  assert.equal(p.read(".product/product.md"), [
    "[Code](../src/a.ts#L9) ![Diagram](../img/plot(1).png) [nested](features/a.md?q=1#proof \"title\")",
    "[anchor](#start) [abs](/.acumen/a.md) [web](https://example.org/.acumen.md) [email](mailto:test@example.org)",
    "[ref]: <../docs/my file.md> \"Read this\"",
    "[multi](\n  features/a.md#here\n) [nested](../docs/a((b)).md) `/.acumen.md` `/repo/.acumen/a.md`",
    "`/features.md` /features?q=1 https://example.com/.acumen/features/",
    "`.product/product.md` and .product/features/ plus /stark-product:teach, /stark-product:thinking and `/stark-product:critique`.",
    "docs/features, /features/item and /stark-product:features.",
  ].join("\n"));
  const feature = p.read(".product/features/a.md");
  assert.ok(feature.startsWith("[Root](../product.md#user) [other](../../src/a.ts) [map](../features/a.md)"));
  assert.match(feature, /route: `\/features`/);
  assert.match(feature, /verify: `\/value`/);
  for (const s of skills) assert.ok(feature.includes(`/stark-product:${s}`));
  assert.doesNotMatch(feature, /acumen/i);
  assert.match(feature, /Generated by product_docs\.ts/);
});

test("migrate leaves footnotes, labels and code that look like links", (t) => {
  const p = project(t, true);
  const text = [
    "Claim.[^1]", "[^1]: Interview notes, June 2026.", "[Note]: don't share this.",
    "```ts", "handlers[name](event) // .acumen/a.md", "```", "Call `list[0](item)` then [`code`](src/a.ts).", "[ref]: src/b.ts 'B'",
  ].join("\n");
  p.write(".acumen.md", text);
  p.run(0, "migrate", "--write");
  assert.equal(p.read(".product/product.md"), text.replace(".acumen/a.md", ".product/a.md")
    .replace("(src/a.ts)", "(../src/a.ts)").replace(": src/b.ts", ": ../src/b.ts"));
});

test("migrate leaves the routes in the tables of a state machine and of the metrics", (t) => {
  const p = project(t, true);
  const machine = "# Order\n\nSee /features.\n\n## Transitions\n| cart | done | opens /roadmap | user | a | `/value` |\n\n## Chart\n\ns0: opens /roadmap\n";
  const value = "# Value\n\n## Metrics\n\n| `visits` | Visits | none | `/changelog` |\n\n## Gaps\n\nRun /diagnose.\n";
  p.write(".acumen/features/states/order.md", machine);
  p.write(".acumen/value.md", value);
  p.run(0, "migrate", "--write");
  assert.equal(p.read(".product/features/states/order.md"), machine.replace("/features", "/stark-product:features"));
  assert.equal(p.read(".product/value.md"), value.replace("/diagnose", "/stark-product:diagnose"));
});

test("migrate keeps moved symlinks working and reports a link that points at the old layout", (t) => {
  const p = project(t, true);
  p.git("init", "--quiet");
  p.write("docs/context.md", "# Context\n");
  p.write(".acumen/a.md", "# A\n");
  fs.symlinkSync("docs/context.md", p.file(".acumen.md"));
  fs.symlinkSync("../.acumen.md", p.file(".acumen/ctx.md"));
  fs.symlinkSync("a.md", p.file(".acumen/same.md"));
  fs.symlinkSync(".acumen/a.md", p.file("PRODUCT.md"));
  p.git("add", "-A");
  const report = JSON.parse(p.run(0, "migrate", "--write", "--json"));
  assert.deepEqual(report.edits, [".product/product.md", ".product/ctx.md"]);
  assert.deepEqual(report.left, ["PRODUCT.md (symlink)"]);
  for (const name of ["product.md", "ctx.md"]) assert.equal(p.read(`.product/${name}`), "# Context\n");
  assert.equal(fs.readlinkSync(p.file(".product/same.md")), "a.md");
});

test("a migration that git stops halfway is complete after a second run", (t) => {
  const p = project(t, true);
  p.git("init", "--quiet");
  p.write(".acumen.md", "[A](.acumen/a.md)\n");
  p.write(".acumen/a.md", "See .acumen/b.md\n");
  p.write(".acumen/b.md", "See .acumen/a.md\n");
  p.git("add", "-A");
  // An unmerged entry makes `git mv` refuse b.md.
  const blob = p.git("rev-parse", ":.acumen/b.md").trim();
  p.git("rm", "--cached", "--quiet", ".acumen/b.md");
  const stages = [1, 2, 3].map((n) => `100644 ${blob} ${n}\t.acumen/b.md\n`).join("");
  execFileSync("git", ["update-index", "--index-info"], { cwd: p.root, input: stages });
  assert.match(p.call("migrate", "--write").stderr, /conflicted/);
  p.git("add", ".acumen/b.md");
  p.run(0, "migrate", "--write");
  assert.equal(p.read(".product/product.md"), "[A](a.md)\n");
  assert.equal(p.read(".product/a.md"), "See .product/b.md\n");
  assert.equal(p.read(".product/b.md"), "See .product/a.md\n");
});

test("a proof that is long prose is drift, and a folder that cannot be read is skipped", (t) => {
  const p = project(t);
  fs.mkdirSync(p.file("data"), { mode: 0 });
  const { status, stderr } = p.call("check");
  fs.chmodSync(p.file("data"), 0o755);
  assert.equal(status, 0, stderr);
  p.edit(SEARCH, "- test: `e2e/search.spec.ts`", `- verify: ${"open the page and look ".repeat(20)}`);
  assert.match(p.run(1, "check"), /verify: open the page .* not found/);
});

test("migrate refuses an existing destination before any change", (t) => {
  const p = project(t, true);
  p.write(".acumen.md", "old");
  p.write(".acumen/nested/a", "tracked");
  p.write(".product/nested/a", "existing");
  p.write(".gitignore", ".acumen/\n");
  p.git("init", "--quiet");
  p.git("add", "-f", ".acumen/nested/a");
  const before = p.git("ls-files", "--stage");
  assert.match(p.run(1, "migrate"), /\.product\/nested\/a/);
  assert.equal(JSON.parse(p.run(1, "migrate", "--write", "--json")).written, false);
  assert.equal(p.git("ls-files", "--stage"), before);
  assert.equal(p.read(".acumen.md"), "old");
  assert.equal(p.read(".acumen/nested/a"), "tracked");
  assert.equal(p.read(".product/nested/a"), "existing");
  assert.equal(p.read(".gitignore"), ".acumen/\n");
  assert.ok(!fs.existsSync(p.file(".product/product.md")));
});

test("an unpaired agent marker remains stale after migration", (t) => {
  const p = project(t, true);
  p.write(".acumen.md", "# Old\n");
  p.write("AGENTS.md", "Keep\n<!-- acumen:agents:start -->\nMissing end\n");
  p.run(0, "migrate", "--write");
  assert.equal(p.read("AGENTS.md"), "Keep\n<!-- product:agents:start -->\nMissing end\n");
  assert.match(p.run(1, "agents", "--write"), /stale/);
});

test("help and invalid arguments exit before work", (t) => {
  const p = project(t, true);
  p.write(".acumen.md", "old");
  for (const help of ["help", "--help", "-h"]) {
    for (const cmd of [[], ["check"], ["lint"], ["context"], ["agents", "--write"], ["migrate", "--write"]]) {
      assert.match(p.run(0, ...cmd, help), /^usage: product_docs\.ts/);
    }
  }
  for (const args of [
    [], ["unknown"], ["check", "--force"], ["context", "--write"], ["agents", "--write", "surplus"], ["agents", "--root", "-x"],
    ["migrate", "--write", "--root"], ["migrate", "--write", "--root", "--json"], ["migrate", "--write", "--bad"],
    ["lint"], ["lint", "a", "b"], ["lint", "a", "--type"], ["lint", "a", "--type", "invalid"], ["lint", "a", "--write"],
  ]) {
    const result = p.call(...args);
    assert.equal(result.status, 2, args.join(" "));
    assert.equal(result.stdout, "");
    assert.match(result.stderr, /^[^\n]+\nusage: product_docs\.ts/);
  }
  assert.deepEqual(fs.readdirSync(p.root), [".acumen.md"]);
});

test("Unicode word boundaries, line numbers, sorting and generic lint", (t) => {
  const p = project(t);
  const sample = "漢TODO érobust\u0085XXX\r\nUsers need ٣ things\u2028[date]\n";
  assert.equal(splitLines(sample).length, 4);
  assert.deepEqual(["𐀀", "\uf900"].sort(compare), ["\uf900", "𐀀"]);
  p.write("words.md", sample);
  const out = JSON.parse(p.run(1, "lint", "words.md", "--json"));
  assert.deepEqual(out.findings.map((f: { line: number }) => f.line), [2, 4]);
  assert.deepEqual(out.mechanical_tells, ["placeholder"]);
});

test("a proof row with no declaration is a finding, and a date that cannot be read is drift", (t) => {
  const p = project(t);
  p.write("bad.md", "**Size:** Small\n## Proof\n| Proof | Declaration |\n|---|---|\n| Functional |\n");
  const out = JSON.parse(p.run(1, "lint", "bad.md", "--json"));
  assert.ok(out.findings.some((f: { message: string }) => /^Functional proof must be an exact literal/.test(f.message)));
  p.write(".product/product.md", "_Last updated: 2025-13-01_\n");
  assert.equal(JSON.parse(p.run(0, "context", "--json")).files[0].header_drift, true);
});

test("an anchor in a file with a Hebrew name is found", (t) => {
  const p = project(t);
  p.edit("app/search/page.tsx", "'search_performed'", "'moved'");
  p.write("app/search/חיפוש.ts", "track('search_performed')\n");
  spawnSync("git", ["init", "-q"], { cwd: p.file(".") });
  p.run(0, "check");
});

test("write regenerates the shortest path, waiting notes and index only once", (t) => {
  const p = project(t);
  p.edit(MACHINE, "| * | canceled | cancels | user |", "| * | canceled | cancels | time |");
  p.edit(MACHINE, "| updates the card | user |", "| updates the card | system |");
  fs.unlinkSync(p.file(".product/features/README.md"));
  p.run(0, "check", "--write");
  assert.match(p.read(MACHINE), /Waiting on the system/);
  assert.match(p.read(MACHINE), /Trying it free → \*the trial ends without a card\* \(time\) → No access/);
  assert.match(p.read(".product/features/README.md"), /<!-- product:feature-index:start -->/);
  const report = JSON.parse(p.run(0, "check", "--write", "--json"));
  assert.equal(report.index, "ok");
  assert.equal(report.state_machines[0].chart, "ok");
});
