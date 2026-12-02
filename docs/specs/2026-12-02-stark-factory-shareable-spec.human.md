# stark-factory, modern and shareable, in plain English

Today stark-factory is Gru with new names. The leader reads each worker's screen to see how it is doing,
and wakes every ten minutes on a timer. About a third of the skill text is plumbing: tabs, messages and
teardown, with a branch for cmux, tmux and Codex at each step. A teammate installs two plugins, stark-ops,
five tools from the tap and two Slack tokens, on macOS 27 only. And the ticket tool reads Jira only, so
your STARK work cannot move.

You chose to keep the tabs and to keep Codex. So this spec moves the plumbing out of the prose and into two
strong CLIs, each with a versioned JSON contract:

1. **`ticketctl` becomes provider-ready.** It already has a tracker-neutral core with Jira behind it. It
   gets a ClickUp adapter, picked by the ticket prefix. The skills stop talking Jira.
2. **`valkyrie` becomes the one worker host.** It launches, lists, watches, messages and stops workers, on
   cmux or tmux, for Claude or Codex. Its `watch` tells the leader in code when a worker starts, waits on
   a prompt, goes idle or exits. Later it becomes `agentctl`, in its own repo.

Around them, the factory itself:

3. **One install.** One plugin folder that pulls in its pane and the Interview mod, one options dialog,
   and one doctor that names each missing part and its fix.
4. **Its own rules.** A short charter in the plugin replaces the citations of your root rules, so a
   teammate gets the same behavior without your machine.
5. **Asks that do not stop the run.** On Claude, questions go to the Interview pane; on Codex, they stay
   `Needs you` lines. A blocked run sends one notice.
6. **Half the text.** The skills name a step and the verb that does it, and evals guard each skill.

Nine slices get there: two, in ticketctl and idun, are epics of their own. When one STARK epic and one EI epic
run to done on the factory, Gru, Minion, Agnes and Super-Gru retire. stark-ops keeps its other eight skills.

Not built yet: a background-session host, cloud workers, GitHub Issues and Linear, Windows, and shared boards.
