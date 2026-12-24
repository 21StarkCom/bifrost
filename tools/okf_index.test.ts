/** okf-index.ts, run by bun as the skill runs it: from `/`, on the absolute path of a scratch bundle. Skipped with no `bun`. */
import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const script = fileURLToPath(new URL("../skill/stark-okf/okf-index.ts", import.meta.url));
const skip = spawnSync("bun", ["--version"]).status === 0 ? false : "no bun on the PATH";

let bundle: string;
beforeEach(() => {
  bundle = join(mkdtempSync(join(tmpdir(), "okf-index-")), "Tea garden");
  mkdirSync(join(bundle, "rows (old)"), { recursive: true });
});
afterEach(() => rmSync(resolve(bundle, ".."), { recursive: true, force: true }));

const note = (name: string, keys: Record<string, string>): void =>
  writeFileSync(join(bundle, name), `---\ntype: research\n${Object.entries(keys).map(([k, v]) => `${k}: ${JSON.stringify(v)}\n`).join("")}---\n\nThe first sentence of the text.\n`);
const bun = (...args: string[]) => spawnSync("bun", ["--cwd=/", script, ...args], { encoding: "utf8" });
const run = (...args: string[]): string => {
  const r = bun(bundle, ...args);
  assert.equal(r.stderr, "");
  return r.stdout;
};
const index = (): string => readFileSync(join(bundle, "index.md"), "utf8");
const has = (text: string, part: string): void => assert.ok(text.includes(part), `${JSON.stringify(part)} is not in ${JSON.stringify(text)}`);

describe("okf-index", { skip }, () => {
  it("prints its usage for help, and does nothing", () => {
    note("water.md", { title: "Water" });
    for (const args of [["--help"], ["-h"], ["help"], [bundle, "--write", "--help"]]) {
      const r = bun(...args);
      assert.deepEqual([r.status, r.stdout, r.stderr], [0, "usage: bun --cwd=/ okf-index.ts <absolute folder> [--write]\n", ""], args.join(" "));
    }
    assert.equal(existsSync(join(bundle, "index.md")), false);
  });

  it("refuses a missing or relative folder and an unknown argument with exit 2, and writes nothing", () => {
    note("water.md", { title: "Water" });
    for (const args of [[], ["--write"], ["."], ["Tea garden", "--write"], ["~/x", "--write"], [bundle, "--wirte"], [bundle, "--write", "x"]]) {
      const r = bun(...args);
      assert.deepEqual([r.status, r.stdout, r.stderr], [2, "", "usage: bun --cwd=/ okf-index.ts <absolute folder> [--write]\n"], args.join(" "));
    }
    assert.equal(existsSync(join(bundle, "index.md")), false);
  });

  it("makes the first index.md, names each note with no description, and then only changes the entries", () => {
    note("water.md", { title: "Water", description: "How much water a row gets." });
    note("rows (old)/a b.md", { title: "Old rows" });
    writeFileSync(join(bundle, "log.md"), "# Log\n");
    assert.equal(run(), "2 notes, 2 new entries, not written\nno description: rows (old)/a b.md\n");
    assert.equal(existsSync(join(bundle, "index.md")), false);
    run("--write");
    assert.equal(index(), '---\nokf_version: "0.3"\ntitle: "Tea garden"\n---\n\n# Not grouped\n\n* [Old rows](rows%20%28old%29/a%20b.md)\n* [Water](water.md) - How much water a row gets.\n');
    assert.equal(run("--write"), "2 notes, 0 new entries, no change\nno description: rows (old)/a b.md\n");

    writeFileSync(join(bundle, "index.md"), index().replace("# Not grouped", "# Rows\n\nBy hand."));
    note("water.md", { title: "Water", description: "How much water each row gets." });
    note("pots.md", { title: "Pots" });
    rmSync(join(bundle, "rows (old)/a b.md"));
    run("--write");
    note("cups.md", { title: "Cups" });
    run("--write");
    has(index(), "# Rows\n\nBy hand.\n\n* [Water](water.md) - How much water each row gets.\n\n# Not grouped\n\n* [Pots](pots.md)\n* [Cups](cups.md)\n");
  });

  it("keeps each line that names no note of the bundle, and each entry of a note in two groups", () => {
    note("water.md", { title: "Water", description: "New words." });
    writeFileSync(join(bundle, "rows (old)/index.md"), "# Rows\n");
    const stays = "* [Old rows](rows%20(old)/index.md) - a folder\n* [Next](../x.md) - another bundle\n* [Site](https://example.com/a.md)\n* [Folder](rows/) - no file\n* [Half](50%.md) - an odd link\n";
    writeFileSync(join(bundle, "index.md"), `# A\n\n${stays}- [Water](./water.md) - old\n* [Gone](gone.md) - old\n\n# B\n\n* [Water](/water.md)\n`);
    assert.equal(run("--write"), "replaced: - [Water](./water.md) - old\nreplaced: * [Gone](gone.md) - old\nreplaced: * [Water](/water.md)\n1 notes, 0 new entries, written\n");
    assert.equal(index(), `# A\n\n${stays}- [Water](water.md) - New words.\n\n# B\n\n* [Water](water.md) - New words.\n`);
  });

  it("keeps the words of a person for a note with no description, and a sample in a code fence or a comment", () => {
    note("water.md", { title: "Water", description: "<one sentence that says what the note answers>" });
    note("pots.md", { title: "Pots", description: "Which pots to buy." });
    const stays = "* [Water](water.md) - how much, by hand\n\n```\n* [Pots](pots.md) - a sample\n```\n\n<!--\n* [Pots](pots.md) - hidden\n-->\n\nA pot --> a row. <!-- one line -->\n\n```pot``` is code.\n";
    writeFileSync(join(bundle, "index.md"), `# A\n\n${stays}`);
    assert.equal(run("--write"), "2 notes, 1 new entries, written\nno description: water.md\n");
    assert.equal(index(), `# A\n\n${stays}\n# Not grouped\n\n* [Pots](pots.md) - Which pots to buy.\n`);
    note("water.md", { title: "Water", description: "How much water a row gets." });
    note("pots.md", { title: "Pots", description: "Which pots stand where." });
    assert.equal(run("--write"), "replaced: * [Water](water.md) - how much, by hand\nreplaced: * [Pots](pots.md) - Which pots to buy.\n2 notes, 0 new entries, written\n");
  });

  it("keeps a link to another site in each form", () => {
    note("water.md", { title: "Water", description: "How much." });
    const stays = "* [Site](<https://example.com/a.md>) - in brackets\n* [Host](//example.com/a.md) - no scheme\n* [App](vscode-insiders://file/a.md) - an odd scheme\n";
    writeFileSync(join(bundle, "index.md"), `# A\n\n${stays}* [Water](<water.md>) - old\n`);
    assert.equal(run("--write"), "replaced: * [Water](<water.md>) - old\n1 notes, 0 new entries, written\n");
    assert.equal(index(), `# A\n\n${stays}* [Water](water.md) - How much.\n`);
  });

  it("takes the wrapped lines of an entry with it, and no other line", () => {
    note("water.md", { title: "Water", description: "How much." });
    note("pots.md", { title: "Pots" });
    writeFileSync(join(bundle, "index.md"), "# A\n\n* [Pots](pots.md) - by hand,\n  on two lines\n* [Water](water.md) - old,\n  on two lines\n  * a point by hand\n* [Gone](gone.md) - old,\n  on two lines\n\n  By hand.\n");
    run("--write");
    assert.equal(index(), "# A\n\n* [Pots](pots.md) - by hand,\n  on two lines\n* [Water](water.md) - How much.\n  * a point by hand\n\n  By hand.\n");
  });

  it("finds the entries after a fence in a list and a comment mark in code, and refuses a fence with no end", () => {
    note("water.md", { title: "Water", description: "How much." });
    for (const sample of ["* ```sh\n  x\n  ```", "1. ~~~ a`b\n   x\n   ~~~", "```md\n```sh\nx\n```", "Use `<!--` for a comment."]) {
      writeFileSync(join(bundle, "index.md"), `# A\n\n${sample}\n\n* [Water](water.md) - old\n`);
      run("--write");
      assert.equal(index(), `# A\n\n${sample}\n\n* [Water](water.md) - How much.\n`);
    }
    for (const open of ["```sh\nx\n", "<!-- x\n"]) {
      writeFileSync(join(bundle, "index.md"), `# A\n\n${open}`);
      has(bun(bundle, "--write").stderr, "is not closed");
      assert.equal(index(), `# A\n\n${open}`);
    }
  });

  it("keeps an entry one line of at most 300 plain characters, and takes no word from the text of a note", () => {
    note("a.md", { title: "A `code` [x](https://example.com) <b>", description: `![i](x.png)\n# H\u200b\u202e\ufe0f\u{e0041} \`and\` ${"é".repeat(400)}` });
    note("b.md", { title: "B".repeat(400), description: "gone" });
    writeFileSync(join(bundle, "c](x).md"), "---\ntitle: [\n---\n");
    run("--write");
    const lines = index().trimEnd().split("\n").slice(7);
    assert.ok(lines[0]!.startsWith("* [A \\`code\\` \\[x\\](https://example.com) \\<b\\>](a.md) - \\!\\[i\\](x.png) # H \\`and\\` éé"), lines[0]);
    assert.doesNotMatch(lines[0]!, /[\u200b\u202e\ufe0f\u{e0041}]/u);
    assert.equal([...lines[0]!.replace("](a.md) - ", "").slice(3).replaceAll("\\", "")].length, 300);
    assert.equal(lines[1], `* [${"B".repeat(299)}…](b.md)`);
    assert.equal(lines[2], "* [c\\](x).md](c%5D%28x%29.md)");
    assert.ok(!index().includes("first sentence"));
    assert.equal(run("--write"), "3 notes, 0 new entries, no change\nno description: c](x).md\n");
  });

  it("reads and writes no file behind a link, and takes odd keys and links", () => {
    const outside = resolve(bundle, "../outside.md");
    writeFileSync(outside, "---\ntitle: Private\n---\n");
    symlinkSync(outside, join(bundle, "link.md"));
    symlinkSync(resolve(bundle, ".."), join(bundle, "up"));
    writeFileSync(join(bundle, "odd.md"), "---\ntitle: {toString: x}\ndescription: [a, b]\n---\n");
    assert.equal(run("--write"), "1 notes, 1 new entries, written\nno description: odd.md\n");
    has(index(), "\n\n# Not grouped\n\n* [odd.md](odd.md)\n");
    assert.ok(!index().includes("Private"));
    rmSync(join(bundle, "index.md"));
    symlinkSync(outside, join(bundle, "index.md"));
    has(bun(bundle, "--write").stderr, "index.md is no file");
    assert.equal(readFileSync(outside, "utf8"), "---\ntitle: Private\n---\n");
  });
});
