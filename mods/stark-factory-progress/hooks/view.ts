import type { BeatMinute, Cell, Count, GitSignal, Hold, Row, RowHour, RunFile, Seg, Stage, Tone, Verdict, View } from '../types'
import { beatFields, RECENT } from './beat'

// What a tab draws, from the contract's files (../README.md), git's signal for
// each ticket and the time. Pure: the poller in register.tsx reads the disk.
export const STAGES: Stage[] = ['ticket', 'pr', 'review', 'merged', 'closed']
/** The word a pane shows for each of the STAGES, in the same order. */
export const STATION_LABELS = ['ticket', 'PR', 'review', 'merge', 'done'] as const
const ALL_STAGES: string[] = [...STAGES, 'blocked']
const TICKET_ID = /^(?!ORCHESTRATOR-|SUPERVISOR-)[A-Z][A-Z0-9]*-\d+$/
const MIN = 60_000
const IDLE_MIN = 15
const SLOW_MIN = 45
const STALLED_MIN = 90
const CELLS = 12
const CELL_MIN = 5
const BARS = '▁▂▃▄▅▆'
const CALLS_A_STEP = 6
const FAILED_OF_RECENT = 5
/** A heartbeat younger than this says its worker's tab is open: the mod writes one at least once a minute. */
export const LIVE_MIN = 3

/** Whether a heartbeat written at `updated` says its worker's tab lives: it was written under LIVE_MIN ago. */
export const isLiveAt = (updated: number | null, now: number) => updated !== null && now - updated < LIVE_MIN * MIN

/** A JSON object's fields, or null when the text is not one. */
export function parse<T>(text: string | undefined): Partial<T> | null {
  if (!text) return null
  try {
    const value: unknown = JSON.parse(text)

    return typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Partial<T>) : null
  } catch {
    return null
  }
}

const str = (v: unknown): string | null => (typeof v === 'string' ? v : null)
export const time = (v: unknown): number | null => {
  const ms = typeof v === 'string' ? Date.parse(v) : Number.NaN

  return Number.isFinite(ms) ? ms : null
}

/** A run file's name; a run's settings file (`run-<id>.settings.json`) and stats file (`run-<id>.stats.json`) are not. */
export const isRunName = (name: string) =>
  name.startsWith('run-') && name.endsWith('.json') && !name.endsWith('.settings.json') && !name.endsWith('.stats.json')

/** The name of the first run file, by name, whose `session` is this session's: Orchestrator's run. */
function ownRunName(session: string, files: Record<string, string>): string | null {
  for (const name of Object.keys(files).filter(isRunName).sort()) {
    const run = parse<RunFile>(files[name])
    if (run?.session === session && Array.isArray(run.tickets)) return name
  }

  return null
}

/** `7m`, `2h05m`. */
export function dur(ms: number): string {
  const m = Math.max(0, Math.floor(ms / MIN))

  return m < 60 ? `${m}m` : `${Math.floor(m / 60)}h${String(m % 60).padStart(2, '0')}m`
}

/** The first run file, by name, whose `session` is this session's: Orchestrator's run. */
export function ownRun(session: string, files: Record<string, string>): (RunFile & { name: string }) | null {
  const name = ownRunName(session, files)
  const run = name === null ? null : parse<RunFile>(files[name])
  if (name === null || run === null || !Array.isArray(run.tickets)) return null
  const tickets = run.tickets.filter((id): id is string => typeof id === 'string')

  return { name, epic: str(run.epic) ?? '', session, tickets: [...new Set(tickets)] }
}

/** The ticket a worker's worktree is named for, from a path. */
export function ticketOf(path: string): string | null {
  const base = path.replace(/[\\/]+$/, '').split(/[\\/]/).pop() ?? ''

  return TICKET_ID.test(base) ? base : null
}

/** The worker skills whose launch prompt opens the ticket pane. */
const WORKER_SKILLS = new Set(['executor', 'solo-agent'])

/**
 * True for a prompt that starts a worker: `/executor` or `/solo-agent`, with a plugin
 * prefix (`/stark-factory:executor`) or without, or either one as the first word of
 * a `/goal` (valkyrie starts a Solo agent with `/goal /solo-agent <ticket>`). The engine's
 * `command`, when it names one, else the prompt's own text.
 */
export function startsWorker(text: string, command?: { readonly name: string; readonly args: string }): boolean {
  const line = command === undefined ? text.trim() : `/${command.name.replace(/^\//, '')} ${command.args}`.trim()
  const [first = '', second = ''] = line.split(/\s+/)
  const isWorker = (word: string) => word.startsWith('/') && WORKER_SKILLS.has(word.slice(1).split(':').pop() ?? '')

  return isWorker(first) || (first === '/goal' && isWorker(second))
}

/** The folder named `id` that `path` is or is inside, or null. */
function folderOf(id: string, path: string): string | null {
  const parts = path.replace(/[\\/]+$/, '').split(/[\\/]/)
  const at = parts.lastIndexOf(id)

  return TICKET_ID.test(id) && at > 0 ? parts.slice(0, at + 1).join('/') : null
}

/**
 * The worktree git reads for a ticket: the folder named for the ticket that
 * its file's `worktree` is or is inside (the spine's command may run in a
 * subfolder; Orchestrator's stamps write Orchestrator's own folder there, which is not), else
 * the session's root when this is the worker's own tab.
 */
export function worktreeOf(id: string, text: string | undefined, root: string): string | null {
  const own = str(parse<{ worktree: string }>(text)?.worktree)
  const found = own === null ? null : folderOf(id, own)
  if (found !== null) return found

  return ticketOf(root) === id ? root : null
}

/** `deferred`: a `merged` file with `ship: "deferred"`, which waits on its repo's ship, an ending. */
type Ticket = { title: string; stage: Stage; pr: string | null; updated: number | null; hold: Hold | null; deferred: boolean }

/** A ticket file's `hold`: the step its settings hold, or null. */
export const holdOf = (v: unknown): Hold | null => (v === 'merge' || v === 'release' ? v : null)
type Beat = {
  /** When the heartbeat was written; absent or null tells no death. */
  updated?: number | null
  lastActivity: number | null
  running: { tool: string; since: number } | null
  minutes: Map<number, BeatMinute>
  recent: boolean[]
}

/** A ticket's file; a field of the wrong type reads as absent, so drawing never throws. */
function ticket(text: string): Ticket {
  const t = parse<Record<string, unknown>>(text)
  const word = str(t?.stage)
  const stage = word !== null && ALL_STAGES.includes(word) ? (word as Stage) : 'ticket'

  return {
    title: str(t?.title) ?? '',
    stage,
    pr: str(t?.pr),
    updated: time(t?.updated),
    hold: holdOf(t?.hold),
    deferred: stage === 'merged' && t?.ship === 'deferred',
  }
}

function beat(text: string | undefined): Beat | null {
  const b = parse<Record<string, unknown>>(text)
  if (b === null) return null
  const run = (b.running ?? null) as Record<string, unknown> | null
  const since = time(run?.since)
  const tool = str(run?.tool)

  return { ...beatFields(b), updated: time(b.updated), running: since !== null && tool !== null ? { tool, since } : null }
}

/**
 * A ticket's heartbeat with no call running when none can be: a worker stands
 * down inside its last call, which never ends, so a closed or deferred ticket's
 * running call is stale, and so is the call of a session that died (its heartbeat is
 * LIVE_MIN old or more). A heartbeat with no time tells no death.
 */
function liveBeat(b: Beat | null, t: Ticket | null, now: number): Beat | null {
  const isDead = b?.updated != null && !isLiveAt(b.updated, now)

  return b !== null && (t?.stage === 'closed' || t?.deferred === true || isDead) ? { ...b, running: null } : b
}

/**
 * A ticket's verdict. Its two endings both read `done`: a closed ticket is
 * shipped, and a deferred one is merged into its run's branch and waits on
 * its repo's ship, so neither is a stall or a death.
 */
export function verdict(t: Ticket | null, b: Beat | null, milestones: number[], now: number): Verdict {
  if (t === null) return { word: 'waiting', text: 'no file yet', tone: 'dim' }
  if (t.stage === 'closed') return { word: 'done', text: 'shipped', tone: 'good' }
  if (t.deferred) return { word: 'done', text: 'done · waits on the ship', tone: 'good' }
  if (t.stage === 'blocked') {
    if (t.updated === null) return { word: 'blocked', text: 'blocked', tone: 'bad' }
    const age = now - t.updated

    return { word: 'blocked', text: `blocked ${dur(age)}`, tone: 'bad', age }
  }
  // A held worker waits on the operator in one background command: its quiet is no stall.
  if (t.hold !== null) return { word: 'held', text: `held · ${t.hold}`, tone: 'warn' }
  if (b?.lastActivity != null && now - b.lastActivity >= IDLE_MIN * MIN) {
    const tool = b.running === null ? '' : ` · in ${b.running.tool}`
    const age = now - b.lastActivity

    return { word: 'idle', text: `idle ${dur(age)}${tool}`, tone: 'warn', age }
  }
  if (milestones.length === 0) return { word: 'waiting', text: 'no time yet', tone: 'dim' }
  const age = now - Math.max(...milestones)
  if (age < SLOW_MIN * MIN) return { word: 'moving', text: 'moving', tone: 'good' }
  if (age < STALLED_MIN * MIN) return { word: 'slow', text: `slow ${dur(age)}`, tone: 'warn', age }

  return { word: 'stalled', text: `stalled ${dur(age)}`, tone: 'bad', age }
}

/**
 * The stage track, one station per stage: `●` done, `◉` the current stage in
 * its verdict's tone, `○` to come, `✕` where a blocked ticket stopped (`pr`
 * once it has a PR, else `ticket`); a closed ticket draws all green.
 */
export function track(stage: Stage, hasPr: boolean, tone: Tone): Seg[] {
  const isClosed = stage === 'closed'
  const at = stage === 'blocked' ? (hasPr ? 1 : 0) : STAGES.indexOf(stage)
  const done: Seg['tone'] = isClosed ? 'good' : 'done'
  const segs: Seg[] = []
  for (let i = 0; i < STAGES.length; i++) {
    if (i > 0) segs.push(isClosed || i <= at ? { ch: '━', tone: done } : { ch: '┄', tone: 'todo' })
    if (isClosed || i < at) segs.push({ ch: '●', tone: done })
    else if (i === at) segs.push({ ch: stage === 'blocked' ? '✕' : '◉', tone })
    else segs.push({ ch: '○', tone: 'todo' })
  }

  return segs
}

const EIGHTHS = ['', '▏', '▎', '▍', '▌', '▋', '▊', '▉']

/**
 * A horizontal bar for `count` of `total` in `width` cells, in eighths of a
 * cell: `width` cells is all of `total`, and a count above 0 draws at least `▏`.
 */
export function bar(count: number, total: number, width: number): string {
  if (count <= 0 || total <= 0 || width <= 0) return ''
  const eighths = Math.min(Math.max(Math.round((count / total) * width * 8), 1), width * 8)

  return '█'.repeat(Math.floor(eighths / 8)) + (EIGHTHS[eighths % 8] ?? '')
}

/**
 * The last hour in 12 cells of 5 minutes: a bar per the calls (6 a step,
 * capped at `▆`), failed when more than half failed, `◆` for a milestone, `─`
 * for one call running with no other, `·` for none, blank with no heartbeat.
 */
export function timeline(b: Beat | null, milestones: number[], now: number): Cell[] {
  const nowMin = Math.floor(now / MIN)
  const first = nowMin - CELLS * CELL_MIN + 1
  const marked = new Set(milestones.map(ms => Math.floor((Math.floor(ms / MIN) - first) / CELL_MIN)))
  const cells: Cell[] = []
  for (let i = 0; i < CELLS; i++) {
    const start = first + i * CELL_MIN
    const end = start + CELL_MIN - 1
    let calls = 0
    let fails = 0
    for (let at = start; at <= end; at++) {
      calls += b?.minutes.get(at)?.calls ?? 0
      fails += b?.minutes.get(at)?.fails ?? 0
    }
    const running = b?.running ?? null
    if (marked.has(i)) cells.push({ ch: '◆', kind: 'milestone' })
    else if (b === null) cells.push({ ch: ' ', kind: 'none' })
    else if (calls > 0) {
      const bar = BARS[Math.min(BARS.length, Math.ceil(calls / CALLS_A_STEP)) - 1] ?? '▁'
      cells.push({ ch: bar, kind: fails * 2 > calls ? 'fail' : 'busy' })
    } else if (running !== null && Math.floor(running.since / MIN) <= end) cells.push({ ch: '─', kind: 'running' })
    else cells.push({ ch: '·', kind: 'quiet' })
  }

  return cells
}

const HOUR_MIN = CELLS * CELL_MIN

/**
 * A ticket's last hour by the minute, for the pane's pictures: what the
 * timeline's cells sum, before the sum. Null with no heartbeat.
 */
export function hourOf(id: string, files: Record<string, string>, git: GitSignal | null, now: number): RowHour | null {
  const text = files[`${id}.json`]
  const t = text === undefined ? null : ticket(text)
  const raw = beat(files[`${id}.beat.json`])
  if (raw === null) return null
  // As row() reads it: a closed ticket's or a dead session's running call never ends.
  const running = liveBeat(raw, t, now)?.running ?? null
  const first = Math.floor(now / MIN) - HOUR_MIN + 1
  const minutes = Array.from({ length: HOUR_MIN }, (_, i) => {
    const m = raw.minutes.get(first + i)

    return { calls: m?.calls ?? 0, fails: m?.fails ?? 0 }
  })
  const marks = [...(t?.updated == null ? [] : [t.updated]), ...(git?.commits ?? [])]
    .map(ms => Math.floor(ms / MIN) - first)
    .filter(i => i >= 0 && i < HOUR_MIN)

  return {
    minutes,
    marks: [...new Set(marks)].sort((a, b) => a - b),
    // A call in flight for under a minute is no long call yet: the picture draws its line once the call has run a minute.
    runningFrom:
      running === null || now - running.since < MIN ? null : Math.max(0, Math.min(HOUR_MIN - 1, Math.floor(running.since / MIN) - first)),
  }
}

/** A ticket's row, from its file, its heartbeat and git's signal. */
export function row(id: string, files: Record<string, string>, git: GitSignal | null, now: number): Row {
  const text = files[`${id}.json`]
  const t = text === undefined ? null : ticket(text)
  const b = liveBeat(beat(files[`${id}.beat.json`]), t, now)
  const milestones = [...(t?.updated == null ? [] : [t.updated]), ...(git?.commits ?? [])]
  const v = verdict(t, b, milestones, now)
  const stage = t?.stage ?? 'ticket'
  const isLive = v.word !== 'done' && v.word !== 'blocked' && v.word !== 'held' && v.word !== 'waiting'
  const last = b?.recent.slice(-RECENT) ?? []
  const failed = last.filter(Boolean).length

  return {
    id,
    title: t?.title ?? '',
    stage,
    inStage: t === null || t.updated === null || stage === 'closed' ? '' : dur(now - t.updated),
    track: track(stage, t?.pr != null, v.tone),
    cells: timeline(b, milestones, now),
    verdict: v,
    failed: isLive && last.length === RECENT && failed >= FAILED_OF_RECENT ? `${failed}/${RECENT} failed` : null,
    diff: git === null || stage === 'closed' ? null : `+${git.added} −${git.removed}`,
  }
}

const COUNTED: [Verdict['word'], Tone][] = [
  ['stalled', 'bad'],
  ['slow', 'warn'],
  ['idle', 'warn'],
  ['blocked', 'bad'],
]

/**
 * What this tab shows. A run file whose `session` is this session's wins
 * (Orchestrator's tab, which stands in a worktree named for its launch id, the epic's
 * own id included); otherwise a worker's worktree is named for its
 * ticket, so its tab shows that ticket's row once the file exists.
 */
export function buildView(
  root: string,
  session: string,
  now: number,
  files: Record<string, string>,
  git: Record<string, GitSignal | null>,
): View | null {
  const run = ownRun(session, files)
  if (run !== null) {
    const rows = run.tickets.map(id => row(id, files, git[id] ?? null, now))
    const closed = rows.filter(r => r.stage === 'closed').length
    const counts: Count[] = []
    for (const [word, tone] of COUNTED) {
      const n = rows.filter(r => r.verdict.word === word).length
      if (n > 0) counts.push({ label: `${n} ${word}`, tone })
    }

    return { heading: `Orchestrator · ${run.epic} · ${closed}/${rows.length} closed`, counts, hasLegend: true, rows }
  }

  const id = ticketOf(root)
  if (id === null || files[`${id}.json`] === undefined) return null

  return { heading: null, counts: [], hasLegend: false, rows: [row(id, files, git[id] ?? null, now)] }
}
