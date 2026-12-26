// Ported from acumen.py of VGrss/Acumen (Apache-2.0); see ../NOTICE.md.

import fs from "node:fs";
import path from "node:path";
import type { Corpus } from "./product_corpus_lib.ts";
import { parseLayout } from "./product_features_lib.ts";
import { cellsOf, EMPTY, untick } from "./product_markdown_lib.ts";

export const CHART_START = "<!-- product:state-chart:start -->", CHART_END = "<!-- product:state-chart:end -->";
const HEADER = ["From", "To", "Trigger", "By", "Feature", "Anchor"];
const ACTORS = ["admin", "system", "time", "user"];
const STATE = /^\s*[-*]\s+`([A-Za-z0-9_.:/-]+)`\s*(?:[—–-]\s*(.*?))?\s*((?:\[[a-z]+\]\s*)*)$/;
const RULE = /^\s*[-*]\s+([a-z]+):\s*`([^`]+?)\s*->\s*([^`]+?)`\s*(?:[—–-]\s*(.*))?$/;

interface State { label: string; tags: Set<string> }
interface Rule { kind: string; from: string; to: string; why: string }
export interface Edge { from: string; to: string; trigger: string; by: string }
interface Transition extends Edge { feature: string | null; anchor: string | null }
interface Problem { kind: string; state: string; msg: string }
type Graph = Map<string, Edge[]>;

function parseMachine(file: string, text: string) {
  const states = new Map<string, State>(), transitions: Transition[] = [], rules: Rule[] = [];
  let headerSeen = false;
  const start = text.indexOf(CHART_START), end = text.indexOf(CHART_END);
  if (start >= 0 && end >= 0) text = text.slice(0, start) + text.slice(end + CHART_END.length);
  const layout = parseLayout(file, text, "state machine", (section, line, errors) => {
    const s = line.trim();
    if (section === "States") {
      const match = STATE.exec(line);
      if (!match) {
        if (/^[-*]/.test(s)) errors.push("States: expected '- `id` — label [start|end|derived]' -> " + s);
        return;
      }
      const id = match[1], label = match[2]?.trim();
      const tags = new Set(match[3].match(/[a-z]+/g));
      for (const tag of tags) {
        if (!["start", "end", "derived"].includes(tag)) errors.push(`States: unknown tag [${tag}] on '${id}'`);
      }
      if (states.has(id)) {
        errors.push(`States: duplicate state '${id}'`);
        return;
      }
      if (!label) errors.push(`States: '${id}' needs a label in the user's words`);
      states.set(id, { label: label || id, tags });
    } else if (section === "Transitions" && s.startsWith("|")) {
      const cells = cellsOf(s);
      if (!headerSeen) {
        if (cells.join("|") !== HEADER.join("|")) {
          errors.push(`Transitions: header must be ${HEADER.join(" | ")}; found ${cells.join(" | ")}`);
        }
        headerSeen = true;
      } else if (!cells.every((c) => /^:?-+:?$/.test(c))) {
        if (cells.length !== HEADER.length) {
          errors.push(`Transitions: row needs ${HEADER.length} cells -> ${s}`);
          return;
        }
        const [from, to, trigger, by, feature, anchor] = cells.map(untick);
        transitions.push({
          from, to, trigger, by: by.toLowerCase(),
          feature: EMPTY.has(feature) ? null : feature, anchor: EMPTY.has(anchor.toLowerCase()) ? null : anchor,
        });
      }
    } else if (section === "Rules") {
      const match = RULE.exec(line);
      if (!match) {
        if (/^[-*]/.test(s)) errors.push("Rules: expected '- never|reach: `a -> b` — why' -> " + s);
      } else if (!["never", "reach"].includes(match[1])) {
        errors.push(`Rules: unknown rule kind '${match[1]}' (allowed: never, reach)`);
      } else {
        rules.push({ kind: match[1], from: match[2].trim(), to: match[3].trim(), why: match[4]?.trim() ?? "" });
      }
    }
  });
  if (!headerSeen) layout.errors.push("Transitions: missing table");
  return { ...layout, states, transitions, rules };
}

type Parsed = ReturnType<typeof parseMachine>;

/** The first incoming edge for each reachable node gives a shortest path in table order. */
export function bfs(adj: Graph, start: string) {
  const prev = new Map<string, Edge | null>([[start, null]]);
  for (const state of prev.keys()) {
    for (const e of adj.get(state) ?? []) if (!prev.has(e.to)) prev.set(e.to, e);
  }
  return prev;
}

export function pathTo(prev: ReturnType<typeof bfs>, target: string) {
  const steps: Edge[] = [];
  for (let e = prev.get(target); e; e = prev.get(e.from)) steps.push(e);
  return steps.reverse();
}

function expand(m: Parsed, ends: Set<string>) {
  const edges: Edge[] = [], seen = new Set<string>();
  const { errors, states } = m;
  for (const { from, to, trigger, by } of m.transitions) {
    const before = errors.length;
    for (const id of [from, to]) {
      if (id !== "*" && !states.has(id)) errors.push(`Transitions: unknown state '${id}' in ${from} -> ${to}`);
    }
    if (to === "*") errors.push("Transitions: '*' is only allowed in From");
    if (!ACTORS.includes(by)) errors.push(`Transitions: By must be one of ${ACTORS.join(", ")}; found '${by}'`);
    if (EMPTY.has(trigger)) errors.push(`Transitions: ${from} -> ${to} needs a trigger in the user's words`);
    if (before !== errors.length) continue;
    const sources = from === "*" ? [...states.keys()].filter((id) => !ends.has(id) && id !== to) : [from];
    for (const src of sources) {
      const key = JSON.stringify([src, to, trigger.toLowerCase()]);
      if (seen.has(key)) errors.push(`Transitions: duplicate ${src} -> ${to} on '${trigger}'`);
      else {
        seen.add(key);
        edges.push({ from: src, to, trigger, by });
      }
    }
  }
  return edges;
}

function checkGraph(m: Parsed, adj: Graph, starts: string[], ends: Set<string>) {
  const graph: Problem[] = [], waiting: string[] = [];
  const reachable = new Set(starts.flatMap((s) => [...bfs(adj, s).keys()]));
  for (const state of m.states.keys()) {
    const out = adj.get(state) ?? [];
    if (starts.length && !reachable.has(state)) {
      graph.push({ kind: "unreachable", state, msg: `'${state}' can't be reached from any start state` });
    }
    if (ends.has(state) && out.length) {
      graph.push({ kind: "end-with-exit", state, msg: `'${state}' is tagged [end] but has transitions out` });
    }
    if (!ends.has(state) && !out.length) {
      graph.push({ kind: "dead-end", state, msg: `'${state}' has no way out and isn't tagged [end]` });
    }
    if (out.length && !out.some((e) => e.by === "user" || e.by === "admin")) waiting.push(state);
  }
  if (ends.size) {
    const incoming = new Map<string, string[]>();
    for (const edges of adj.values()) {
      for (const e of edges) {
        if (!incoming.has(e.to)) incoming.set(e.to, []);
        incoming.get(e.to)!.push(e.from);
      }
    }
    const canEnd = new Set(ends);
    for (const target of canEnd) for (const src of incoming.get(target) ?? []) canEnd.add(src);
    for (const state of m.states.keys()) {
      if (!canEnd.has(state) && adj.has(state) && reachable.has(state)) {
        graph.push({ kind: "trap", state, msg: `'${state}' can never reach an end state` });
      }
    }
  } else if (m.states.size) m.errors.push("States: no state tagged [end]");
  return { graph, waiting };
}

function checkRules(m: Parsed, adj: Graph) {
  return m.rules.flatMap((rule) => {
    const { from, to, kind } = rule;
    const unknown = [from, to].filter((id) => !m.states.has(id));
    if (unknown.length) {
      m.errors.push(`Rules: unknown state ${unknown.join(", ")} in ${kind}: ${from} -> ${to}`);
      return [];
    }
    const prev = bfs(adj, from);
    const found = from !== to ? prev.has(to) : (adj.get(from) ?? []).some((e) => bfs(adj, e.to).has(from));
    const holds = kind === "never" ? !found : found;
    return [{ ...rule, holds, path: kind === "never" && found ? pathTo(prev, to) : [] }];
  });
}

function checkAnchors(m: Parsed, corpus: Corpus, features: Set<string>) {
  const drift: string[] = [];
  for (const [id, state] of m.states) {
    if (!state.tags.has("derived") && !corpus.hasQuoted(id)) {
      drift.push(`state '${id}' not found as a quoted string in code (tag it [derived] if it isn't stored)`);
    }
  }
  for (const t of m.transitions) {
    if (t.anchor && !corpus.hasAnchor(t.anchor)) drift.push(`anchor '${t.anchor}' (${t.from} -> ${t.to}) not found in code`);
  }
  if (m.source && !fs.existsSync(path.resolve(corpus.root, m.source))) drift.push(`source '${m.source}' does not exist`);
  for (const t of m.transitions) {
    if (t.feature && !features.has(t.feature)) drift.push(`feature '${t.feature}' (${t.from} -> ${t.to}) has no feature file`);
  }
  return drift;
}

export function checkMachine(file: string, text: string, corpus: Corpus, features: Set<string>) {
  const m = parseMachine(file, text);
  const adj: Graph = new Map();
  if (m.errors.length) return { ...m, adj, edges: [], graph: [], waiting: [], results: [], drift: [], flags: ["invalid"] };
  const tagged = (tag: string) => [...m.states.keys()].filter((id) => m.states.get(id)!.tags.has(tag));
  const starts = tagged("start"), ends = new Set(tagged("end"));
  if (m.states.size && !starts.length) m.errors.push("States: no state tagged [start]");
  const edges = expand(m, ends);
  for (const e of edges) {
    if (!adj.has(e.from)) adj.set(e.from, []);
    adj.get(e.from)!.push(e);
  }
  const { graph, waiting } = checkGraph(m, adj, starts, ends);
  const results = checkRules(m, adj);
  const drift = checkAnchors(m, corpus, features);
  const flags: string[] = [];
  if (results.some((r) => !r.holds)) flags.push("rule-broken");
  for (const kind of ["unreachable", "dead-end", "trap", "end-with-exit"]) {
    if (graph.some((g) => g.kind === kind)) flags.push(kind);
  }
  if (drift.length) flags.push("drift");
  if (m.transitions.some((t) => !t.anchor)) flags.push("unanchored");
  if (!m.rules.length) flags.push("no-rules");
  if (m.owner?.toLowerCase() === "unowned") flags.push("unowned");
  return { ...m, adj, edges, graph, waiting, results, drift, flags };
}

export type Machine = ReturnType<typeof checkMachine>;
