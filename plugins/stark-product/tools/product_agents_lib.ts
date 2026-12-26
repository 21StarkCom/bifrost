// Ported from acumen.py of VGrss/Acumen (Apache-2.0); see ../NOTICE.md.

import fs from "node:fs";
import path from "node:path";
import { readText } from "./product_layout_lib.ts";
import { syncBlock } from "./product_markdown_lib.ts";

const FILES = ["CLAUDE.md", "AGENTS.md"];
const START = "<!-- product:agents:start -->", END = "<!-- product:agents:end -->";
const BLOCK = [
  START, "## Product", "",
  "- Before a user-facing change, state the bet: who it is for, the outcome, the measure (baseline → target), " +
    "the proof, what you are not building. Unknown slot: write `unknown`, never invent it.",
  "- Use the personas, metrics and features in `.product/`. Anything new is flagged as new.",
  "- Build the smallest change that moves the measure.",
  "- After shipping, update `.product/features/` with the `stark-product:features` skill, which checks the map.",
  END,
].join("\n");

export function agentsStatus(root: string) {
  const status: Record<string, string> = {};
  for (const name of FILES) {
    const text = readText(root, name);
    if (text === null) status[name] = "absent";
    else if (!text.includes(START)) status[name] = "missing";
    else status[name] = syncBlock(text, START, END, BLOCK).state === "ok" ? "ok" : "stale";
  }
  return status;
}

export function agentEdits(root: string, migrate: boolean) {
  const edits = new Map<string, string>(), seen = new Set<string>();
  const start = migrate ? "<!-- acumen:agents:start -->" : START;
  const end = migrate ? "<!-- acumen:agents:end -->" : END;
  for (const name of FILES) {
    const file = path.join(root, name);
    if (!fs.existsSync(file)) continue;
    const real = fs.realpathSync(file);
    if (seen.has(real)) continue;
    seen.add(real);
    const text = fs.readFileSync(file, "utf8");
    const block = syncBlock(text, start, end, BLOCK);
    // An unpaired marker still identifies a stale block. Leave the surrounding instructions alone.
    const next = migrate && block.state === "missing" ? text.replaceAll(start, START).replaceAll(end, END)
      : text.trim() ? block.text : BLOCK + "\n";
    if (next === text) continue;
    const target = FILES.find((n) => path.join(root, n) === real) ?? name;
    edits.set(target, next);
  }
  if (!migrate && !seen.size) edits.set("CLAUDE.md", BLOCK + "\n");
  return edits;
}

export function agents(root: string, write: boolean) {
  if (write) for (const [name, text] of agentEdits(root, false)) fs.writeFileSync(path.join(root, name), text);
  return agentsStatus(root);
}
