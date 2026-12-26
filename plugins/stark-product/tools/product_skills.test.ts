// The rules of the skills that a program can check.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { CONTEXT_FILES } from "./product_layout_lib.ts";

const plugin = path.join(import.meta.dirname, "..");
const read = (...parts: string[]) => fs.readFileSync(path.join(plugin, ...parts), "utf8");
const names = fs.readdirSync(path.join(plugin, "skills")).filter((n) => fs.existsSync(path.join(plugin, "skills", n, "SKILL.md"))).sort();
const files = fs.readdirSync(path.join(plugin, "skills"), { recursive: true, encoding: "utf8" }).filter((f) => f.endsWith(".md"));
const WORD_BUDGET = 1500; // detail goes to references/

test("the plugin holds its 18 skills, each inside the word budget and with its origin line", () => {
  assert.equal(names.length, 18);
  for (const name of names) {
    const text = read("skills", name, "SKILL.md");
    const words = text.split(/\s+/).length;
    assert.ok(words <= WORD_BUDGET, `${name}: ${words} words; the budget is ${WORD_BUDGET}`);
    assert.match(text, /From VGrss\/Acumen \(Apache-2\.0\), changed/, name);
  }
  assert.match(read("LICENSE"), /Apache License[\s\S]*Copyright 2026 Victor Gross/);
});

test("each .product/ path that a skill names is a known place, and only `migrate` names the old layout", () => {
  const docs = [".product/roadmap.md", ".product/features.md", ".product/increments", ".product/reports"];
  const known = [...CONTEXT_FILES.map(([rel]) => rel), ...docs].filter((rel) => rel.startsWith(".product/"));
  let seen = 0;
  for (const file of files) for (const [i, line] of read("skills", file).split("\n").entries()) {
    for (const [ref] of line.matchAll(/\.product\/[A-Za-z0-9_./<>-]+/g)) {
      const rel = ref.replace(/[./]+$/, "");
      if (rel === ".product/[file]") continue;
      seen++;
      assert.ok(known.some((k) => rel === k || rel.startsWith(`${k}/`)), `${file}:${i + 1} names ${ref}`);
    }
    if (/\.acumen|acumen\.py/.test(line)) assert.match(line, /`migrate/, `${file}:${i + 1} names the old layout`);
  }
  assert.ok(seen > 50, "found almost no path; this check would pass on nothing");
});

test("each command that a skill names is a skill, and the card lists each skill once", () => {
  for (const file of files) for (const [, name] of read("skills", file).matchAll(/\/stark-product:([a-z-]+)/g)) {
    assert.ok(name === "name" || names.includes(name!), `${file} names /stark-product:${name}`);
  }
  const card = [...read("skills", "cheatsheet", "SKILL.md").matchAll(/^  ([a-z]+) {2,}\S/gm)].map((m) => m[1]!);
  assert.deepEqual(card.sort(), names);
});
