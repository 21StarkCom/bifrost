# Boards: a document or the code of an element as a live page

Read from [the c4-design skill](../SKILL.md#code-keys-flows-deployments-and-logos).

A **board** is a page of the floorplan studio. It shows one document of the repo, an odin playbook or a design spec,
as a flow, or the code of one C4 element ([below](#the-board-of-a-c4-element)). The operator walks it, comments on it
and changes it. A board is not the C4 model: a change of a container, a system or a relationship stays in the loop of
the skill. The designs are in design-system: `docs/specs/2026-11-22-boards-spec.md`, `docs/specs/2026-12-01-flow-review-spec.md`
for a design as a flow chart with a review, and `docs/specs/2026-12-04-board-kinds-spec.md` for the kinds of board.

## The kinds of board

The studio draws each board with a **kind**. The project config gives the kind of a document, and the board of an
element has the kind `c4-code`.

| Kind | The board of | Views | A Save writes |
| --- | --- | --- | --- |
| `playbook` | an odin playbook | Flow, Text | the playbook and its flow file |
| `spec` | a design spec | Flow, Text | the flow file |
| `c4-code` | a C4 element | Story, Map, Path, Design, Text | the Design file, from the Design view alone |

- **The default page** of a document is `/board/<path of the document>`, and of an element `/board/c4/<element id>`.
  `board_open` opens it.
- **The classic board** is the page of a document with `?board=classic` at the end of its address. Only the classic
  board has the review bar, the choice and patch cards, the bands of `flows`, the scenario bar and the pointer of
  `board_point`. Open it for those alone.

## When to open a board

Open a board when the operator wants to see, to play with or to change a playbook, a spec or the code of an element,
and when you show a design as a flow ([below](#show-a-design-as-a-flow)).

- **A document** must match a glob of `boards` of the project config, from the git top level. `boards` is a list of
  `{ "kind": "playbook", "include": ["agents/*/*.md"] }` entries: the first entry that matches a document gives its
  kind. With the form `{ "include": [...] }`, the front matter gives the kind: a playbook holds `schema: odin/…`.
  With no `boards`, the globs are `agents/*/*.md`, `playbooks/*.md` and `docs/specs/*.md`, by the front matter.
- **An element** must be in the model. Its views need its code map ([below](#the-board-of-a-c4-element)).

The board needs floorplan 0.17.0 or later: `floorplan board --help` prints the help of the verb. A spec drawn as a
flow chart needs 0.20.0, the review bar 0.21.0, and the kinds, the comments and the board of an element 0.23.0. The
Design view of an element needs the floorplan release after 0.23.0. `floorplan --version` prints the version. With an
older floorplan, install the new one by item 2 of the skill's "Before you start".

## The two files

- **The document holds its words.** odin runs the playbook file, and a person reads the spec file.
- **The flow file holds the flows that the words do not fix.** It is `<name>.flow.json` next to the document:
  `a11y-audit.flow.json` beside `a11y-audit.md`. Git holds both.
- **A playbook fixes its process in its text:** the front matter, the numbered steps, the rules and each `{% if %}`
  branch. The board reads them. Its flow file only refines nodes of that text, and has no `flows`: a second copy
  of the wiring would drift.
- **A spec is prose.** You write its flow in its flow file: one flow chart in `flow`
  ([below](#show-a-design-as-a-flow)). The default board draws `flow` alone. The classic board also draws small flows
  in `flows`, one band each ([below](#write-a-flow-file-of-bands)), and with both keys it draws `flow` and warns.
- **A playbook needs no flow file.** With none, its board draws the flow of its text alone. A spec with no `flow`
  shows an empty Flow view that asks Claude to draw the flow, and its words in the Text view.

## The tools

Pass the absolute project folder as `dir`, as for each `floorplan` MCP tool: the folder of `floorplan.config.json`,
such as `<repo>/docs/architecture`. A repo with no project refuses: run `floorplan init` there first.

- **`doc`** is the path of the document from the git top level, with `/` between its parts and no `..`:
  `agents/a11y/a11y-audit.md`. Each tool refuses a doc outside the git top level, and a doc that no glob matches.
- **`element`** is the id of a C4 element of the model, such as `odin.odinctl`. Each tool refuses an element that the
  model does not have. Give `doc` or `element`, not both.

| Step | MCP tool | CLI |
| --- | --- | --- |
| Open the board | `board_open` {dir, doc or element, port?} | `floorplan board <file> [--dir <dir>] [--port <port>] [--no-open]`, or `floorplan board --element <id> [...]` |
| Read the board | `board_read` {dir, doc or element} | none |
| Point at a node (classic board) | `board_point` {dir, doc, node or quote, say?, inputs?} | none |
| Comment, ask or offer a patch | `thread_post` {dir, doc or element, node or spot, view?, fx?, fy?, quote?, title, text, choices or patch} | none |
| End the studio | `studio_stop` {pid} | `kill <pid>` |

## Open a board

1. Run `board_open` with `dir`, and `doc` or `element`. It starts the studio on the default page of the board, and
   answers `{url, pid, dir, kind}` when the page is ready: `kind` is `playbook`, `spec` or `c4-code`. Keep the `pid`.
2. It opens no window. Send the operator the `url`, or open the `url` as it is in Huginn (`open` with `new:true`).
3. Start the studio from this session, so that it sends the save message and the thread lines here. The CLI
   `floorplan board` does not return: run it in the background, and read its `url` and `pid` lines.
4. The studio runs until `studio_stop` with the `pid`, or until the MCP server exits.

## Show a design as a flow

A spec whose flow file holds `flow` draws as one flow chart. Show a design to the operator on it, walk its cases,
and ask the questions of a review there ([threads.md](threads.md#run-a-review)).

1. **Have a spec.** The design is a spec, `docs/specs/<name>.md`. With no spec, write a short one first: a `#`
   title and one line for the goal.
2. **Write `docs/specs/<name>.flow.json`** beside it with your file tools: `"schema": "flow/3"`, the top `lanes`,
   and the key `flow` with `nodes`, `lines` and `scenarios`, in [the form below](#the-form-of-flow).
3. **Run `board_read`** with `dir` and `doc`. Fix the flow file, and run it again, until `problems` holds no
   problem of the flow file ([below](#the-problems-of-flow)). `graph` lists each node of the chart with its `id`,
   `kind`, `title`, `lane`, `out` (its ways out) and `threadNodes`.
4. **Run `board_open`** with `dir` and `doc`, by [Open a board](#open-a-board). The chart opens in the view
   **Flow**, with one column for each lane. The tab **Scenarios** of the left panel lists the scenarios.
5. **Give the operator the `url`**, and ask your questions by [threads.md](threads.md#run-a-review).

### The page

Each control below has its name for a Huginn locator. The default page:

- **The views:** the tabs **Flow** and **Text**; on the board of an element, **Story**, **Map**, **Path**, **Design**
  and **Text**. The button **Fit the board** (key F) fits the view.
- **The walk:** the button **Walk the flow**, or **Walk: <scenario>**. Its dock holds **Go to the step before**,
  **Go to the next step** and **End the walk**. To walk a scenario, select the Start shape, and press
  **Walk “<scenario>”** in its inspector.
- **The left panel:** the search box **Find on the board**, and the tabs **Outline**, **Scenarios** (a spec),
  **Checks** (an element) and **Comments**.
- **The comments:** the button **Comment** (key C), then a click on a shape or on the canvas, opens a comment. The
  radios **Pins**, **Stickies** and **Hide** show the open comments.
- **The edits:** the toolbar at the left holds the shapes of the kind, such as **Add a step**. After an edit, the
  top bar counts the unsaved changes and shows **Save**.
- **The theme:** the board page has no control for it. The button **Toggle color scheme** at the top right of the
  studio's home page (the `url` with the path `/`) changes it, and the board takes it at its next load.
- **The grants:** a walk of the page also needs the Huginn grants `set-value`, `read` and `find`, beside those of
  [huginn-annotate.md](huginn-annotate.md).

The classic board (`?board=classic`):

- **The views:** the radios **Down**, **Across** and **Tree**, and the button **Fit the flow in the view**.
- **The scenarios:** the select **Pick a scenario**, a native select: set it with Huginn `set-value`, not `click`.
  Then the buttons **Play the flow**, **Step forward**, **Step back** and **Stop the walk**.
- **The review:** the button **Show Discussion** opens the panel. The panel is in the frame
  `__floorplan_panel/panel.html`, so a locator there needs `frame`. Its review bar holds **Back**, **Skip** and
  **Send to Claude**.

### The form of `flow`

```json
{
  "schema": "flow/3",
  "lanes": [{ "id": "code", "title": "Planner (code)", "hint": "In the pod" },
            { "id": "model", "title": "Models", "hint": "Haiku to match" }],
  "flow": {
    "nodes": [
      { "id": "start", "kind": "start", "lane": "code", "chips": ["question"] },
      { "id": "match", "kind": "tool", "lane": "model", "sub": "about 1 to 2 s", "tool": "match_recipe" },
      { "id": "found", "kind": "if", "lane": "code", "title": "A recipe fits?", "quotes": ["When a recipe fits"],
        "exits": [{ "id": "yes", "text": "recipe found" }, { "id": "no", "text": "no recipe", "tone": "warn" }] },
      { "id": "answer", "kind": "answer", "lane": "code", "text": "Text and blocks, with the meanings it used." },
      { "id": "loop", "kind": "stop", "lane": "model", "title": "Tool loop of today" }
    ],
    "lines": [{ "from": "start", "to": "match" }, { "from": "match", "to": "found" },
              { "from": "found", "exit": "yes", "to": "answer" }, { "from": "found", "exit": "no", "to": "loop" }],
    "scenarios": [{ "id": "known", "name": "A known question", "text": "question = AI cost of a team",
                    "picks": { "found": "yes" }, "expect": { "end": "answer", "avoids": ["loop"] } }]
  }
}
```

| Key | Form |
| --- | --- |
| `schema` | `"flow/3"`. The board also reads `flow/1` and `flow/2`, but a key of `flow/3` in them is a fault. |
| `lanes` | `[{ id, title, hint }]`, each key required. The chart and the bands of `flows` share the list. |
| `flow.nodes` | `[{ id, kind, title?, quotes?, exits?, when?, limit?, tool?, lane?, sub?, chips?, text? }]` |
| `flow.lines` | `[{ from, to, exit?, back?, text? }]`. `exit` is the way out of a junction that the line leaves. `back: true` marks a way back to an earlier node, out of an Again. `text` is the words on a line with no `exit`, 60 characters at most: a way out shows the `text` of its exit. |
| `flow.scenarios` | `[{ id, name, text?, picks?, expect }]`: named test cases. |
| `layout` | `{ "<view id>": { "<node id>": [x, y] } }`: the place of each shape that a person moved, by view. The board writes it: leave it as it is. |

A node:

- **`kind`** is one of `start`, `answer`, `stop`, `step`, `tool`, `rules`, `if`, `switch`, `again`, `each`,
  `join`, `send` and `wait`. `id` is new in the flow. A comment on the default board takes it as `node`, and a
  thread of the classic board takes the first of its `threadNodes` ([threads.md](threads.md#ask-in-a-thread) item 1).
- **`quotes`** binds the node to lines of the spec, each [a quote](#the-form) of its text. The node shows those
  lines.
- **`text`** is the words of the node when no quote binds: plain text, 600 characters at most. When its quotes
  bind too, the spec's text wins, and `board_read` reports it.
- **`title`** is the words on the card. With none, the card takes the title of its first quote, or the name of
  its kind.
- **`lane`** names an entry of the top `lanes`. The Flow view draws one column for each lane, with its title and its
  hint, and puts the card in the column of its lane.
- **`sub`** is the second line of the card, 60 characters at most. **`chips`** are short code words on the card:
  the params of a Start, the keys of an Answer.
- **`exits`** are the ways out of an `if` or a `switch`, in order: `{ id, text?, tone? }`, with `tone` `warn` or
  `bad`. An If with no `exits` has `no` and `yes`. Give each way out one line, with its `exit`.
- **`when`** is the rule of an If in words: a spec shows it and does not test it. **`limit`** is the limit of an
  Again or a Wait in words (`1 time`, `24 hours`). **`tool`** is the tool of a Tool step.

A scenario:

- **`picks`** maps the id of a junction to the id of one of its ways out. A junction that no pick names takes its
  first way out.
- **`expect`** holds `end`, the id of an Answer or a Stop, and can hold `passes` and `avoids`, lists of node ids.
  The walk takes no way back. At its end the walk dock says "As expected", or "Not as expected" and the first part of
  `expect` that failed. A scenario that does not hold is also a warning of the board.
- **`text`** is one line: the facts of the case.

### The problems of `flow`

`board_read` lists these problems of `flow`. Fix each one:

- **A fault of the file**, by [the list below](#the-problems-of-a-flow-file). The board then shows the text alone.
- **A stale quote:** no line of the spec holds the quote. Copy the words of the line again.
- **An unknown lane:** a `lane` that the top `lanes` does not hold.
- **A bad pick:** a pick names no junction, or no way out of it.
- **A bad `expect`:** a node that the flow does not hold, or an `end` that is not an Answer or a Stop.
- **Two texts:** a node with `text` whose quotes bind too.

## Write a flow file of bands

`flows` draws a spec as bands: small flows, one band each, on the classic board alone. The default board draws no
`flows`: write `flow` to show a design there. The top `lanes` and `nodes` of this form refine the nodes of the text,
in a playbook or in a spec.

1. Run `board_read` with `dir` and `doc`. It answers `{dir, doc, kind, flowFile, nodes, graph, problems, inputs}`:
   `kind` (`playbook` or `spec`), each node with its `id`, `kind`, `title` and `lines`, and each input of the
   scenario with its `id`, `label`, `type`, `options` and start `value`.
2. Read the document. Find each process that the operator wants to see, and each place where it goes two ways.
3. Write `<name>.flow.json` next to the document with your own file tools, in the form below.
4. Run `board_read` again. Fix the flow file, and run it again, until `problems` holds no problem of the flow file
   ([below](#the-problems-of-a-flow-file)).
5. Check that `nodes` holds each node of your flows, as `f:<flow id>:<node id>`. `board_point` and `thread_post`
   take that id. `board_read` lists a `start` or an `end` with the kind `step`, and a node with no quote with
   `lines: null`.

### The form

The form is `flow/1` of `@21starkcom/board/core`. The reader refuses each key that the form does not name.

```json
{
  "schema": "flow/1",
  "lanes": [{ "id": "person", "title": "Person", "hint": "checks each finding" }],
  "nodes": [{ "quote": "7. Show the findings to the person", "lane": "person", "title": "Show the findings" }],
  "flows": [
    {
      "id": "code",
      "title": "A code run",
      "lanes": [{ "id": "cli", "title": "The CLI" }],
      "inputs": [{ "id": "resolves", "label": "Each selector resolves to a model", "type": "boolean", "value": true }],
      "nodes": [
        { "id": "start", "kind": "start", "lane": "cli", "title": "Start a run", "quote": "<words of one line>" },
        { "id": "check", "kind": "rule", "lane": "cli", "title": "Each selector resolves?", "when": "resolves", "quote": "<words of one line>" },
        { "id": "run", "kind": "step", "lane": "cli", "title": "Run the agents", "quote": "<words of one line>" },
        { "id": "stop", "kind": "end", "lane": "cli", "title": "Stop with exit 2", "quote": "<words of one line>" }
      ],
      "edges": [
        { "from": "start", "to": "check" },
        { "from": "check", "to": "run", "on": "yes" },
        { "from": "check", "to": "stop", "on": "no", "label": "a selector has no model" }
      ]
    }
  ]
}
```

| Key | Form |
| --- | --- |
| `schema` | `"flow/1"`. A file that holds `flow` is `flow/3` ([above](#the-form-of-flow)). |
| `lanes` | Optional: `[{ id, title, hint }]`, each key required. A lane of the board, such as the person. |
| `nodes` | Optional: `[{ quote, lane?, title?, when?, then?, exit? }]`. One entry refines one node of the text. |
| `flows` | Optional: `[{ id, title, hint?, lanes, inputs?, nodes, edges }]`. One flow is one band of the board. |
| a flow's `lanes` | `[{ id, title, hint? }]`. |
| a flow's `inputs` | `[{ id, label, hint?, type, options?, value }]`. `type` is `boolean` or `select`. `options` is a list of strings, the values of a select. `value` is the start value: for a select, one of `options`. |
| a flow's `nodes` | `[{ id, kind, lane, title, text?, when?, pass?, quote? }]`. `kind` is `start`, `step`, `rule` or `end`. |
| a flow's `edges` | `[{ from, to, label?, on? }]`. `on` is `yes` or `no`: the answer of the rule that takes this way. |

- **A quote** is an exact piece of the text of the document, its Markdown marks (`` ` ``, `**`) and its list number
  included. A part of one line is enough. The board binds it to the first part of the text that holds it: a heading,
  a list item, a paragraph, a table or a code block. The node takes the lines of that whole part, so a quote of one
  table row binds the whole table. Copy words that no earlier part of the text holds.
- **An entry of `nodes`** binds by its `quote`. `lane` moves the node to a lane of the top `lanes`: the board ignores
  a lane id that is not there, and reports no problem. On a rule, `when` and `then` are its IF and THEN in short
  words, and `exit` is where a matching item goes, such as `output.dropped`.
- **A node of a flow** has a `quote` of the line that it comes from: with no quote, it binds to no line. `lane` names
  a lane of its flow. `text` is one or two sentences under the title.
- **A rule** has two edges out: one with `on: "yes"` and one with `on: "no"`. Its `when` is a condition over the
  ids of the inputs of its flow: names, `true`, `false`, quoted strings, numbers, `==`, `!=`, `not`, `and`, `or`
  and brackets, such as `kind == "feature" or spans`. `pass` (`yes` or `no`, default `no`) is the way out that the
  flow takes when the operator removes the rule.
- **The board checks no `when`.** A name that no input has reads as false, with no problem: copy the ids of the
  inputs.
- **An id** of a flow, a lane or a node is new in its list. The id of a flow has no `:`. The id of an input is new in
  the whole file: the board shows the inputs of all flows in one scenario, with one value for each id.
- **The top `lanes` and `nodes`** refine the nodes of the text, in a playbook or in a spec. **A playbook's flow file**
  has no `flows`.

### The problems of a flow file

`board_read` lists four problems of a flow file, and one fault that stops the reader. The message of each one names
the flow file, or asks Claude to add the missing way of a rule. Fix each one:

- **A fault of the file:** not JSON, a `schema` other than `flow/1`, `flow/2` and `flow/3`, a key of `flow/3` in an
  older schema, a key of the wrong type, or a key that the form does not name. The board then shows the text alone.
- **A stale quote:** no node of the text holds the quote. Copy the words of the line again.
- **An unknown lane:** a node of a flow names a lane that its flow does not have.
- **A rule with one way out:** the rule has fewer than two edges out.
- **A line to no node:** an edge names a node that its flow does not have.

Each other problem is of the words of the document, such as a spec of more than 300 lines, a long sentence or a
param that is not declared. It is not a fault of the flow file. Leave the document as it is, and report the problem
to the operator.

## The board of a C4 element

The board of an element shows the code of one C4 element of the model, at `/board/c4/<element id>`. Story, Map and
Path are read-only: the top bar says "C4 code · from the code". A person edits the Design view alone. The contract of
its files is `docs/code-map.md` of floorplan.

1. **Make the code map.** Run `floorplan scan --code <element>`, by [code-keys.md](code-keys.md#map-the-code-of-an-element).
   With no map, each view says how to make one, with the button **Copy the scan command**.
2. **Have a story, when the operator wants one.** The odin playbook `code-story` reads the map and writes
   `model/scan/code/<element>.story.json` (`story/1`). With none, the Story view asks Claude to tell the story.
3. **Draw the design, when the operator wants one.** Write the Design file `<element>.flow.json` in the project
   folder, such as `docs/architecture/odin.odinctl.flow.json`, in [the form of `flow`](#the-form-of-flow). Each shape
   names its functions in `quotes`: an id of the code map (`<module>#<name>`), or a name that one function has. A
   file with `<element>.md` beside it is the flow of that document: the board shows no design for it.
4. **Run `board_read`** with `dir` and `element`. Fix the design until `design.check.unknown` is empty.
5. **Run `board_open`** with `dir` and `element`, by [Open a board](#open-a-board), and give the operator the `url`.

The views:

- **Story**, the first view: one section for each chapter, and one shape for each step. **Open … on the map** opens a
  function of a step on the Map. **Show the code path** opens the Path of a chapter.
- **Map:** one box for each module, in layers by the imports. A module opens as a list of its functions.
- **Path:** the calls from one entry function, one lane for each module, 4 calls deep at the start, from 1 to 8.
  **Trace a request from here** makes a function the entry.
- **Design:** the Design file, drawn and edited as the flow of a spec. With no file, it asks Claude to draw the
  design, and offers **Draw it yourself**.

`board_read` with `element` answers `{dir, element, kind, page, codeMap, counts, views, modules, story, design, checks,
problems}`:

- **`views`:** each view with its `id` (`story`, `map`, `path` or `design`), `label`, `nodes` (the count of its
  shapes) and `empty` (the words of an empty view).
- **`modules`:** each module with its `node`, `m:<path>`. The node of a function is its id in the code map.
- **`design`:** `{ file, shapes, lines, check }`, each shape with its `node`, its `kind`, its `title` and its
  `functions`. A line between two shapes stands for a call. A shape with no function, such as a decision, passes a
  line on.
- **`design.check`:** `missing` lists each call of the code between two shapes that no line draws, `extra` each line
  that no call makes, and `unknown` each quote that names no one function.
- **`checks`** are the rows of the Checks tab. **`problems`** are its warnings, such as an unknown name, an old story,
  a call that the design does not draw, an import cycle and an old code map.

A comment on the board of an element takes `element`, `view` and `node` or `spot`
([threads.md](threads.md#ask-in-a-thread)). "Ask Claude" on a shape opens a thread on the element and the shape,
and its lines arrive here as thread lines.

## Offer a change of the words

Change the flow file with your file tools. Offer a change of the words of the document as a **patch** in a thread
on its node, so that the operator decides on the board. The patch card shows on the classic board alone: give the
operator the `url` with `?board=classic`.

1. Run `thread_post` with `dir`, `doc`, `node` (an id of `nodes` that `board_read` lists), `title`, `text` and
   `patch`, with no `view`. With no `quote`, the thread takes the words of the first line of the node. To offer one
   more patch in the same thread, run `thread_post` with `thread`, `text` and `patch`.
2. `patch` is `{ id, title, edits: [{ find, replace }] }`, in the form of your Edit call:
   - `id` is new in the thread, and `title` has 1 to 120 characters.
   - Each `find` is in the document exactly one time, with 1 to 2000 characters. Each `replace` has 0 to 4000.
   - A patch has 1 to 20 edits. Each one reads against the document as it is, and no two finds overlap.
3. The classic board shows the patch as a card with Accept and Discard. Accept applies the patch to the working text
   of the board and writes the verdict line in the thread. The file changes only when the operator saves the board.
4. The studio then sends a line to this session, by [threads.md](threads.md#ask-in-a-thread) item 5.

## Point at a node

Only the classic board draws a pointer: the default page of a document does not. Run `board_point` with `dir`,
`doc` and one of these, not both:

- `node`: an id of `nodes` that `board_read` lists, not an id of `graph`;
- `quote`: the words of one line of the document.

Add `say`, plain text of at most 2000 characters, and `inputs`, the values of inputs of the scenario by their ids,
each of the type that `board_read` lists, such as `{"unattended": true}`. It writes one pointer file in the temp
folder of the OS and answers `{kind, file, pointer}`. A new call replaces the pointer of the document.

An open classic board draws the pointer beside the node at once, with `say` as its words. The page moves to the node
and takes `inputs` as the scenario only when the operator turned **Follow Claude** on. Point to show a case as a
person at a white board does: the rule, with the inputs that make it answer `no`.

## The message of a save

The page applies no edit to a file until the operator presses Save. Then the studio sends one message to this
session:

```text
floorplan studio: the board of agents/a11y/a11y-audit.md was saved (repo /Users/…/odin).
Files written: /Users/…/odin/agents/a11y/a11y-audit.md.
Edits: document: <the label of an edit>; flow file: <the label of an edit>.
Next: read the change with git diff, run the tests of the repo, and open a PR with the change.
```

The default board names no edit: its line reads `Edits: the board named none.`

- **A playbook:** read the change with `git diff`, run the tests of the repo, and open a PR by the repo's rules.
- **A flow of a spec:** the flow file changed. Offer the matching change of the words of the spec as a patch
  ([above](#offer-a-change-of-the-words)). The Save after its Accept sends one more message. When the words changed
  too, read `git diff` and open a PR.
- **The words of a spec alone:** read `git diff`, and open a PR.
- **No change:** the last line says that the files of the board equal git HEAD. Ship nothing.

A Save of the Design view of an element sends:

```text
floorplan studio: the Design view of the board of odin.odinctl was saved.
File written: <the path of the Design file>.
Next: read the change with git diff. The board checks each line of the design against the calls of the code: the floorplan MCP tool board_read with element "odin.odinctl" lists the checks.
```

Read `git diff`, run `board_read` with `element` for the checks, and open a PR.

## Nothing opens by itself

The page opens no panel and no window for news from a session. A file change redraws the board, a comment shows as a
pin or a sticky, and a pointer shows on the classic board alone. So write each question in a thread on
its node, with `thread_post`, and tell the operator in this session which threads you opened. A pointer's `say` is
no question: the operator may not see it.
