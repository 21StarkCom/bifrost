#!/usr/bin/env node
// Ported from acumen.py of VGrss/Acumen (Apache-2.0); see ../NOTICE.md.

import fs from "node:fs";
import path from "node:path";
import { parseCli } from "./cli_args_lib.ts";
import { isMainModule } from "./main_module_lib.ts";
import { agents } from "./product_agents_lib.ts";
import { check, checkText } from "./product_check_lib.ts";
import { context, contextText } from "./product_context_lib.ts";
import { isDir, PRODUCT_DIR } from "./product_layout_lib.ts";
import { KINDS, lint, lintText } from "./product_lint_lib.ts";
import { migrate, migrationText, oldLayout } from "./product_migrate_lib.ts";

const USAGE = `usage: product_docs.ts COMMAND [--root DIR] [--json]

  context                Show product context, age, docs and health.
  check [--write]        Check .product/ and optionally refresh indexes and charts.
  lint FILE [--type KIND]
                         Check an increment, critique, report or generic document.
  agents [--write]       Check or update the Product block in CLAUDE.md and AGENTS.md.
  migrate [--write]      Plan or apply a move from the old Acumen layout.

The root defaults to the current directory. FILE is relative to the current directory.
Exit codes are 0 for success, 1 for findings and 2 for bad input or nothing to check.
`;

function options(argv: string[]) {
  const cmd = argv[0], tail = argv.slice(1);
  if (["help", "--help", "-h"].includes(cmd)) return null;
  if (!cmd) throw new Error("a command is required");
  if (!["context", "check", "lint", "agents", "migrate"].includes(cmd)) throw new Error(`unknown command: ${cmd}`);
  for (const token of tail) {
    if (token === "--") break;
    if (/^-[^-]/.test(token) && token !== "-h") throw new Error(`unknown argument: ${token}`);
    if (token === "--root=") throw new Error("--root requires a value");
  }
  const writable = ["check", "agents", "migrate"].includes(cmd);
  const { flags, positionals, help } = parseCli(tail, {
    values: cmd === "lint" ? ["--root", "--type"] : ["--root"],
    switches: writable ? ["--json", "--write"] : ["--json"],
    positionals: cmd === "lint" ? 1 : 0, equals: true,
  });
  if (help) return null;
  const file = positionals[0], type = flags.get("type"), root = flags.get("root");
  if (cmd === "lint" && !file) throw new Error("lint requires a file");
  if (type !== undefined && (typeof type !== "string" || !KINDS.includes(type))) {
    throw new Error(`--type must be one of ${KINDS.join(", ")}`);
  }
  if (root === "" || root === true) throw new Error("--root requires a value");
  return { cmd, file, type, root: path.resolve(root ?? "."), write: flags.has("write"), json: flags.has("json") };
}

function run({ cmd, file, type, root, write, json }: NonNullable<ReturnType<typeof options>>) {
  if ((cmd === "context" || cmd === "check") && !isDir(path.join(root, PRODUCT_DIR))) {
    const error = oldLayout(root) ? "this repo has the old Acumen layout; run product_docs.ts migrate --write"
      : "no product context here; run /stark-product:teach";
    console.log(json ? JSON.stringify({ error }) : error);
    return 2;
  }
  switch (cmd) {
    case "context": {
      const ctx = context(root);
      process.stdout.write(json ? JSON.stringify(ctx, null, 2) : contextText(ctx) + "\n");
      return 0;
    }
    case "check": {
      const rep = check(root, write);
      console.log(json ? JSON.stringify(rep, null, 2) : checkText(rep));
      return rep.ok ? 0 : 1;
    }
    case "agents": {
      const status = agents(root, write);
      if (json) console.log(JSON.stringify(status, null, 2));
      else for (const [name, state] of Object.entries(status)) console.log(`  ${name} ${".".repeat(12 - name.length)} ${state}`);
      return Object.values(status).includes("ok") ? 0 : 1;
    }
    case "migrate": {
      const { code, report } = migrate(root, write);
      console.log(json ? JSON.stringify(report, null, 2) : migrationText(report));
      return code;
    }
    default: {
      let text: string;
      try {
        text = fs.readFileSync(file, "utf8").replace(/\r\n?/g, "\n");
      } catch (err) {
        const e = err as NodeJS.ErrnoException;
        const reason = e.code === "ENOENT" ? "[Errno 2] No such file or directory"
          : e.code === "EISDIR" ? "[Errno 21] Is a directory" : null;
        console.log(`cannot read ${file}: ${reason ? `${reason}: '${file}'` : e.message}`);
        return 2;
      }
      const report = lint(text, file, root, type);
      console.log(json ? JSON.stringify(report, null, 2) : lintText(report));
      return report.ok ? 0 : 1;
    }
  }
}

export function main(argv: string[]): number {
  let args;
  try {
    args = options(argv);
  } catch (err) {
    process.stderr.write(`${(err as Error).message}\n${USAGE}`);
    return 2;
  }
  if (!args) {
    process.stdout.write(USAGE);
    return 0;
  }
  try {
    return run(args);
  } catch (err) {
    process.stderr.write(`product_docs.ts: ${(err as Error).message}\n`);
    return 2;
  }
}

if (isMainModule(import.meta.url)) process.exitCode = main(process.argv.slice(2));
