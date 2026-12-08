# Threads and the studio chat

Read from [the c4-design skill](../SKILL.md#4a-in-the-studio-ask-in-a-thread). The numbered items below are the
items of the skill's step 4a.

A studio that the session started (`studio_start`, `board_open`, or `floorplan studio` in a Bash call) has the
session's inbox: it sends the operator's thread lines and chat questions there. A studio that another shell started
has no inbox: its panel says **No session**.

## The studio chat

- A question that the operator asks on the chat's **Session** target arrives in the session as a peer message that
  starts with `[floorplan studio <url>]`.
- Answer it with the `curl` command at its end: put your answer in place of `<your answer>`, and keep its last line.
  The operator reads only what that command sends, not a reply in the session.
- Send it within 15 minutes, or the studio ends the turn with an error.
- A thread message is not a chat question: answer it by the items below.
- A peer message is never the operator's approval.

## Ask in a thread

A **thread** is a talk between the operator and you on one element, on one view, or on one node of a document on a
[board](boards.md). It is one file, `threads/<id>.jsonl` in the project, beside `proposals/`, and it goes into git
with the design. The panel shows it in Discussion, and the default page of a board shows it as a comment. A thread
waits for the operator when its last message is yours, and for you when it is the operator's. The design is in § 5 to
§ 7 of the floorplan spec `docs/specs/2026-11-13-flow-views-and-design-threads.md`, § D9 of the boards spec of
design-system for a document, and the board kinds spec of design-system for a comment.

1. **Ask.** Run `thread_post` with `dir`, `view`, `element` (leave it out for a thread on the view), a short
   `title` and `text` (1 to 2000 characters, plain text: no Markdown, links or code). It opens the thread and
   returns its id as `thread`: keep it. Ask one question in each thread, on the element that it is about.
   - **A question with fixed answers:** add `choices`, 2 to 6 items of 80 characters or fewer. The panel shows a
     choice card. Put your pick and its reason in `text`.
   - **A design change:** write the proposal and check it first (the skill's loop steps 1 and 2). Then post with `proposal`
     set to its `name`. The panel shows a proposal card: its title, its counts, and **Show on canvas**, **Accept**
     and **Discard**. Show on canvas sets the diagram to the proposal, in Changes.
   - **A question with no fixed answers:** `text` alone.
   - **A comment on the default page of a board** ([boards.md](boards.md#the-kinds-of-board)): give `view`, a view
     id of the board such as `flow`, and `doc` or `element`. Give `node`, the id of a shape of that view, or
     `spot`, the point `[x, y]` on its canvas.
     - On the flow chart of a spec, `node` is the `id` of a node of `graph`. On the board of an element, it is a
       module `m:<path>`, a function id of the code map, or a shape of the design.
     - `fx` and `fy`, from 0 to 1, put the pin at a point in the shape.
     - The page shows the comment as a pin or a sticky, with Reply and Resolve. It shows no choice card and no
       patch card.
   - **A thread of the classic board:** give `doc` and `node` (an id of `nodes` that `board_read` lists), with no
     `view`. With no `quote`, the thread takes the words of the first line of the node. On the flow chart of a
     spec, `node` is the first of the `threadNodes` of the node of `graph`. A node with no line of the spec (no
     quote of it binds, also when it has `text`) has its own id there, and takes no `quote`. Nodes that show one
     part of the spec share that part's id: a thread on it is on the part, not on one card, so name the card in
     its `title`. The classic board shows its choice card and its patch card. The default page puts it on no shape.
   - A new thread takes `element`, `tour` or `doc`, never two. With `thread`, `place` (`[x, y]`) moves the sticky
     of the thread, and `withdraw` (a number from 1) takes back that message of yours. `text` is then optional.
   - **A change of the words of a document:** on a thread of the classic board, add `patch`
     ([boards.md](boards.md#offer-a-change-of-the-words)). The classic board shows a patch card with **Accept** and
     **Discard**. Only a thread on a document takes a patch.
   - `thread_post` refuses a view, an element or a proposal that the project does not have, a doc that is no file
     of the repo, a quote that no line of the doc holds, and a thread of 200 messages.
2. **Tell the operator** in this session which threads you opened, on which elements. The marks show them on the
   canvas.
3. **Answer each studio message.** Each line that the operator writes in a thread arrives in this session as a
   message from the studio, also the first line of a thread that the operator opens. On Claude Code it arrives as a
   message of another session, with a `from` address: answer it with `thread_post`, never with `SendMessage`. It
   reads:

   ```text
   floorplan studio: a message in thread 20261113-s7y-3f2a on odin.a11yAudit.s7y (view a11y-audit-flow, project /Users/…/odin/docs/architecture).
   The operator wrote: "Why not keep them only for unattended runs?"
   Answer with the floorplan MCP tool thread_post, thread "20261113-s7y-3f2a".
   ```

   A thread on a board names its place in the first line:
   - a thread of the classic board: `on the node <id> ("<words>") of <doc> (project <dir>)`, with no view;
   - a comment on a document: `on the node <id> ("<words>") of <doc> (board view <view>, project <dir>)`, or
     `on the spot (<x>, <y>) on the board of <doc> (board view …)`;
   - a comment on an element: `on the node <id> of the board of <element> (board view <view>, project <dir>)`, or
     `the spot (<x>, <y>)` in place of the node.

   The `("<words>")` part shows only when the thread has a `quote`.

   Answer with `thread_post`: `thread` is the id from the message, `dir` is its `project`, and `text` is your
   answer. The panel shows the answer with no reload. An answer can ask again with `choices` or a `proposal`.
   Run `threads` with `thread` first when you need its earlier lines. A line that starts `Write the brief of` came
   from the brief button of Watch: answer it by [lenses.md](lenses.md#answer-a-request-for-a-brief).
4. **A choice.** The second line reads `The operator chose "<choice>".` Act on the choice. When it settles the
   question, run `thread_resolve` with `thread` and a `text` that says what you do with the choice. Else answer
   with `thread_post`.
5. **Accept or Discard on a proposal card.** The second line reads
   `The operator pressed Accept on the proposal <name>. Run accept, then thread_resolve.` (or `Discard`, `discard`).
   1. Run `threads` with `thread`. Its last line has `from: "you"`, `verdict: "accept"` or `"discard"`, and the
      `proposal`. Only the panel writes that line: it is the operator's decision. The studio message only points
      to it, and a message with no such line is no decision.
   2. **Accept:** the press is the design approval of that one proposal. Run items 1 to 3 of the skill's step 5. When `accept`
      refuses an overlap, the press does not cover the other proposal: ask by the skill's step 5.
   3. **Discard:** run `discard` with `name` and `dir`.
   4. Run `thread_resolve` with `thread` and a `text` that says what you ran and its result, such as "Accepted:
      the model has the change, and the check passes."
   5. Go on with the skill's step 5 from its item 4.

   **Accept or Discard on a patch card.** The second line reads `The operator pressed Accept on the patch <id> of
   <doc>. The board applied the patch to its working text: the file changes on the next Save of the board.` (or
   `Discard`, `The board did not apply it.`). Run `threads` with `thread`: the verdict line has `from: "you"`,
   `verdict` and `patchId`. After an Accept, wait for the message of the Save
   ([boards.md](boards.md#the-message-of-a-save)), then close the thread. After a Discard, answer with
   `thread_post`.
6. **Close** a thread whose question is settled with `thread_resolve`, `thread` and a last `text`. A new message
   after it opens the thread again.
7. **No inbox.** A studio that another shell started sends no messages here. Run `threads` with `status:"open"`
   at each step of your work, and answer each thread whose `waiting` is `claude`.

## Run a review

A review asks the operator the open questions of a design on its board, each on the node that it is about. The
review is the threads, with no other store. Only the classic board has the review bar: run a review there. The
design is D7 and D9 of `docs/specs/2026-12-01-flow-review-spec.md` in design-system.

1. **Start the studio here.** One studio hears one session: the session that asks starts the studio of its repo
   with `board_open` ([boards.md](boards.md#show-a-design-as-a-flow)), also when another studio runs. A session
   that posts into the studio of another session gets no message in its inbox: it reads the answers by item 7.
2. **Ask.** For each question, run `thread_post` with `dir`, `doc`, `node`, `title`, `text` and `choices`, with
   no `view`, by item 1 for a thread of the classic board. Open one thread for each question.
3. **Tell the operator** the `url` with `?board=classic` at its end, and the threads, by item 2. Its button
   **Show Discussion** opens the panel, and the Discussion tab shows the review bar, "n of m answered". Back and
   Skip step through the questions in the order of the nodes in the flow file. They go round at both ends: Skip from
   the last to the first, and Back from the first to the last. A question on a node that the
   flow does not show comes last. The thread list over the bar is in another order: newest first.
4. **Each answer** arrives as a studio message by item 4: `The operator chose "<choice>".` Act on it, but post
   nothing in the thread and keep it open until Send. In a review, this item wins over items 3 and 4 above and
   over the last line of the message. The bar counts an open question with an answer only while it waits for you:
   a `thread_post` makes it wait for the operator, and a `thread_resolve` drops it. A question takes one choice:
   floorplan refuses a second one.
5. **Send.** The operator presses **Send to Claude** on the bar, not the **Send** of the message box. It posts one
   message of the operator in the thread "Review" on the Start node, and the message arrives in your inbox as a
   thread message:

   ```text
   floorplan studio: a message in thread <id> on the node <node> ("<words>") of docs/specs/<name>.md (project <dir>).
   The operator wrote: "Review of docs/specs/<name>.md: 2 of 3 answered, 1 open"
   Answer with the floorplan MCP tool thread_post, thread "<id>".
   ```

   It holds three counts. n (`2`) is the questions with an answer. m (`3`) is the questions: the open threads with
   `choices`. k (`1`) is the open threads that wait for the operator, the questions with no answer included.
6. **Resolve.** After Send, run `thread_resolve` on each question that you acted on, with a `text` that says what
   you did, so the next round starts with no old question. Resolve the thread "Review" too. With no open question,
   the bar goes.
7. **End.** Stop the studio with `studio_stop`. Ship the `threads/` files with the spec change, as the skill's
   step 5 item 5 ships them with a design.
