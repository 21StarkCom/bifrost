import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { test } from "node:test";

const tool = path.join(import.meta.dirname, "factory_run_list.ts");

// A fake slackctl records each call (command, write gate, --json, and the args
// file it reads on stdin) and answers as slackctl does. A fake ticketctl
// answers `task show --json`, with EI-3 done. Both are POSIX shell: a Node
// start costs up to a second on a busy host.
const FAKE_SLACKCTL = `#!/bin/sh
cmd=""; args=null; json=false; file=""
for a in "$@"; do
  case "$a" in
    --json) json=true ;;
    --args-file) file=next ;;
    *) if [ "$file" = next ]; then file=$a; else cmd="$cmd\${cmd:+ }$a"; fi ;;
  esac
done
[ "$file" = "-" ] && args=$(cat)
printf '{"cmd":"%s","gate":"%s","json":%s,"args":%s}\\n' "$cmd" "\${TYR_SLACK_LIST_WRITES_ENABLE:-}" "$json" "$args" >> "$FAKE_LOG"
case "$cmd" in
  "list create") printf '{"list_id":"F0TEST","schema":[{"key":"title","id":"Col_title"},{"key":"done","id":"Col_done"},{"key":"status","id":"Col_status"},{"key":"kind","id":"Col_kind"},{"key":"epic","id":"Col_epic"},{"key":"pr","id":"Col_pr"},{"key":"notes","id":"Col_notes"}]}' ;;
  "auth test") printf '{"ok":true,"url":"https://x.slack.com/","team_id":"T1","user_id":"U1"}' ;;
  "list access set") if [ -n "\${FAKE_SHARE_FAIL:-}" ]; then echo "slackctl list access set: invalid_arguments" >&2; exit 1; elif [ -n "\${FAKE_OWNER:-}" ]; then printf '{"list_id":"F0TEST","failed_to_update_user_ids":["U1"],"complete":false}'; else printf '{"list_id":"F0TEST","complete":true}'; fi ;;
  "list item create") printf '{"id":"Rec%s","list_id":"F0TEST","created_by":"%s"}' "$(grep -c '"list item create"' "$FAKE_LOG")" "\${FAKE_OWNER:-UBOT}" ;;
  "list items update") printf '{"list_id":"F0TEST","updated":true}' ;;
  *) echo "unknown command $cmd" >&2; exit 2 ;;
esac
`;
const FAKE_TICKETCTL = `#!/bin/sh
for id; do :; done
state=Open; canonical=Open
[ "$id" = "EI-3" ] && state=Done && canonical=done
printf '{"item":{"name":"Title of %s","state":"%s","canonical_state":"%s","ref":{"url":"https://evinced.atlassian.net/browse/%s"}}}' "$id" "$state" "$canonical" "$id"
`;

// FAKE_OWNER makes slackctl write as that user: Slack refuses the share to the
// owner, and each item it makes names that user in created_by.
function fixture(extraEnv: Record<string, string> = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "factory-run-list-"));
  const bin = path.join(dir, "bin");
  const progress = path.join(dir, "progress");
  const state = path.join(dir, "state");
  for (const d of [bin, progress, state]) fs.mkdirSync(d);
  fs.writeFileSync(path.join(bin, "slackctl"), FAKE_SLACKCTL, { mode: 0o755 });
  fs.writeFileSync(path.join(bin, "ticketctl"), FAKE_TICKETCTL, { mode: 0o755 });
  const log = path.join(dir, "slackctl.jsonl");
  fs.writeFileSync(log, "");
  // The fakes need only sh, cat, grep and printf; no folder that may hold a real slackctl.
  const env = {
    HOME: dir, PATH: [bin, "/usr/bin", "/bin"].join(path.delimiter),
    STARK_STATE_ROOT: state, STARK_FACTORY_DIR: progress, FACTORY_RUN_LIST_GAP_MS: "0", FAKE_LOG: log, ...extraEnv,
  };
  const run = (...args: string[]) => {
    const r = spawnSync(process.execPath, [tool, ...args], { cwd: dir, env, encoding: "utf8", timeout: 30_000 });
    return { status: r.status, out: `${r.stdout}${r.stderr}` };
  };
  const calls = () => fs.readFileSync(log, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l) as { cmd: string; args: any; gate: string; json: boolean });
  const put = (name: string, data: unknown) => fs.writeFileSync(path.join(progress, name), JSON.stringify(data));
  return { dir, progress, state, run, calls, put };
}

test("start makes and shares the List; sync adds each row once and writes the changed cells; watch ends after the run", () => {
  const f = fixture();
  try {
    f.put("supervisor-SUPERVISOR-1.json", { epics: ["EI-1", "EI-5"], orchestrators: { "EI-1": { state: "live" }, "EI-5": { state: "queued" } } });
    f.put("run-EI-1.json", { epic: "EI-1", tickets: ["EI-2", "EI-3"], titles: { "EI-2": "two" } });
    f.put("EI-2.json", { id: "EI-2", stage: "pr", pr: "https://github.com/o/tyr/pull/7" });
    const kids = path.join(f.dir, "children.json");
    fs.writeFileSync(kids, JSON.stringify({ "EI-5": ["EI-6"] }));

    const started = f.run("start", "SUPERVISOR-1", "--name", "Test run", "--children", kids, "--no-watch");
    assert.equal(started.status, 0, started.out);
    assert.match(started.out, /List: https:\/\/x\.slack\.com\/lists\/T1\/F0TEST/);
    let calls = f.calls();
    assert.deepEqual(calls.map((c) => c.cmd), ["list create", "auth test", "list access set"]);
    assert.equal(calls[0]!.args.name, "Test run");
    assert.deepEqual(calls[0]!.args.schema[4].options.choices.map((c: { value: string; label: string }) => `${c.value} ${c.label}`), ["EI-1 01 Title of EI-1", "EI-5 02 Title of EI-5"]);
    assert.deepEqual(calls.map((c) => [c.gate, c.json]), [["1", true], ["", true], ["1", true]]);
    assert.equal(calls[1]!.args, null, "auth test takes no args file");
    assert.deepEqual(calls[2]!.args, { list_id: "F0TEST", access_level: "write", user_ids: ["U1"] });

    const first = f.run("sync", "SUPERVISOR-1", "--ticketctl");
    assert.equal(first.status, 0, first.out);
    assert.match(first.out, /5 rows added/);
    calls = f.calls();
    const made = calls.filter((c) => c.cmd === "list item create");
    assert.deepEqual(made.map((c) => c.args.initial_fields[0].rich_text[0].elements[0].elements[0].text), ["EI-1", "EI-2", "EI-3", "EI-5", "EI-6"]);
    assert.ok(made.every((c) => c.gate === "1" && c.json));
    const update = calls.filter((c) => c.cmd === "list items update");
    assert.equal(update.length, 1);
    const cells = update[0]!.args.cells as Array<Record<string, unknown>>;
    assert.ok(cells.some((c) => c.column_id === "Col_status" && (c.select as string[])[0] === "pr_open"));
    assert.ok(cells.some((c) => c.column_id === "Col_pr" && JSON.stringify(c.rich_text).includes("tyr#7")));
    assert.ok(cells.some((c) => c.column_id === "Col_notes" && c.text === "1 of 2 done, Orchestrator live"));

    const before = f.calls().length;
    const second = f.run("sync", "SUPERVISOR-1");
    assert.equal(second.status, 0, second.out);
    assert.match(second.out, /0 rows added, 0 cells/);
    assert.equal(f.calls().length, before);

    fs.rmSync(path.join(f.progress, "supervisor-SUPERVISOR-1.json"));
    const watched = f.run("watch", "SUPERVISOR-1", "--interval", "1");
    assert.equal(watched.status, 0, watched.out);
    assert.match(watched.out, /run file gone: final sync done, watcher ends/);
    assert.match(watched.out, /EI-1 status=blocked/);
    assert.equal(fs.existsSync(path.join(f.state, "factory-run-lists", "SUPERVISOR-1.pid")), false);

    const stopped = f.run("stop", "SUPERVISOR-1");
    assert.equal(stopped.status, 0, stopped.out);
    assert.match(stopped.out, /no watcher of SUPERVISOR-1 runs/);
  } finally {
    fs.rmSync(f.dir, { recursive: true, force: true });
  }
});

test("a --tickets Orchestrator run gets no epic row, and a missing run file refuses", () => {
  const f = fixture();
  try {
    assert.match(f.run("start", "ORCHESTRATOR-20", "--no-watch").out, /no run file for ORCHESTRATOR-20/);
    assert.equal(f.calls().length, 0);
    f.put("run-ORCHESTRATOR-20.json", { epic: "EI-20", tickets: ["EI-20", "EI-21"] });
    assert.equal(f.run("start", "ORCHESTRATOR-20", "--no-watch").status, 0);
    assert.equal(f.calls()[0]!.args.name, "ORCHESTRATOR-20 (Orchestrator)");
    const synced = f.run("sync", "ORCHESTRATOR-20");
    assert.equal(synced.status, 0, synced.out);
    const made = f.calls().filter((c) => c.cmd === "list item create");
    assert.deepEqual(made.map((c) => c.args.initial_fields[2].select[0]), ["task", "task"]);
  } finally {
    fs.rmSync(f.dir, { recursive: true, force: true });
  }
});

test("a share refused to the List's owner ends at the first sync, and a later start shares no more", () => {
  const f = fixture({ FAKE_OWNER: "U1" });
  try {
    f.put("run-EI-30.json", { epic: "EI-30", tickets: ["EI-31"] });
    const started = f.run("start", "EI-30", "--no-watch");
    assert.equal(started.status, 0, started.out);
    assert.match(started.out, /share incomplete: when slackctl writes with the token of U1, that user owns the List/);
    const stateFile = path.join(f.state, "factory-run-lists", "EI-30.json");
    assert.equal(JSON.parse(fs.readFileSync(stateFile, "utf8")).shared, false);

    const synced = f.run("sync", "EI-30");
    assert.equal(synced.status, 0, synced.out);
    assert.match(synced.out, /U1 writes the List with its own token, so it owns the List and needs no share/);
    assert.equal(JSON.parse(fs.readFileSync(stateFile, "utf8")).shared, true);

    const before = f.calls().length;
    assert.equal(f.run("start", "EI-30", "--no-watch").status, 0);
    assert.equal(f.calls().length, before, "a start after the owner check calls slackctl no more");
  } finally {
    fs.rmSync(f.dir, { recursive: true, force: true });
  }
});

test("a share that fails with an error still prints the List, and the next start tries it again", () => {
  const f = fixture({ FAKE_SHARE_FAIL: "1" });
  try {
    f.put("run-EI-50.json", { epic: "EI-50", tickets: ["EI-51"] });
    const started = f.run("start", "EI-50", "--no-watch");
    assert.equal(started.status, 0, started.out);
    assert.match(started.out, /share failed, the next start tries it again: slackctl list access set exit 1/);
    assert.match(started.out, /List: https:\/\/x\.slack\.com\/lists\/T1\/F0TEST/);
    const stateFile = path.join(f.state, "factory-run-lists", "EI-50.json");
    assert.equal(JSON.parse(fs.readFileSync(stateFile, "utf8")).shared, false);
    const before = f.calls().length;
    assert.equal(f.run("start", "EI-50", "--no-watch").status, 0);
    assert.deepEqual(f.calls().slice(before).map((c) => c.cmd), ["auth test", "list access set"]);
  } finally {
    fs.rmSync(f.dir, { recursive: true, force: true });
  }
});

test("a share refused to another user stays open: the next start tries it again", () => {
  const f = fixture({ FAKE_OWNER: "U9" });
  try {
    f.put("run-EI-40.json", { epic: "EI-40", tickets: ["EI-41"] });
    assert.equal(f.run("start", "EI-40", "--no-watch").status, 0);
    const synced = f.run("sync", "EI-40");
    assert.equal(synced.status, 0, synced.out);
    assert.doesNotMatch(synced.out, /needs no share/);
    const before = f.calls().length;
    assert.equal(f.run("start", "EI-40", "--no-watch").status, 0);
    assert.deepEqual(f.calls().slice(before).map((c) => c.cmd), ["auth test", "list access set"]);
  } finally {
    fs.rmSync(f.dir, { recursive: true, force: true });
  }
});

test("bad arguments refuse with the usage and exit 2", () => {
  const f = fixture();
  try {
    for (const args of [["start"], ["go", "SUPERVISOR-1"], ["sync", "SUPERVISOR-1", "--name", "x"], ["watch", "SUPERVISOR-1", "--interval", "0"], ["start", "SUPERVISOR-1", "--bogus"]]) {
      const r = f.run(...args);
      assert.equal(r.status, 2, `${args.join(" ")}: ${r.out}`);
      assert.match(r.out, /usage: factory_run_list\.ts/);
    }
    const bad = f.run("sync", "nope");
    assert.equal(bad.status, 1);
    assert.match(bad.out, /not a run id/);
    assert.equal(f.calls().length, 0);
  } finally {
    fs.rmSync(f.dir, { recursive: true, force: true });
  }
});
