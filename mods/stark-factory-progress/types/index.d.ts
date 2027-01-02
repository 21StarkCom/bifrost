export type Stage = 'ticket' | 'pr' | 'review' | 'merged' | 'closed' | 'blocked'

/** The spine step a ticket's settings hold, while they hold one. */
export type Hold = 'merge' | 'release'

/** `~/.cache/stark-factory/<ticket>.json`, one per ticket. */
export type TicketFile = {
  id: string
  title: string
  stage: Stage
  pr: string | null
  updated: string
  /** The worker's worktree, from the spine's command; absent in a v1 file. */
  worktree?: string | null
  /** The step its settings hold; absent or null when none does. */
  hold?: Hold | null
  /**
   * `"deferred"` on a `merged` file: the PR merged into its Orchestrator run's branch, and the
   * ticket waits on its repo's ship. The boards read it `DONE`; absent or null on any other file.
   */
  ship?: 'deferred' | null
}

/**
 * `~/.cache/stark-factory/<ticket>.settings.json`, the ticket's settings:
 * the ticket pane writes it, and the worker reads it before its review, its
 * merge and its release. A field that is absent or of the wrong type takes
 * its default.
 */
export type TicketSettings = {
  mergeOnGreen: boolean
  reviewDepth: 'by-change' | 'deep'
  release: 'run' | 'stop'
}

/** `~/.cache/stark-factory/run-<id>.json`, one per Orchestrator run. */
export type RunFile = {
  epic: string
  session: string
  tickets: string[]
  /** The launch's `--max-workers` and Executor runtime; absent in a v1 file. */
  maxWorkers?: number
  executorAgent?: OrchestratorSettings['executorAgent']
}

/**
 * `~/.cache/stark-factory/run-<id>.settings.json`, the run's settings: the
 * pane writes it, and Orchestrator reads it before each launch and each scope change.
 * An absent field keeps the launch's value; the launch has none for
 * `decideForMe` and `followUps`, which are then true.
 */
export type OrchestratorSettings = {
  decideForMe: boolean
  maxWorkers: number
  followUps: boolean
  executorAgent: 'claude' | 'codex' | 'agy'
}

/** One minute of a heartbeat: `at` is the minute since the epoch. */
export type BeatMinute = { at: number; calls: number; fails: number }

export type WorkerApp = 'cmux' | 'podium'

/**
 * `~/.cache/stark-factory/<ticket>.beat.json`, the activity of a worker's own
 * Claude session. The mod writes it, in that session alone.
 */
export type BeatFile = {
  id: string
  session: string
  updated: string
  /** The last time a tool call started or ended. */
  lastActivity: string | null
  /** The oldest tool call still running. */
  running: { tool: string; since: string } | null
  /** Older heartbeats without an app name a cmux surface. */
  app?: WorkerApp
  /** The worker's cmux surface or Podium leaf, null when unavailable. */
  surface?: string | null
  /** Calls and failures per minute, for the last 60 minutes. */
  minutes: BeatMinute[]
  /** The outcomes of the last 10 calls that ended, oldest first: `true` failed. */
  recent: boolean[]
}

/** What git says of a worktree: commit times since its base (ms), and the diff size against it. */
export type GitSignal = { commits: number[]; added: number; removed: number }

/** The four token counts of model requests, summed. */
export type Tokens = { input: number; output: number; cacheRead: number; cacheWrite: number }

/** A tool's calls, and how many of them failed. */
export type ToolTally = { calls: number; fails: number }

/**
 * `~/.cache/stark-factory/<ticket>.stats.json` (a worker's ticket) and
 * `run-<id>.stats.json` (an Orchestrator run): what the mod counted in that tab's
 * Claude session, added to what the file held when the tab first wrote it.
 * The mod writes it, in that session alone. A field of the wrong type reads
 * as zero or absent.
 */
export type StatsFile = {
  /** The session that wrote it last. */
  session: string
  /** When the counts began. */
  since: string
  updated: string
  /** The main loop's model and effort at its last model request. */
  model: string | null
  effort: string | null
  /** Model requests, the main loop's and its subagents'. */
  requests: number
  tokens: Tokens
  /** Requests and tokens per model id, as the API reports it. */
  models: Record<string, Tokens & { requests: number }>
  /** Prompts by where they came from: the operator, another session, or neither (a notification, a schedule). */
  prompts: { operator: number; peer: number; other: number }
  /** SendMessage calls, `muxctl msg send` or `reply` runs (or `hermod`, its old name), and `valkyrie send` runs with no `--key` or `--type`. */
  sent: number
  /** `valkyrie solo-agent`, `executor` or `orchestrator` runs, bare or after `valkyrie launch`, with no `--dry-run`. */
  launches: number
  /** `code-review` runs, and `codex review` runs. */
  reviews: number
  tools: Record<string, ToolTally>
  /** A worker's last git signal for its worktree, kept after the worktree goes; null in Orchestrator's file. */
  git: { added: number; removed: number; commits: number } | null
  /** How long the session was open, in ms: the time between polls, a gap of more than 5 s counted as 5 s. */
  openMs: number
  /** How long the main loop or a subagent was inside a turn, in ms, counted the same way. */
  busyMs: number
}

/** One line of a Stats tab: its label, and its value in each column. */
export type StatRow = { label: string; values: string[] }

/** A titled group of lines on a Stats tab. */
export type StatGroup = { title: string; rows: StatRow[] }

/**
 * One session's model and effort on a Stats tab: Orchestrator's (`id` null) or a
 * ticket's. `who` names one that is neither, on the Supervisor pane: Supervisor,
 * an Orchestrator by its epic, or the workers that share a model and effort.
 */
export type StatModel = { id: string | null; words: string; who?: string }

/** What a Stats tab draws: a table (one column, or Orchestrator's and the whole run's), the top tools, the models and effort. */
export type StatsView = {
  /** The column heads; empty for one column. */
  columns: string[]
  groups: StatGroup[]
  /** The tools with the most calls, in the last column's counts. */
  tools: { name: string; calls: number; fails: number }[]
  /** Each session's main-loop model and effort. */
  sessions: StatModel[]
  /** Requests and output tokens per model, in the last column's counts. */
  models: { id: string; requests: number; output: number }[]
  /** Started tickets with no stats file: a Codex worker, or a session without the mod. */
  missing: string[]
  /** When the earliest count began, or null with no stats file. */
  since: number | null
  /** The share bars: each session's part of a count on the Orchestrator pane, each epic's on the Supervisor pane; absent on a pane that draws none. */
  shares?: StatShare[]
  /** The whole run's token counts, for the token board of the Orchestrator pane and of the Supervisor pane; absent on a pane that draws none. */
  tokens?: Tokens
}

/** One share bar of a Stats tab: a count's title, and each part, a ticket's on the Orchestrator pane and an epic's on the Supervisor pane (`id` null is Orchestrator's own, or Supervisor's). */
export type StatShare = { title: string; parts: { id: string | null; value: number }[] }

export type Tone = 'good' | 'warn' | 'bad' | 'dim'

export type Verdict = {
  word: 'done' | 'blocked' | 'held' | 'idle' | 'moving' | 'slow' | 'stalled' | 'waiting'
  text: string
  tone: Tone
  /** The time the text names, in ms: blocked since the stage changed, idle since the last call, slow or stalled since the last milestone. */
  age?: number
}

/** One piece of the stage track: done stages, the stages to come, or the current stage in its verdict's tone. */
export type Seg = { ch: string; tone: 'done' | 'todo' | Tone }

/** One 5-minute cell of a row's timeline. */
export type Cell = { ch: string; kind: 'none' | 'quiet' | 'busy' | 'fail' | 'milestone' | 'running' }

export type Row = {
  id: string
  title: string
  stage: Stage
  inStage: string
  track: Seg[]
  cells: Cell[]
  verdict: Verdict
  failed: string | null
  diff: string | null
}

export type Count = { label: string; tone: Tone }

/** What the band draws: an Orchestrator run's rows with a header and a legend, or a worker's one row. */
export type View = { heading: string | null; counts: Count[]; hasLegend: boolean; rows: Row[] }

/** The color a ticket draws in on the Orchestrator pane. */
export type BoardTone = 'done' | 'move' | 'warn' | 'idle' | 'none'

/**
 * A ticket's state on the panes: the six steps a ticket moves through (its two
 * endings: `done`, merged into its run's branch and waiting on the ship, and
 * `shipped`, its file `closed`), the
 * five a pane flags with an emoji: `blocked`, `held`, `running` (one call
 * has run 15 min with no other), `quiet` (no call for 15 min) and `slow` (no
 * stage change or commit for 45 min), and `terminated`: an open ticket whose
 * worker's session ended (its heartbeat is 3 min old or more).
 */
export type BoardState =
  | 'todo'
  | 'starting'
  | 'pr'
  | 'review'
  | 'merged'
  | 'done'
  | 'shipped'
  | 'blocked'
  | 'held'
  | 'running'
  | 'quiet'
  | 'slow'
  | 'terminated'

/** A ticket on the Orchestrator pane: the band's row read calmly, with its detail. */
export type BoardRow = {
  id: string
  /** The title without its `[tag]`, `repo: ` lead and `(slice n of m)` tail; empty when no file names one. */
  name: string
  repo: string | null
  slice: string | null
  /** The station it is at: -1 not started, 5 past the last. */
  at: number
  tone: BoardTone
  state: BoardState
  /** The words after the state: its time, and a hold's step; empty when none. */
  status: string
  /** Why it is worth a look, or null. */
  attention: string | null
  /** The lines its row shows opened. */
  detail: string[]
  /** The last hour in 12 cells of 5 minutes, as the band draws it; its row shows it opened. */
  cells: Cell[]
  /** A validated target from a heartbeat under 3 min old. */
  tab: { app: WorkerApp; surface: string } | null
  /** The last hour by the minute, for the pane's pictures; null with no heartbeat. */
  hour: RowHour | null
  /** When its worker started: its log's oldest line, else when its stats began; null with neither. */
  started: number | null
  /** When it reached an ending: when its file's `closed` stage, or its deferred `merged` one, was written; null while it is open. */
  closed: number | null
}

/**
 * A ticket's last hour by the minute, oldest first: 60 minutes of calls and
 * failures, the minutes (0 to 59) with a stage change or a commit, and the
 * minute its one running call began (0 when before the hour), or null.
 */
export type RowHour = { minutes: { calls: number; fails: number }[]; marks: number[]; runningFrom: number | null }

/**
 * One step on a Log tab: its local time, whose step it is (`Orchestrator`, a ticket's
 * name, or null in the ticket pane), the ticket's id in the Orchestrator pane (else
 * null), whether it is from Orchestrator's own run log, and its words.
 */
export type LogEntry = { at: number; clock: string; who: string | null; id: string | null; isRun: boolean; text: string }

/** The steps of one local day, newest first; `label` is null when every step shown is today's. */
export type LogDay = { label: string | null; entries: LogEntry[] }

/** What a Log tab draws: the newest steps in days, and how many older steps it leaves out. */
export type LogView = { days: LogDay[]; older: number }

/** What the Orchestrator pane draws: one run, its counts, and its settings. */
export type Board = {
  launchId: string
  epic: string
  /** The epic's title, without its `EPIC:`, `[tag]` and `repo: ` leads: the run file's, else ticketctl's; null when neither names one. */
  title: string | null
  /** When the run started: its log's oldest line, else when Orchestrator's stats began; null with neither. */
  started: number | null
  /** True when the run is this session's own: Orchestrator's tab. */
  isOwn: boolean
  repos: string[]
  rows: BoardRow[]
  /** Tickets at an ending: done (merged into the run's branch, waiting on the ship) or shipped. */
  done: number
  /** Closed tickets, as the band counts them: the shipped ones among `done`. */
  shipped: number
  /** The other tickets with a file: not done, not started and not terminated, blocked ones included. */
  inProgress: number
  notStarted: number
  /** Open tickets whose worker's session ended. */
  terminated: number
  /** The other runs with a change in the last hour. */
  others: { launchId: string; epic: string }[]
  settings: OrchestratorSettings
  /** The run's log and its tickets' logs, merged, newest first. */
  log: LogView
  /** Orchestrator's own counts and the whole run's. */
  stats: StatsView
  /** Each ticket's PR, its Actions runs and its commits, from GitHub. */
  github: GithubView
  readAt: number
}

/** What the ticket pane draws: a worker's own ticket, read as the Orchestrator pane reads it, and its settings. */
export type TicketBoard = {
  id: string
  /** The title without its `[tag]`, `repo: ` lead and `(slice n of m)` tail; '' when the file has no title. */
  name: string
  repo: string | null
  slice: string | null
  /** The epic of an Orchestrator run that lists the ticket, or null. */
  epic: string | null
  /** That epic's title, less its leads, or null while none is known. */
  epicTitle: string | null
  /** When the ticket started: its log's oldest line, else when its stats began; null with neither. */
  started: number | null
  /** The station it is at: 5 past the last. */
  at: number
  tone: BoardTone
  state: BoardState
  /** The words after the state: its time, and a hold's step; empty when none. */
  status: string
  hold: Hold | null
  /** Why it is worth a look, or null. */
  attention: string | null
  /** The tool calls, failures, diff size and commits, one line each. */
  activity: string[]
  /** The last hour in 12 cells of 5 minutes, as the Orchestrator pane's opened row draws it. */
  cells: Cell[]
  /** The last hour by the minute, for the pane's pictures; null with no heartbeat. */
  hour: RowHour | null
  /** The next spine step, or null once the ticket is closed. */
  next: string | null
  settings: TicketSettings
  /** The ticket's log, newest first. */
  log: LogView
  /** The counts of the ticket's worker session. */
  stats: StatsView
  readAt: number
}

/**
 * `~/.cache/stark-factory/supervisor-<id>.settings.json`, a Supervisor run's
 * settings: the Supervisor pane writes it. A field that is absent or of the
 * wrong type takes the run file's `settings` value, else its default.
 */
export type SupervisorSettings = {
  maxWorkers: number
  parallel: number
  followUps: boolean
  decideForMe: boolean
}

/** An epic's state on the Supervisor pane. */
export type SupervisorState = 'waiting' | 'in work' | 'blocked' | 'done'

/**
 * One ticket of an epic on the Supervisor pane's map, a stop of its epic's
 * line: closed, at one of the four steps before that, blocked, or with no
 * file yet.
 */
export type SupervisorStop = 'done' | 'merged' | 'review' | 'pr' | 'starting' | 'blocked' | 'todo'

/** One epic of a Supervisor run. */
export type SupervisorRow = {
  epic: string
  /** Its title from ticketctl, less its `EPIC:`, `[tag]` and `repo: ` leads, or null while none is known. */
  title: string | null
  state: SupervisorState
  /** Its closed tickets and all its tickets, from its Orchestrator's run file; null with no run file. */
  done: number | null
  total: number | null
  /** Its tickets whose stage is `blocked`. */
  blocked: number
  orchestratorState: 'queued' | 'live' | 'reported' | 'ended'
  /** Each of its tickets as a stop, the closed ones first, then by step, the blocked ones, and the ones with no file. */
  stops: SupervisorStop[]
  /** When its Orchestrator started: its log's oldest line, else when its stats began; null with neither, and while its Orchestrator is queued. */
  started: number | null
  /** When its last ticket closed, once it is `done`; else null. */
  ended: number | null
  /** When each of its closed tickets closed, oldest first. */
  closes: number[]
  /** When each of its blocked tickets was blocked, oldest first. */
  blocks: number[]
}

/** A blocked ticket of an epic, and what it waits on: its log's last line. */
export type SupervisorLook = { epic: string; id: string; waits: string }

/** One epic on the Supervisor pane's Mega stats tab: its Orchestrator's counts and its workers', added. */
export type EpicStats = {
  epic: string
  /** Its closed tickets and all its tickets, as its row counts them; null with no run file. */
  done: number | null
  total: number | null
  busyMs: number
  output: number
  calls: number
  added: number
  removed: number
  prs: number
  merged: number
}

/**
 * One event on the Supervisor pane's GitHub tab: a PR that opened, merged or
 * closed, a commit, or an Actions run that ended or runs now. `head` is
 * `PR #446`, a commit's short id or `ci #1280`; `tail` is a commit's headline
 * or a run's outcome and time, and empty for a PR.
 */
export type GithubEvent = {
  at: number
  /** The ticket whose PR it is. */
  id: string
  kind: 'opened' | 'merged' | 'closed' | 'commit' | 'run'
  /** A run's mark, a commit's checks' mark, or null. */
  mark: Mark | null
  head: string
  tail: string
}

/** One epic's PRs on the Supervisor pane's GitHub tab. */
export type EpicGithub = {
  epic: string
  /** Its tickets with a PR GitHub answered for, in run order. */
  ids: string[]
  /** Its tickets with a PR GitHub has not answered for yet. */
  waiting: number
  merged: number
  open: number
  draft: number
  closed: number
  added: number
  removed: number
  /** Its open and draft PRs with a failing run on the head commit. */
  failing: number
}

/** An open or draft PR with a failing run on its head commit, and those runs. */
export type FailingPr = { id: string; name: string; number: number; runs: string[] }

/** What the Supervisor pane's GitHub tab draws: the Orchestrator pane's view of all the run's tickets, and the dashboard's parts. */
export type SupervisorGithub = {
  view: GithubView
  epics: EpicGithub[]
  failing: FailingPr[]
  /** The newest events of all PRs, newest first. */
  activity: GithubEvent[]
  /** All PRs' lines added and removed, and their commits. */
  added: number
  removed: number
  commits: number
}

/** What the Supervisor pane draws. */
export type SupervisorBoard = {
  launchId: string
  /** When the run started: Supervisor's log's oldest line, else when its stats began, else its first epic's start; null with none. */
  started: number | null
  rows: SupervisorRow[]
  looks: SupervisorLook[]
  settings: SupervisorSettings
  /** Supervisor's own counts, the Orchestrators', the workers' and the whole run's. */
  stats: StatsView
  epicStats: EpicStats[]
  /** The run's tickets, each once, however many epics list it. */
  tickets: number
  github: SupervisorGithub
  /** Supervisor's own steps and each epic's Orchestrator's steps, newest first. */
  log: LogView
  /** When Supervisor deleted its run file at the end, or null while it runs: the pane then keeps this last board. */
  endedAt: number | null
  readAt: number
}

/**
 * What Supervisor's tab remembers of each epic's Orchestrator while its files exist:
 * its tickets and their titles from `run-<launch>.json`, the text of
 * `run-<launch>.stats.json`, and the newest 50 lines of
 * `run-<launch>.log.jsonl` (absent in memory a build before 0.23.0 kept). A
 * Orchestrator deletes them at its end; the board then reads these.
 */
export type SupervisorMemory = {
  launchId: string
  epics: Record<string, { tickets: string[]; titles: Record<string, string>; orchestratorStats: string | null; log?: string }>
}

/** A pane's tabs; the Orchestrator pane and the Supervisor pane have `github`. */
export type PaneTab = 'overview' | 'log' | 'stats' | 'github' | 'settings'

/**
 * Whether this session's terminal shows the panes' pictures, as the probe
 * found: `unknown` before its first answer, `shown`, `tmux` while tmux holds
 * them back (and inside tmux before the first answer), or `none` where the
 * terminal draws each picture's words.
 */
export type PictureShows = 'unknown' | 'shown' | 'tmux' | 'none'

/** A run's, a job's or a commit's mark: `✓` passed, `✕` failed, `●` running, `○` queued, `–` cancelled, skipped or neutral. */
export type Mark = '✓' | '✕' | '●' | '○' | '–'

/** One job (check run) of a workflow run: its times in ms; `ended` null while it runs. */
export type GithubJob = { name: string; mark: Mark; started: number | null; ended: number | null }

/** One GitHub Actions workflow run on a commit. */
export type GithubRun = {
  name: string
  number: number
  url: string
  mark: Mark
  started: number
  /** When it ended, or null while it runs or waits. */
  ended: number | null
  jobs: GithubJob[]
}

/** One commit of a PR, newest first; `mark` from its status rollup, null with no checks. */
export type GithubCommit = { oid: string; headline: string; at: number | null; mark: Mark | null }

/** A PR, as one `gh api graphql` answer gives it. */
export type GithubPr = {
  number: number
  title: string
  url: string
  state: 'OPEN' | 'DRAFT' | 'MERGED' | 'CLOSED'
  created: number
  merged: number | null
  closed: number | null
  additions: number
  deletions: number
  /** All its commits; `commits` holds the newest 10. */
  commitCount: number
  commits: GithubCommit[]
  /** The workflow runs on its head commit, and on its merge commit. */
  runs: GithubRun[]
  mergeRuns: GithubRun[]
}

/** What the Orchestrator pane's GitHub tab draws. */
export type GithubView = {
  /** Each ticket with a PR GitHub answered for, in run order. */
  prs: { id: string; name: string; repo: string; pr: GithubPr }[]
  /** The tickets whose file names no PR. */
  noPr: string[]
  /** The tickets with a PR GitHub has not answered for yet. */
  waiting: string[]
  counts: {
    prs: number
    merged: number
    open: number
    draft: number
    closed: number
    /** The workflow runs on the PRs' head commits that passed, failed, run now or wait to start. */
    passed: number
    failing: number
    running: number
    queued: number
  }
  /** When the oldest answer drawn came, or null with none. */
  readAt: number | null
  /** One line for each repo whose last query failed. */
  errors: string[]
}

declare module 'claude-code' {
  interface PluginState {
    'stark-factory-progress': {
      view: Shaped<View | null>
      board: Shaped<Board | null>
      tab: PaneTab
      /** The ticket whose row is open on the pane, or ''. */
      focus: string
      /** The ticket whose PR is open on the GitHub tab, or ''. */
      ghFocus: string
      /** The launch id the pane shows, or '' for this tab's own or the most active run. */
      pick: string
      /** True once this tab ran /orchestrator-board: only then does it show, with no `r` press, a run that is not its own. */
      wanted: boolean
      /** The epic of this tab's own run, once it had one, else '': Orchestrator's tab names that run's end. */
      ownEpic: string
      /** The pane's own choice: done tickets listed last. `$.store` keeps it across sessions; Orchestrator never reads it. */
      doneLast: boolean
      /** The pane's own choice: its graphs as pictures, in a terminal. `$.store` keeps it across sessions; Orchestrator never reads it. */
      pictures: boolean
      /** Whether this terminal shows the pictures, as the probe found; never stored, since a session's terminal is its own. */
      shows: PictureShows
      /** The ticket pane's model, in a worker's own tab. */
      ticket: Shaped<TicketBoard | null>
      ticketTab: PaneTab
      /** The Supervisor pane's model, in Supervisor's own tab. */
      supervisorBoard: Shaped<SupervisorBoard | null>
      supervisorTab: PaneTab
      /** The ticket whose PR is open on the Supervisor pane's GitHub tab, or ''. */
      supervisorGhFocus: string
      /** What Supervisor's tab remembers of each epic's Orchestrator, so an ended epic keeps its tickets and counts. */
      supervisorMemory: Shaped<SupervisorMemory | null>
      /** The ticket whose file this worker's tab found, once found, else '': its pane names that ticket's end. */
      ownTicket: string
      /** True once the person closed the ticket pane by hand in this session: no prompt or poll opens it again; /factory-ticket-board does. */
      ticketClosed: boolean
    }
  }
}
