// Ported from acumen.py of VGrss/Acumen (Apache-2.0); see ../NOTICE.md.

import path from "node:path";
import { Corpus } from "./product_corpus_lib.ts";
import { checkFeature, type Feature } from "./product_features_lib.ts";
import { docsIn, isDir, isFile, metricRegistry, personaSlugs, product, readText } from "./product_layout_lib.ts";
import { checkMachine, type Machine } from "./product_machines_lib.ts";
import { pad } from "./product_markdown_lib.ts";
import { summary, syncChart, syncIndex } from "./product_render_lib.ts";
import { checkFiles } from "./product_value_lib.ts";

function machineReport(m: Machine, chart: ReturnType<typeof syncChart>) {
  const { id, title, owner, flags, errors, graph, drift, waiting, results } = m;
  return {
    id, title, owner, states: m.states.size, transitions: m.edges.length, flags, errors, graph, drift, waiting, chart, rules: results,
  };
}

type MachineReport = ReturnType<typeof machineReport>;

function machineFailed(m: MachineReport) {
  return !!(m.errors.length || m.drift.length || m.graph.length || m.rules.some((r) => !r.holds)
    || m.chart === "stale" || m.chart === "missing");
}

export function check(root: string, write: boolean) {
  const corpus = new Corpus(root), personas = personaSlugs(root), metrics = metricRegistry(root);
  const files = checkFiles(corpus, personas, metrics);
  const errors: string[] = [], warnings: string[] = [], machines: MachineReport[] = [];
  const dir = path.join(root, product("features")), states = path.join(dir, "states");
  let features: Feature[] | null = null, index: ReturnType<typeof syncIndex> | null = null;
  if (isDir(dir)) {
    features = docsIn(dir).map((file) => checkFeature(file, readText(dir, file)!, corpus, personas, metrics.registry));
    const ids = new Set(features.map((f) => f.id));
    const parsed: Machine[] = [];
    for (const file of docsIn(states)) {
      const text = readText(states, file)!;
      const m = checkMachine(file, text, corpus, ids);
      parsed.push(m);
      machines.push(machineReport(m, syncChart(path.join(states, file), text, m, write)));
    }
    const titles = new Map<string, string[]>();
    for (const f of features) {
      const title = f.title?.toLowerCase();
      if (!title) continue;
      if (!titles.has(title)) titles.set(title, []);
      titles.get(title)!.push(`${f.id}.md`);
    }
    for (const names of titles.values()) {
      if (names.length > 1) errors.push(`features: duplicate title in ${names.join(", ")}`);
    }
    index = syncIndex(dir, features, parsed, write);
    if (index === "stale" || index === "missing") errors.push(`features: README index is ${index}; run \`product_docs.ts check --write\``);
    if (!personas && features.length) warnings.push("personas.md missing: persona references not checked");
  } else if (isFile(path.join(root, product("features.md")))) {
    warnings.push("legacy .product/features.md: run /stark-product:features to split it into .product/features/");
  }
  const ok = !errors.length && !files.some((f) => f.errors.length)
    && !features?.some((f) => f.errors.length || f.flags.includes("drift")) && !machines.some(machineFailed);
  return { root, ok, errors, warnings, files, index, features, state_machines: machines };
}

type Report = ReturnType<typeof check>;

export function health(rep: Report) {
  const errors = rep.errors.length + rep.files.reduce((n, f) => n + f.errors.length, 0)
    + (rep.features ?? []).reduce((n, f) => n + f.errors.length + Number(f.flags.includes("drift")), 0)
    + rep.state_machines.filter(machineFailed).length;
  return { ok: rep.ok, errors, warnings: [...rep.warnings, ...rep.files.flatMap((f) => f.warnings)] };
}

export function featureSummary({ features, state_machines: machines }: Report) {
  if (!features) return null;
  const parts = [summary(features)];
  if (machines.length) {
    const broken = machines.flatMap((m) => m.rules).filter((r) => !r.holds).length;
    parts.push(`${machines.length} state machines` + (broken ? ` (${broken} rules broken)` : ""));
  }
  return parts.join(" · ");
}

export function checkText(rep: Report) {
  const lines: string[] = [];
  for (const f of rep.files) {
    const count = f.count === null ? "" : ` · ${f.count}`;
    lines.push(`${pad(f.file, 32)} ${f.errors.length ? "FAIL" : "ok"}${count}`);
    for (const e of f.errors) lines.push(`    ${e}`);
    for (const w of f.warnings) lines.push(`    warning: ${w}`);
  }
  if (rep.features) lines.push(`\nfeatures/  ${featureSummary(rep)}`);
  for (const f of rep.features ?? []) {
    if (f.errors.length || f.flags.length) lines.push(`  ${pad(f.id, 30)} ${pad(f.status, 13)} ${f.flags.join(", ") || "—"}`);
    for (const e of f.errors) lines.push(`      layout: ${e}`);
    for (const c of f.checks) {
      if (c.found === false) lines.push(`      drift:  ${c.section} → ${c.key}: ${c.value} not found`);
    }
  }
  for (const m of rep.state_machines) {
    lines.push(`  states/${pad(m.id, 23)} ${m.states} states · ${m.transitions} transitions · ${m.flags.join(", ") || "ok"}`);
    for (const e of m.errors) lines.push(`      layout: ${e}`);
    for (const g of m.graph) lines.push(`      graph:  ${g.msg}`);
    for (const r of m.rules) {
      if (r.holds) continue;
      const via = r.path.length ? " via " + r.path.map((e) => `${e.from} -[${e.trigger}]-> ${e.to}`).join(" → ") : "";
      lines.push(`      rule:   ${r.kind}: ${r.from} -> ${r.to} BROKEN${via}`);
    }
    for (const d of m.drift) lines.push(`      drift:  ${d}`);
    if (m.chart === "stale" || m.chart === "missing") lines.push(`      chart:  ${m.chart}; run with --write`);
  }
  if (rep.index === "written") lines.push("  index regenerated");
  for (const e of rep.errors) lines.push(`error: ${e}`);
  for (const w of rep.warnings) lines.push(`warning: ${w}`);
  lines.push("", rep.ok ? "OK" : "FAIL");
  return lines.join("\n");
}
