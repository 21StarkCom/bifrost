import type { EpicStats, GitSignal, StatGroup, StatModel, StatShare, StatsFile, StatsView, Tokens, ToolTally } from '../types'
import { dur, parse as parseAs } from './view'

const parse = (text: string | undefined) => parseAs<Record<string, unknown>>(text)

// What a Stats tab counts and draws, from the contract's stats files
// (../README.md). The counts are kept in memory in each session that has the
// mod, from its model requests, prompts and tool calls; a worker's tab and
// Orchestrator's tab write them to a file, which a pane reads. Pure: register.tsx
// hooks the events and reads the disk. Counts only, never a forecast.

/** A worker's stats file. */
export const statsName = (id: string) => `${id}.stats.json`
/** An Orchestrator run's stats file. */
export const runStatsName = (launchId: string) => `run-${launchId}.stats.json`
/** A Supervisor run's stats file. */
export const supervisorStatsName = (launchId: string) => `supervisor-${launchId}.stats.json`

/** A session's counts, in memory: the file's fields less who wrote it and when. */
export type Stats = Omit<StatsFile, 'session' | 'since' | 'updated'> & { since: number | null }

const zero = (): Tokens => ({ input: 0, output: 0, cacheRead: 0, cacheWrite: 0 })

export function newStats(): Stats {
  return {
    since: null,
    model: null,
    effort: null,
    requests: 0,
    tokens: zero(),
    models: {},
    prompts: { operator: 0, peer: 0, other: 0 },
    sent: 0,
    launches: 0,
    reviews: 0,
    tools: {},
    git: null,
    openMs: 0,
    busyMs: 0,
  }
}

/** The most one poll adds to a session's time: a longer gap is a sleep of the computer, not time open. */
export const TIME_GAP_MS = 5000

/**
 * The time since the last poll: it counts as open, and as busy while the main
 * loop or a subagent is in a turn. A gap over TIME_GAP_MS counts as TIME_GAP_MS. The
 * counts begin at the first poll, so a file that time alone writes keeps its
 * `since`. True when a shown minute changed, so the file is worth writing.
 */
export function addTime(s: Stats, gap: number, isBusy: boolean, now: number): boolean {
  begin(s, now)
  const ms = Math.min(Math.max(gap, 0), TIME_GAP_MS)
  const before = [Math.floor(s.openMs / 60_000), Math.floor(s.busyMs / 60_000)]
  s.openMs += ms
  if (isBusy) s.busyMs += ms

  return Math.floor(s.openMs / 60_000) !== before[0] || Math.floor(s.busyMs / 60_000) !== before[1]
}

/** The API's four counts, as a model request's usage carries them. */
export type Usage = {
  input_tokens: number
  output_tokens: number
  cache_read_input_tokens: number
  cache_creation_input_tokens: number
  model: string
}

const addTokens = (to: Tokens, u: Usage) => {
  to.input += u.input_tokens
  to.output += u.output_tokens
  to.cacheRead += u.cache_read_input_tokens
  to.cacheWrite += u.cache_creation_input_tokens
}

/** The counts begin at the first event they count. */
const begin = (s: Stats, now: number) => {
  if (s.since === null) s.since = now
}

/** One model request ended: its tokens count in the total and under its model. A request with no usage counts nothing. */
export function addUsage(s: Stats, usage: Usage | null | undefined, now: number): void {
  if (usage === null || usage === undefined) return
  begin(s, now)
  s.requests += 1
  addTokens(s.tokens, usage)
  const model = usage.model === '' ? 'unknown' : usage.model
  const per = s.models[model] ?? { ...zero(), requests: 0 }
  per.requests += 1
  addTokens(per, usage)
  s.models[model] = per
}

/** The main loop's model and effort, at each of its requests. */
export function noteModel(s: Stats, model: string, effort: string | number | undefined): void {
  s.model = model
  s.effort = effort === undefined ? null : String(effort)
}

/** The prompt origins (`e.origin.kind`) that are the operator's own: typed, from a phone, or a Slack ping. */
const OPERATOR = new Set(['composer', 'bridge', 'slack-ping'])
/** The prompt origins that are another session's or a coordinator's. */
const PEER = new Set(['peer', 'peer-send-message', 'coordinator', 'projects-relay'])

/** Where a prompt came from, by its origin; a prompt the person does not see as typed is never the operator's. */
export function promptKind(kind: string, isMeta: boolean): keyof Stats['prompts'] {
  if (OPERATOR.has(kind)) return isMeta ? 'other' : 'operator'

  return PEER.has(kind) ? 'peer' : 'other'
}

/** One prompt entered the session. */
export function addPrompt(s: Stats, kind: string, isMeta: boolean, now: number): void {
  begin(s, now)
  s.prompts[promptKind(kind, isMeta)] += 1
}

/** One /code-review the operator typed. */
export function addReview(s: Stats, now: number): void {
  begin(s, now)
  s.reviews += 1
}

// A word of a shell command starts the line or follows a space or a shell operator.
const LEAD = String.raw`(?:^|[\s;&|(])`
// muxctl is mux-control's command; `hermod` is its old name, which an old install still runs.
const SENT = new RegExp(`${LEAD}(?:muxctl|hermod)\\s+msg\\s+(?:send|reply)\\b`, 'g')
// valkyrie's host-contract verb: a message, unless it presses a key or types a line in a tab.
const HOST_SENT = new RegExp(`${LEAD}valkyrie\\s+send\\b`, 'g')
const TAB_INPUT = /(?:^|\s)--(?:key|type)(?=[\s=]|$)/
const LAUNCH = new RegExp(`${LEAD}valkyrie\\s+(?:launch\\s+)?(?:solo-agent|executor|orchestrator)\\b`, 'g')
// A launch's `--dry-run` prints the plan and starts nothing.
const DRY_RUN = /(?:^|\s)--dry-run(?=[\s=]|$)/
const CODEX_REVIEW = new RegExp(`${LEAD}codex\\s+(?:exec\\s+)?review\\b`, 'g')
const HELP = /(?:^|\s)(?:--help|-h)(?=\s|$)/
// The bare `--` that ends a command's flags: a word after it is text, not a flag.
const END_OF_FLAGS = /\s--(?=\s|$)/
// A here-document's body, kept to its opening line; then a quoted string.
const HEREDOC = /<<-?[ \t]*(['"]?)(\w+)\1([^\n]*)\n[\s\S]*?\n[ \t]*\2[ \t]*(?=\n|$)/g
const QUOTED = /'[^']*'|"(?:[^"\\]|\\.)*"/g
// The end of one simple command.
const COMMAND_END = /[;&|\n)]/

/** What one Bash command does that the stats count: messages to other sessions, worker launches and Codex reviews. */
export function bashCounts(command: string): { sent: number; launches: number; reviews: number } {
  // A tool named in a quoted string or a here-document (a commit message, a PR body, a grep pattern) is not run.
  const code = command.replace(HEREDOC, '<<$3').replace(QUOTED, "''")
  // A `--help` run does nothing; a `-h` in another command of the line does not stop this one,
  // and neither does a word of a message's text after its `--`.
  const count = (re: RegExp, skip?: RegExp) =>
    [...code.matchAll(re)].filter(m => {
      const rest = code.slice(m.index + m[0].length).split(COMMAND_END, 1)[0] ?? ''
      const flags = rest.split(END_OF_FLAGS, 1)[0] ?? ''
      return !HELP.test(flags) && !skip?.test(flags)
    }).length

  return {
    sent: count(SENT) + count(HOST_SENT, TAB_INPUT),
    launches: count(LAUNCH, DRY_RUN),
    reviews: count(CODEX_REVIEW),
  }
}

/**
 * A tool call, as the stats read it: the tool, a Bash call's command, a
 * Skill call's skill, and whether a SendMessage call carries a message (a
 * call with only `notify_when_idle` sends none).
 */
export type Call = { tool: string; command?: string; skill?: string; hasMessage?: boolean }

/** The code-review skill, by its own name or a plugin's `<plugin>:code-review`. */
const CODE_REVIEW = /(?:^|:)code-review$/

/** One tool call ended. It counts under its tool; one that did not fail also counts what it does. */
export function addCall(s: Stats, call: Call, isFailed: boolean, now: number): void {
  begin(s, now)
  const tally = s.tools[call.tool] ?? { calls: 0, fails: 0 }
  tally.calls += 1
  if (isFailed) tally.fails += 1
  s.tools[call.tool] = tally
  if (isFailed) return
  if (call.tool === 'SendMessage' && call.hasMessage === true) s.sent += 1
  if (call.tool === 'Skill' && call.skill !== undefined && CODE_REVIEW.test(call.skill)) s.reviews += 1
  if (call.tool === 'Bash' && call.command !== undefined) {
    const n = bashCounts(call.command)
    s.sent += n.sent
    s.launches += n.launches
    s.reviews += n.reviews
  }
}

/** Keep a worker's last git signal; true when it changed. */
export function noteGit(s: Stats, git: GitSignal | null): boolean {
  if (git === null) return false
  const next = { added: git.added, removed: git.removed, commits: git.commits.length }
  if (s.git !== null && s.git.added === next.added && s.git.removed === next.removed && s.git.commits === next.commits) {
    return false
  }
  s.git = next

  return true
}

const count = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : 0)
const obj = (v: unknown): Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : {}
const text = (v: unknown): string | null => (typeof v === 'string' && v !== '' ? v : null)
const tokensOf = (v: unknown): Tokens => {
  const t = obj(v)

  return { input: count(t.input), output: count(t.output), cacheRead: count(t.cacheRead), cacheWrite: count(t.cacheWrite) }
}

/** A stats file, read; null when it does not parse. A field of the wrong type reads as zero or absent. */
export function statsOf(file: string | undefined): (Stats & { session: string | null }) | null {
  const f = parse(file)
  if (f === null) return null
  const since = typeof f.since === 'string' ? Date.parse(f.since) : Number.NaN
  const prompts = obj(f.prompts)
  const git = obj(f.git)
  const models: Stats['models'] = {}
  for (const [id, v] of Object.entries(obj(f.models))) models[id] = { ...tokensOf(v), requests: count(obj(v).requests) }
  const tools: Record<string, ToolTally> = {}
  for (const [name, v] of Object.entries(obj(f.tools))) tools[name] = { calls: count(obj(v).calls), fails: count(obj(v).fails) }

  return {
    session: text(f.session),
    since: Number.isFinite(since) ? since : null,
    model: text(f.model),
    effort: text(f.effort),
    requests: count(f.requests),
    tokens: tokensOf(f.tokens),
    models,
    prompts: { operator: count(prompts.operator), peer: count(prompts.peer), other: count(prompts.other) },
    sent: count(f.sent),
    launches: count(f.launches),
    reviews: count(f.reviews),
    tools,
    // A `git` that is no object reads as absent, so the lines fall back past it.
    git:
      typeof f.git === 'object' && f.git !== null && !Array.isArray(f.git)
        ? { added: count(git.added), removed: count(git.removed), commits: count(git.commits) }
        : null,
    // A file written before 0.14.0 has neither: it reads as no time.
    openMs: count(f.openMs),
    busyMs: count(f.busyMs),
  }
}

const sumTokens = (a: Tokens, b: Tokens): Tokens => ({
  input: a.input + b.input,
  output: a.output + b.output,
  cacheRead: a.cacheRead + b.cacheRead,
  cacheWrite: a.cacheWrite + b.cacheWrite,
})

/**
 * `older` and `newer` summed: every count added, the earlier start kept, and
 * the newer model, effort and git signal where it has one. A tab seeds its
 * counts this way from the file it writes, so a reload or a relaunch keeps
 * the total.
 */
export function addStats(older: Stats, newer: Stats): Stats {
  const models: Stats['models'] = { ...older.models }
  for (const [id, t] of Object.entries(newer.models)) {
    const was = models[id]
    models[id] = was === undefined ? { ...t } : { ...sumTokens(was, t), requests: was.requests + t.requests }
  }
  const tools: Record<string, ToolTally> = { ...older.tools }
  for (const [name, t] of Object.entries(newer.tools)) {
    const was = tools[name]
    tools[name] = was === undefined ? { ...t } : { calls: was.calls + t.calls, fails: was.fails + t.fails }
  }
  const starts = [older.since, newer.since].filter((t): t is number => t !== null)

  return {
    since: starts.length === 0 ? null : Math.min(...starts),
    model: newer.model ?? older.model,
    effort: newer.model !== null ? newer.effort : older.effort,
    requests: older.requests + newer.requests,
    tokens: sumTokens(older.tokens, newer.tokens),
    models,
    prompts: {
      operator: older.prompts.operator + newer.prompts.operator,
      peer: older.prompts.peer + newer.prompts.peer,
      other: older.prompts.other + newer.prompts.other,
    },
    sent: older.sent + newer.sent,
    launches: older.launches + newer.launches,
    reviews: older.reviews + newer.reviews,
    tools,
    git: newer.git ?? older.git,
    openMs: older.openMs + newer.openMs,
    busyMs: older.busyMs + newer.busyMs,
  }
}

/** The file the contract names. */
export function statsFile(s: Stats, session: string, now: number): StatsFile {
  return {
    session,
    since: new Date(s.since ?? now).toISOString(),
    updated: new Date(now).toISOString(),
    model: s.model,
    effort: s.effort,
    requests: s.requests,
    tokens: s.tokens,
    models: s.models,
    prompts: s.prompts,
    sent: s.sent,
    launches: s.launches,
    reviews: s.reviews,
    tools: s.tools,
    git: s.git,
    openMs: Math.round(s.openMs),
    busyMs: Math.round(s.busyMs),
  }
}

// What a Stats tab draws.

/** `999`, `1,234`, `12.3k`, `123k`, `1.2M`: short enough for a column. */
export function short(n: number): string {
  const whole = Math.round(n)
  if (whole < 10_000) return grouped(whole)
  // The unit is picked on the rounded count: `999,999` reads `1M`, never `1000k`.
  const [size, mark] = Math.round(whole / 1e3) < 1000 ? [1e3, 'k'] : Math.round(whole / 1e6) < 1000 ? [1e6, 'M'] : [1e9, 'B']
  const scaled = whole / size

  return `${scaled < 100 ? scaled.toFixed(1).replace(/\.0$/, '') : Math.round(scaled)}${mark}`
}

/** `1,234`. */
export function grouped(n: number): string {
  return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',')
}

/** `1 call`, `2 calls`, `1,234 calls`. */
export const counted = (n: number, word: string) => `${grouped(n)} ${n === 1 ? word : `${word}s`}`

/** A model and its effort, in words: `claude-opus-5-5 · xhigh`. */
export const modelWords = (s: Pick<Stats, 'model' | 'effort'>) =>
  s.model === null ? 'no model request yet' : s.effort === null ? s.model : `${s.model} · ${s.effort}`

/** What git and the ticket file add to a column: lines, commits and PRs. `null` draws `—`. */
export type Work = { added: number; removed: number; commits: number; prs: number; merged: number } | null

const TOP_TOOLS = 5
const DASH = '—'

/** The tool calls of a session's counts. */
const callsIn = (s: Stats) => Object.values(s.tools).reduce((n, t) => n + t.calls, 0)

/**
 * The table's groups, one value a column. `work[i]` is column i's lines,
 * commits and PRs, or null for `—` (Orchestrator writes no code).
 */
function groupsOf(columns: Stats[], work: Work[]): StatGroup[] {
  const each = (f: (s: Stats) => number) => columns.map(s => short(f(s)))
  const ofWork = (f: (w: NonNullable<Work>) => string) => work.map(w => (w === null ? DASH : f(w)))

  return [
    {
      title: 'Time',
      rows: [
        // Each session's own, added: three workers busy for an hour add three hours.
        { label: 'session time', values: columns.map(s => dur(s.openMs)) },
        { label: 'working time', values: columns.map(s => dur(s.busyMs)) },
      ],
    },
    {
      title: 'Tokens',
      rows: [
        { label: 'input', values: each(s => s.tokens.input) },
        { label: 'output', values: each(s => s.tokens.output) },
        { label: 'cache read', values: each(s => s.tokens.cacheRead) },
        { label: 'cache write', values: each(s => s.tokens.cacheWrite) },
        { label: 'model requests', values: each(s => s.requests) },
      ],
    },
    {
      title: 'Work',
      rows: [
        // A sign only on a count: no change reads `0`, not `+0`.
        { label: 'lines added', values: ofWork(w => (w.added === 0 ? '0' : `+${grouped(w.added)}`)) },
        { label: 'lines removed', values: ofWork(w => (w.removed === 0 ? '0' : `−${grouped(w.removed)}`)) },
        { label: 'commits', values: ofWork(w => grouped(w.commits)) },
        { label: 'PRs opened', values: ofWork(w => grouped(w.prs)) },
        { label: 'PRs merged', values: ofWork(w => grouped(w.merged)) },
        { label: 'review rounds', values: each(s => s.reviews) },
      ],
    },
    {
      title: 'Tools',
      rows: [
        { label: 'tools used', values: each(s => Object.keys(s.tools).length) },
        { label: 'tool calls', values: each(callsIn) },
        { label: 'failed calls', values: each(s => Object.values(s.tools).reduce((n, t) => n + t.fails, 0)) },
      ],
    },
    {
      title: 'Prompts and messages',
      rows: [
        { label: 'prompts from you', values: each(s => s.prompts.operator) },
        { label: 'from other sessions', values: each(s => s.prompts.peer) },
        { label: 'other prompts', values: each(s => s.prompts.other) },
        { label: 'messages sent', values: each(s => s.sent) },
        { label: 'workers launched', values: each(s => s.launches) },
      ],
    },
  ]
}

function topTools(s: Stats): StatsView['tools'] {
  return Object.entries(s.tools)
    .map(([name, t]) => ({ name, calls: t.calls, fails: t.fails }))
    .sort((a, b) => b.calls - a.calls || a.name.localeCompare(b.name))
    .slice(0, TOP_TOOLS)
}

function modelsOf(s: Stats): StatsView['models'] {
  return Object.entries(s.models)
    .map(([id, t]) => ({ id, requests: t.requests, output: t.output }))
    .sort((a, b) => b.output - a.output || a.id.localeCompare(b.id))
}

/** A ticket's PR count from its file: a `pr` URL is one PR, merged once the stage is `merged` or `closed`. */
export function prsOf(ticket: string | undefined): { prs: number; merged: number } {
  const t = parse(ticket)
  const hasPr = typeof t?.pr === 'string' && t.pr !== ''

  return { prs: hasPr ? 1 : 0, merged: hasPr && (t?.stage === 'merged' || t?.stage === 'closed') ? 1 : 0 }
}

/** A ticket's lines and commits: git's live signal, else the last one its stats file kept, else none. */
function linesOf(git: GitSignal | null, stats: Stats | null): Omit<NonNullable<Work>, 'prs' | 'merged'> {
  if (git !== null) return { added: git.added, removed: git.removed, commits: git.commits.length }

  return stats?.git ?? { added: 0, removed: 0, commits: 0 }
}

/** The ticket pane's Stats tab: one column, the counts of the ticket's worker session. */
export function ticketStats(files: Record<string, string>, id: string, git: GitSignal | null): StatsView {
  const s = statsOf(files[statsName(id)])
  const counted = s ?? newStats()
  const work: Work = { ...linesOf(git, s), ...prsOf(files[`${id}.json`]) }

  return {
    columns: [],
    groups: groupsOf([counted], [work]),
    tools: topTools(counted),
    sessions: s === null ? [] : [{ id: null, words: modelWords(s) }],
    models: modelsOf(counted),
    missing: [],
    since: s?.since ?? null,
    ...(s === null ? {} : { tokens: s.tokens }),
  }
}

/**
 * The Orchestrator pane's Stats tab: Orchestrator's own column, and the whole run's (Orchestrator's
 * counts and each ticket's added). Lines, commits and PRs are the tickets':
 * Orchestrator's column draws `—` for them.
 */
export function runStats(
  files: Record<string, string>,
  launchId: string,
  tickets: readonly string[],
  git: Record<string, GitSignal | null>,
): StatsView {
  const orchestrator = statsOf(files[runStatsName(launchId)])
  let all = orchestrator ?? newStats()
  const work = { added: 0, removed: 0, commits: 0, prs: 0, merged: 0 }
  const sessions: StatModel[] = orchestrator === null ? [] : [{ id: null, words: modelWords(orchestrator) }]
  const missing: string[] = []
  // Each session's part of the run's output tokens and working time, Orchestrator's first, for the pane's share bars.
  const output: StatShare['parts'] = orchestrator === null ? [] : [{ id: null, value: orchestrator.tokens.output }]
  // Orchestrator's own time is this tab's, and grows each second of a turn: in whole minutes, so the board does not change,
  // and the pane does not draw again, each second.
  const busy: StatShare['parts'] = orchestrator === null ? [] : [{ id: null, value: Math.floor(orchestrator.busyMs / 60_000) * 60_000 }]
  for (const id of tickets) {
    const s = statsOf(files[statsName(id)])
    // An id like `constructor` must not read a key every object has.
    const lines = linesOf(Object.hasOwn(git, id) ? (git[id] ?? null) : null, s)
    const prs = prsOf(files[`${id}.json`])
    work.added += lines.added
    work.removed += lines.removed
    work.commits += lines.commits
    work.prs += prs.prs
    work.merged += prs.merged
    if (s !== null) {
      all = addStats(all, s)
      sessions.push({ id, words: modelWords(s) })
      output.push({ id, value: s.tokens.output })
      busy.push({ id, value: s.busyMs })
    } else if (files[`${id}.json`] !== undefined) {
      missing.push(id)
    }
  }
  // The run's model and effort are each session's: a sum has none. Its start is the earliest of them, as addStats keeps it.
  return {
    columns: ['Orchestrator', 'Whole run'],
    groups: groupsOf([orchestrator ?? newStats(), all], [null, work]),
    tools: topTools(all),
    sessions,
    models: modelsOf(all),
    missing,
    since: all.since,
    tokens: all.tokens,
    shares: [
      { title: 'Output tokens', parts: output.filter(p => p.value > 0) },
      { title: 'Working time', parts: busy.filter(p => p.value > 0) },
    ].filter(s => s.parts.length > 1),
  }
}

/** One epic of a Supervisor run, as its Mega stats read it: its Orchestrator's stats file's text, its tickets, and its done count. */
export type SupervisorEpic = { epic: string; orchestratorStats: string | undefined; tickets: readonly string[]; done: number | null; total: number | null }

/**
 * The Supervisor pane's Mega stats tab: Supervisor's own column, the Orchestrators' (each
 * epic's run stats, or what Supervisor's tab kept of them, added), the workers' (each ticket's, added) and the whole
 * run's; then one row for each epic, its Orchestrator's counts and its workers' added.
 * Lines, commits and PRs are the workers': the other two columns draw `—`.
 * A ticket in two epics counts once, in the first.
 */
export function supervisorStats(
  files: Record<string, string>,
  launchId: string,
  epics: readonly SupervisorEpic[],
): { view: StatsView; epics: EpicStats[] } {
  const own = statsOf(files[supervisorStatsName(launchId)])
  let orchestrators = newStats()
  let workers = newStats()
  const work = { added: 0, removed: 0, commits: 0, prs: 0, merged: 0 }
  const sessions: StatModel[] = own === null ? [] : [{ id: null, who: 'Supervisor', words: modelWords(own) }]
  // The workers' sessions, by model and effort: a run of many tickets lists each pair once.
  const workerWords = new Map<string, number>()
  const missing: string[] = []
  const seen = new Set<string>()
  const rows = epics.map(e => {
    const orchestrator = statsOf(e.orchestratorStats)
    let mine = orchestrator ?? newStats()
    const row = { added: 0, removed: 0, prs: 0, merged: 0 }
    if (orchestrator !== null) {
      orchestrators = addStats(orchestrators, orchestrator)
      sessions.push({ id: null, who: `Orchestrator ${e.epic}`, words: modelWords(orchestrator) })
    }
    for (const id of e.tickets) {
      if (seen.has(id)) continue
      seen.add(id)
      const s = statsOf(files[statsName(id)])
      // Supervisor reads no worktree: a ticket's lines are the last git signal its stats file kept.
      const lines = linesOf(null, s)
      const prs = prsOf(files[`${id}.json`])
      row.added += lines.added
      row.removed += lines.removed
      row.prs += prs.prs
      row.merged += prs.merged
      work.commits += lines.commits
      if (s !== null) {
        workers = addStats(workers, s)
        mine = addStats(mine, s)
        const words = modelWords(s)
        workerWords.set(words, (workerWords.get(words) ?? 0) + 1)
      } else if (files[`${id}.json`] !== undefined) {
        missing.push(id)
      }
    }
    work.added += row.added
    work.removed += row.removed
    work.prs += row.prs
    work.merged += row.merged

    return { epic: e.epic, done: e.done, total: e.total, busyMs: mine.busyMs, output: mine.tokens.output, calls: callsIn(mine), ...row }
  })
  for (const [words, n] of [...workerWords].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))) {
    sessions.push({ id: null, who: n === 1 ? '1 worker' : `${grouped(n)} workers`, words })
  }
  const all = addStats(addStats(own ?? newStats(), orchestrators), workers)

  return {
    view: {
      columns: ['Supervisor', 'Orchestrators', 'Workers', 'Whole run'],
      groups: groupsOf([own ?? newStats(), orchestrators, workers, all], [null, null, work, work]),
      tools: topTools(all),
      sessions,
      models: modelsOf(all),
      missing,
      since: all.since,
      tokens: all.tokens,
      // Each epic's part of the run's output tokens and working time (its Orchestrator's and its workers'), Supervisor's own first.
      // Supervisor's own time is this tab's, and grows each second of a turn: in whole minutes, so the board does not
      // change, and the pane does not draw again, each second.
      shares: [
        { title: 'Output tokens', parts: [{ id: null, value: own?.tokens.output ?? 0 }, ...rows.map(r => ({ id: r.epic, value: r.output }))] },
        {
          title: 'Working time',
          parts: [{ id: null, value: Math.floor((own?.busyMs ?? 0) / 60_000) * 60_000 }, ...rows.map(r => ({ id: r.epic, value: r.busyMs }))],
        },
      ]
        .map(s => ({ ...s, parts: s.parts.filter(p => p.value > 0) }))
        .filter(s => s.parts.length > 1),
    },
    epics: rows,
  }
}
