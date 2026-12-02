import assert from "node:assert/strict";
import { test } from "node:test";
import {
  type RowRecord,
  STATUS_CHOICES, cellFor, chunks, diffCells, epicCells, epicLabel, freshSent, orchestratorTickets, orchestratorTitles,
  isRetryable, isTicketId, listSchema, parseChildren, planRows, prName, resultObject, runFileName, runView, taskCells, ticketctlState, titleRichText,
} from "./factory_run_list_lib.ts";

test("runFileName maps a run id to its run file and refuses anything else", () => {
  assert.deepEqual(runFileName("SUPERVISOR-17981"), { kind: "supervisor", file: "supervisor-SUPERVISOR-17981.json" });
  assert.deepEqual(runFileName("STARK-19039"), { kind: "orchestrator", file: "run-STARK-19039.json" });
  assert.deepEqual(runFileName("ORCHESTRATOR-17489"), { kind: "orchestrator", file: "run-ORCHESTRATOR-17489.json" });
  for (const bad of ["17981", "SUPERVISOR-", "stark-1", "../SUPERVISOR-1", "SUPERVISOR-1.json"]) assert.throws(() => runFileName(bad), /not a run id/);
});

test("runFileName takes a Jira run id", () => {
  assert.deepEqual(runFileName("EI-1"), { kind: "orchestrator", file: "run-EI-1.json" });
});

test("isTicketId takes a Jira ticket id, and never a launch id", () => {
  assert.equal(isTicketId("EI-1"), true);
  assert.equal(isTicketId("ORCHESTRATOR-1"), false);
  assert.equal(isTicketId("SUPERVISOR-1"), false);
});

test("ticketctlState reads the canonical state, and a dropped done as cancelled", () => {
  // Each tracker's canonical state is itself, in lower case.
  assert.equal(ticketctlState("in progress", "In Progress"), "in progress");
  assert.equal(ticketctlState("review", "In Review"), "review");
  assert.equal(ticketctlState("review", "review"), "review");
  assert.equal(ticketctlState("on hold", "On Hold"), "on hold");
  assert.equal(ticketctlState("Open", "Ready for work"), "open");
  assert.equal(ticketctlState("Closed", "Closed"), "closed");
  assert.equal(ticketctlState("cancelled", "cancelled"), "cancelled");
  assert.equal(ticketctlState("done", "Done"), "done");
  // A tracker can file a dropped ticket under done: its name says so.
  for (const name of ["Won't Do", "Won’t Do", "Cancelled", "Rejected", "Declined", "Duplicate"]) {
    assert.equal(ticketctlState("done", name), "cancelled", name);
  }
  // Only a done reads its name: a live state keeps its canonical word.
  assert.equal(ticketctlState("in progress", "Cancel requested"), "in progress");
  assert.equal(ticketctlState("", "Done"), "");
  // A ticket with no progress file reads its canonical state in the List.
  assert.equal(taskCells(undefined, ticketctlState("done", "Won't Do")).status, "cancelled");
  assert.equal(taskCells(undefined, ticketctlState("done", "Done")).status, "done");
  assert.equal(taskCells(undefined, ticketctlState("review", "In Review")).status, "in_review");
  assert.equal(taskCells(undefined, ticketctlState("review", "review")).status, "in_review");
  assert.equal(taskCells(undefined, ticketctlState("in progress", "In Progress")).status, "in_progress");
  assert.equal(taskCells(undefined, ticketctlState("Closed", "Closed")).status, "done");
  assert.equal(epicCells("queued", [], ticketctlState("done", "Won't Do")).status, "cancelled");
});

test("runView reads a Supervisor run file, and every Orchestrator ends once the file is gone", () => {
  const data = {
    epics: ["STARK-1", "STARK-2", "STARK-3", "bad"],
    orchestrators: { "STARK-1": { state: "live" }, "STARK-2": { state: "ended" }, "STARK-3": { state: "nonsense" } },
  };
  const live = runView("SUPERVISOR-1", data, false);
  assert.deepEqual(live.epics, ["STARK-1", "STARK-2", "STARK-3"]);
  assert.deepEqual(live.orchestrator, { "STARK-1": "live", "STARK-2": "ended", "STARK-3": "queued" });
  assert.equal(live.noEpicRow, false);
  assert.deepEqual(runView("SUPERVISOR-1", data, true).orchestrator, { "STARK-1": "ended", "STARK-2": "ended", "STARK-3": "ended" });
});

test("runView reads an Orchestrator run file; a --tickets run gets no epic row", () => {
  const epicRun = runView("STARK-10", { epic: "STARK-10", tickets: ["STARK-11", "STARK-12"] }, false);
  assert.deepEqual(epicRun, { kind: "orchestrator", epics: ["STARK-10"], orchestrator: { "STARK-10": "live" }, noEpicRow: false });
  const ticketsRun = runView("ORCHESTRATOR-20", { epic: "STARK-20", tickets: ["STARK-20", "STARK-21"] }, true);
  assert.deepEqual(ticketsRun, { kind: "orchestrator", epics: ["STARK-20"], orchestrator: { "STARK-20": "ended" }, noEpicRow: true });
  assert.throws(() => runView("STARK-10", { tickets: [] }, false), /names no epic/);
});

test("orchestratorTickets and orchestratorTitles keep only well-formed tickets, never the epic", () => {
  const run = { epic: "STARK-10", tickets: ["STARK-10", "STARK-11", 7, "x"], titles: { "STARK-11": " Add it ", "STARK-12": 3, bad: "no" } };
  assert.deepEqual(orchestratorTickets(run), ["STARK-11"]);
  assert.deepEqual(orchestratorTitles(run), { "STARK-11": "Add it" });
  assert.deepEqual(orchestratorTickets(undefined), []);
});

test("parseChildren takes a map of epic to ticket ids and refuses any other shape", () => {
  assert.deepEqual(parseChildren({ "STARK-1": ["STARK-2", "STARK-3", "STARK-2"] }), { "STARK-1": ["STARK-2", "STARK-3"] });
  assert.deepEqual(parseChildren({ "STARK-1": ["STARK-100", "STARK-12", "STARK-9"] }), { "STARK-1": ["STARK-9", "STARK-12", "STARK-100"] });
  assert.deepEqual(parseChildren({ "EI-1": ["EI-100", "EI-12", "EI-9"] }), { "EI-1": ["EI-9", "EI-12", "EI-100"] });
  assert.throws(() => parseChildren([]), /JSON object/);
  assert.throws(() => parseChildren({ "1": [] }), /not a ticket id/);
  assert.throws(() => parseChildren({ "EI-1": "EI-2" }), /list of ticket ids/);
  assert.throws(() => parseChildren({ "EI-1": ["EI-2", 3] }), /list of ticket ids/);
});

test("planRows puts each epic before its tickets: children first, then the Orchestrator's extra tickets, each once", () => {
  const view = runView("SUPERVISOR-1", { epics: ["STARK-1", "STARK-5"], orchestrators: {} }, false);
  const rows = planRows(view, { "STARK-1": ["STARK-2", "STARK-3"], "STARK-5": ["STARK-6"] }, {
    "STARK-1": { epic: "STARK-1", tickets: ["STARK-3", "STARK-4"] },
    "STARK-5": { epic: "STARK-5", tickets: ["STARK-4", "STARK-7"] },
  });
  assert.deepEqual(rows.map((r) => `${r.kind}:${r.id}@${r.epic}`), [
    "epic:STARK-1@STARK-1", "task:STARK-2@STARK-1", "task:STARK-3@STARK-1", "task:STARK-4@STARK-1",
    "epic:STARK-5@STARK-5", "task:STARK-6@STARK-5", "task:STARK-7@STARK-5",
  ]);
});

test("planRows of a --tickets run lists each ticket, the first one included, with no epic row", () => {
  const data = { epic: "STARK-20", tickets: ["STARK-20", "STARK-21"] };
  const rows = planRows(runView("ORCHESTRATOR-20", data, false), {}, { "STARK-20": data });
  assert.deepEqual(rows.map((r) => `${r.kind}:${r.id}@${r.epic}`), ["task:STARK-20@STARK-20", "task:STARK-21@STARK-20"]);
});

test("epicLabel numbers the epic and cuts its title to a short name", () => {
  assert.equal(epicLabel(0, "AWS monitoring: CloudWatch, canary", "STARK-1"), "01 AWS monitoring");
  assert.equal(epicLabel(9, "[spec] syn-mcp-server", "STARK-1"), "10 syn-mcp-server");
  assert.equal(epicLabel(2, "", "STARK-7"), "03 STARK-7");
  assert.equal(epicLabel(0, "x".repeat(60), "STARK-1").length, 43);
});

test("listSchema has the 7 columns of List F0CHPN3SFT7, and each select choice has a color", () => {
  const schema = listSchema([{ id: "STARK-1", label: "01 One" }, { id: "STARK-2", label: "02 Two" }]);
  assert.deepEqual(schema.map((c) => `${c.key}:${c.name}:${c.type}`), [
    "title:Ticket:text", "done:Done:checkbox", "status:Status:select", "kind:Kind:select", "epic:Epic:select", "pr:PR:text", "notes:Notes:text",
  ]);
  assert.equal(schema.filter((c) => c.is_primary_column).length, 1);
  assert.deepEqual(schema[2]!.options!.choices.map((c) => c.value), ["queued", "in_progress", "pr_open", "in_review", "merged", "done", "blocked", "cancelled"]);
  for (const col of schema) for (const c of col.options?.choices ?? []) assert.ok(c.color, `${col.key} ${c.value}`);
  assert.deepEqual(schema[4]!.options!.choices, [
    { value: "STARK-1", label: "01 One", color: "indigo" }, { value: "STARK-2", label: "02 Two", color: "blue" },
  ]);
  assert.equal(STATUS_CHOICES.length, 8);
});

test("taskCells maps each stage, a hold, and ticketctl's state", () => {
  assert.deepEqual(taskCells(undefined, undefined), { status: "queued", done: "false", pr: "", notes: "" });
  assert.equal(taskCells({ stage: "ticket" }, undefined).status, "in_progress");
  assert.deepEqual(taskCells({ stage: "pr", pr: "https://github.com/o/r/pull/9" }, "in progress"), {
    status: "pr_open", done: "false", pr: "https://github.com/o/r/pull/9", notes: "",
  });
  assert.equal(taskCells({ stage: "review" }, undefined).status, "in_review");
  assert.equal(taskCells({ stage: "merged" }, undefined).status, "merged");
  assert.equal(taskCells({ stage: "blocked" }, undefined).status, "blocked");
  assert.equal(taskCells({ stage: "odd" }, undefined).status, "in_progress");
  assert.equal(taskCells({ stage: "review", hold: "merge" }, undefined).notes, "held: merge");
  assert.deepEqual(taskCells({ stage: "closed", hold: "merge" }, undefined), { status: "done", done: "true", pr: "", notes: "" });
  assert.deepEqual(taskCells({ stage: "merged" }, "Closed"), { status: "done", done: "true", pr: "", notes: "" });
  assert.equal(taskCells({ stage: "blocked" }, "cancelled").status, "cancelled");
  assert.equal(taskCells(undefined, "on hold").status, "blocked");
  assert.equal(taskCells(undefined, "in progress").status, "in_progress");
  assert.equal(taskCells(undefined, "review").status, "in_review");
  assert.equal(taskCells({ stage: "pr" }, "on hold").status, "pr_open");
});

test("epicCells counts done tickets and reads the Orchestrator's state", () => {
  assert.deepEqual(epicCells("queued", ["queued", "queued"], undefined), { status: "queued", done: "false", pr: "", notes: "0 of 2 done" });
  assert.deepEqual(epicCells("live", ["done", "pr_open"], undefined), { status: "in_progress", done: "false", pr: "", notes: "1 of 2 done, Orchestrator live" });
  assert.equal(epicCells("reported", ["done", "queued"], undefined).status, "in_progress");
  assert.deepEqual(epicCells("ended", ["done", "blocked"], undefined), { status: "blocked", done: "false", pr: "", notes: "1 of 2 done, Orchestrator ended" });
  assert.deepEqual(epicCells("ended", ["done", "cancelled"], undefined), { status: "done", done: "true", pr: "", notes: "2 of 2 done" });
  assert.equal(epicCells("live", ["done"], undefined).status, "done");
  assert.equal(epicCells("ended", [], undefined).status, "blocked");
  assert.equal(epicCells("queued", [], "done").status, "done");
});

test("the Ticket and PR cells carry links", () => {
  assert.deepEqual(titleRichText("EI-1", "Add it", "https://evinced.atlassian.net/browse/EI-1"), [{
    type: "rich_text", elements: [{ type: "rich_text_section", elements: [
      { type: "link", url: "https://evinced.atlassian.net/browse/EI-1", text: "EI-1" }, { type: "text", text: " Add it" },
    ] }],
  }]);
  assert.deepEqual(titleRichText("STARK-1", "", ""), [{ type: "rich_text", elements: [{ type: "rich_text_section", elements: [{ type: "text", text: "STARK-1" }] }] }]);
  assert.equal(prName("https://github.com/GetEvinced/devops-infra/pull/962"), "devops-infra#962");
  assert.equal(prName("https://example.com/x"), "https://example.com/x");
  const cols = { status: "C1", done: "C2", pr: "C3", notes: "C4" };
  assert.deepEqual(cellFor(cols, "R1", "status", "done"), { row_id: "R1", column_id: "C1", select: ["done"] });
  assert.deepEqual(cellFor(cols, "R1", "done", "true"), { row_id: "R1", column_id: "C2", checkbox: true });
  assert.deepEqual(cellFor(cols, "R1", "pr", "https://github.com/o/tyr/pull/5"), {
    row_id: "R1", column_id: "C3",
    rich_text: [{ type: "rich_text", elements: [{ type: "rich_text_section", elements: [{ type: "link", url: "https://github.com/o/tyr/pull/5", text: "tyr#5" }] }] }],
  });
  assert.deepEqual(cellFor(cols, "R1", "notes", ""), { row_id: "R1", column_id: "C4", text: " " });
  assert.throws(() => cellFor({}, "R1", "notes", "x"), /no notes column/);
});

test("diffCells writes only the changed cells, and the epic counts its tickets' new statuses", () => {
  const cols = { status: "CS", done: "CD", pr: "CP", notes: "CN" };
  const rows: Record<string, RowRecord> = {
    "STARK-1": { rowId: "R1", kind: "epic", epic: "STARK-1", sent: freshSent() },
    "STARK-2": { rowId: "R2", kind: "task", epic: "STARK-1", sent: freshSent() },
    "STARK-3": { rowId: "R3", kind: "task", epic: "STARK-1", sent: freshSent(), ticketctl: "done" },
  };
  const order = ["STARK-1", "STARK-2", "STARK-3"];
  const view = runView("SUPERVISOR-1", { epics: ["STARK-1"], orchestrators: { "STARK-1": { state: "live" } } }, false);
  const files = { "STARK-2": { stage: "pr", pr: "https://github.com/o/r/pull/4" } };
  const changes = diffCells(order, rows, cols, view, files);
  assert.deepEqual(changes.map((c) => `${c.id} ${c.key}=${c.value}`), [
    "STARK-2 status=pr_open", "STARK-2 pr=https://github.com/o/r/pull/4",
    "STARK-3 status=done", "STARK-3 done=true",
    "STARK-1 status=in_progress", "STARK-1 notes=1 of 2 done, Orchestrator live",
  ]);
  assert.deepEqual(rows["STARK-2"]!.sent, freshSent(), "diffCells changes no record");
  for (const c of changes) rows[c.id]!.sent[c.key] = c.value;
  assert.deepEqual(diffCells(order, rows, cols, view, files), []);
});

test("chunks, resultObject and isRetryable", () => {
  assert.deepEqual(chunks([1, 2, 3, 4, 5], 2), [[1, 2], [3, 4], [5]]);
  assert.deepEqual(chunks([], 100), []);
  assert.deepEqual(resultObject({ list_id: "F1" }), { list_id: "F1" });
  assert.deepEqual(resultObject(null), {});
  assert.deepEqual(resultObject([{ list_id: "F1" }]), {});
  assert.deepEqual(resultObject("F1"), {});
  assert.equal(isRetryable("slack: ratelimited", true), true);
  assert.equal(isRetryable("HTTP 429", true), true);
  assert.equal(isRetryable("request timed out", true), false);
  assert.equal(isRetryable("request timed out", false), true);
  assert.equal(isRetryable("invalid_arguments", false), false);
});
