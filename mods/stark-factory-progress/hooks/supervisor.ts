import type { LogView, SupervisorBoard, SupervisorLook, SupervisorMemory, SupervisorRow, SupervisorSettings, SupervisorState, SupervisorStop } from '../types'
import { launched, MAX_WORKERS, nameOf, parse, startOf, titleIn, titlesOf } from './board'
import { buildSupervisorGithub } from './github'
import type { RepoAnswer } from './github'
import { buildLog, LOG_SHOWN, logName, logOf, runLogName, supervisorLogName } from './log'
import { counted, runStatsName, statsName, supervisorStats, supervisorStatsName } from './stats'

// What the Supervisor pane draws (supervisor-pane.tsx), from the Supervisor run file
// (plugins/stark-factory/skills/supervisor/references/run-file.md), each epic's Orchestrator run file and
// ticket files, and the stats files of Supervisor, each Orchestrator and each worker
// (../README.md). Pure: the poller reads the disk and asks GitHub.

const DEFAULT_WORKERS = 4
const DEFAULT_PARALLEL = 1

/** A Supervisor run file's name; its settings and stats files (`supervisor-<id>.settings.json`, `.stats.json`) are not. */
export const isSupervisorName = (name: string) =>
  name.startsWith('supervisor-') && name.endsWith('.json') && !name.endsWith('.settings.json') && !name.endsWith('.stats.json')
export const supervisorIdOf = (name: string) => name.slice('supervisor-'.length, -'.json'.length)
export const supervisorSettingsName = (launchId: string) => `supervisor-${launchId}.settings.json`

const str = (v: unknown): string | null => (typeof v === 'string' && v !== '' ? v : null)
const flag = (v: unknown): boolean | null => (typeof v === 'boolean' ? v : null)
/** A count in the settings file: 1 to MAX_WORKERS, as the pane steps it. */
const count = (v: unknown): number | null =>
  typeof v === 'number' && Number.isInteger(v) && v >= 1 && v <= MAX_WORKERS ? v : null

type Orchestrators = Record<string, Record<string, unknown> | undefined>

/** A Supervisor run file, read: its epics, each once, and each epic's Orchestrator; null when it is no such file. */
function supervisorRunOf(text: string | undefined): { run: Record<string, unknown>; epics: string[]; orchestrators: Orchestrators } | null {
  const run = parse(text)
  if (run === null || !Array.isArray(run.epics)) return null
  const orchestrators = (run.orchestrators !== null && typeof run.orchestrators === 'object' ? run.orchestrators : {}) as Orchestrators

  return { run, epics: [...new Set(run.epics.filter((e): e is string => typeof e === 'string'))], orchestrators }
}

/** The name of the first Supervisor run file, by name, whose `session` is `session`, else null. */
export function ownSupervisor(session: string, files: Record<string, string>): string | null {
  for (const name of Object.keys(files).filter(isSupervisorName).sort()) {
    if (supervisorRunOf(files[name])?.run.session === session) return name
  }

  return null
}

/**
 * The settings of a Supervisor run: the settings file's value, else the run
 * file's, else the default. A field of the wrong type reads as absent. The
 * run file's counts are the launch's, with no cap: a run launched above the
 * pane's range keeps its value.
 */
export function supervisorSettingsOf(run: Record<string, unknown> | null, text: string | undefined): SupervisorSettings {
  const s = parse(text)
  const r = run?.settings !== null && typeof run?.settings === 'object' ? (run.settings as Record<string, unknown>) : null

  return {
    maxWorkers: count(s?.maxWorkers) ?? launched(r?.maxWorkers) ?? DEFAULT_WORKERS,
    parallel: count(s?.parallel) ?? launched(r?.parallel) ?? DEFAULT_PARALLEL,
    followUps: flag(s?.followUps) ?? flag(r?.followUps) ?? true,
    decideForMe: flag(s?.decideForMe) ?? flag(r?.decideForMe) ?? true,
  }
}

/** The Orchestrator run file an epic's Orchestrator writes: `run-<launch>.json`, the launch being the epic. */
export const orchestratorRunName = (launch: string) => `run-${launch}.json`

/** What Supervisor's tab remembers of each epic, by epic. */
type Kept = SupervisorMemory['epics']

/** An Orchestrator's state in the Supervisor run file; anything else reads `queued`. */
const ORCHESTRATOR_STATES = new Set(['queued', 'live', 'reported', 'ended'])
const orchestratorStateOf = (orchestrator: Record<string, unknown> | undefined): SupervisorRow['orchestratorState'] =>
  typeof orchestrator?.state === 'string' && ORCHESTRATOR_STATES.has(orchestrator.state) ? (orchestrator.state as SupervisorRow['orchestratorState']) : 'queued'

/**
 * An epic's Orchestrator: its launch id (the epic while none is written), and its
 * tickets, their titles, its Orchestrator's stats file and its Orchestrator's log, from its run
 * files while they exist, else from what Supervisor's tab kept of them; null
 * tickets with neither. `isGone` says the Orchestrator's run file is gone. A queued
 * Orchestrator has run nothing in this run: what was kept of its epic, and a log
 * under its epic's name, are an earlier run's.
 */
function epicRun(epic: string, orchestrator: Record<string, unknown> | undefined, files: Record<string, string>, kept: Kept = {}) {
  const launch = str(orchestrator?.launch) ?? epic
  const runFile = parse(files[orchestratorRunName(launch)])
  const isQueued = orchestratorStateOf(orchestrator) === 'queued'
  const was = !isQueued && Object.hasOwn(kept, epic) ? kept[epic] : undefined
  const listed = Array.isArray(runFile?.tickets)
    ? [...new Set(runFile.tickets.filter((id): id is string => typeof id === 'string'))]
    : null
  const tickets = listed ?? was?.tickets ?? null

  return {
    launch,
    tickets,
    titles: listed !== null ? titlesOf(runFile?.titles, listed) : (was?.titles ?? {}),
    orchestratorStats: files[runStatsName(launch)] ?? was?.orchestratorStats ?? undefined,
    log: isQueued ? undefined : (files[runLogName(launch)] ?? was?.log ?? undefined),
    isQueued,
    isGone: runFile === null,
  }
}

/**
 * What Supervisor's tab keeps of each epic of the run file `name`: its
 * tickets, their titles, its Orchestrator's stats and the newest LOG_SHOWN lines of
 * its Orchestrator's log, read now while the Orchestrator's files exist, else kept from `was`.
 * An Orchestrator deletes its files at its end; the board then reads these. Null while
 * the run file does not parse and nothing is kept.
 */
export function rememberSupervisor(name: string, files: Record<string, string>, was: SupervisorMemory | null): SupervisorMemory | null {
  const s = supervisorRunOf(files[name])
  if (s === null) return was
  const launchId = supervisorIdOf(name)
  const kept = was?.launchId === launchId ? was.epics : {}
  const epics: Kept = {}
  for (const epic of s.epics) {
    const r = epicRun(epic, s.orchestrators[epic], files, kept)
    if (r.tickets === null) continue
    const log = r.log === undefined ? '' : newestLines(r.log)
    epics[epic] = { tickets: r.tickets, titles: r.titles, orchestratorStats: r.orchestratorStats ?? null, ...(log === '' ? {} : { log }) }
  }

  return { launchId, epics }
}

/** A log's newest LOG_SHOWN steps, each line whole: the Log tab never shows more of one file. A line logOf skips takes no place. */
function newestLines(text: string): string {
  const lines = text.split('\n').filter(l => logOf(l).length > 0)

  return lines.length === 0 ? '' : `${lines.slice(-LOG_SHOWN).join('\n')}\n`
}

/** A ticket's name, as the Orchestrator pane names it: its own file's title, else the one its Orchestrator wrote at launch, less its leads; '' with neither. */
function ticketName(id: string, titles: Record<string, string>, file: Record<string, unknown> | null): string {
  const title = titleIn({ titles }, id, file)

  return title === undefined ? '' : nameOf(title).name
}

/** The tickets of each epic of a Supervisor run file, its own or kept: the files a poll reads for its board. */
export function supervisorTickets(name: string, files: Record<string, string>, kept: Kept = {}): string[] {
  const s = supervisorRunOf(files[name])

  return s === null ? [] : s.epics.flatMap(epic => epicRun(epic, s.orchestrators[epic], files, kept).tickets ?? [])
}

/** An epic's stops in the order its line draws them: the closed ones, each step from the last back to the first, the blocked ones, then the ones with no file. */
const STOPS: readonly SupervisorStop[] = ['done', 'merged', 'review', 'pr', 'starting', 'blocked', 'todo']
const STOP_OF: Record<string, SupervisorStop> = { closed: 'done', merged: 'merged', review: 'review', pr: 'pr', ticket: 'starting', blocked: 'blocked' }

/**
 * A ticket's stop from its file: a stage that is none of the six reads `ticket`, as every pane reads it; no file, `todo`.
 * A stage like `constructor` must not read a key every object has.
 */
const stopOf = (file: Record<string, unknown> | null): SupervisorStop =>
  file === null ? 'todo' : ((typeof file.stage === 'string' && Object.hasOwn(STOP_OF, file.stage) ? STOP_OF[file.stage] : undefined) ?? 'starting')

/** A file's ISO time in ms, or null when it is none. */
const stamp = (v: unknown): number | null => {
  const at = typeof v === 'string' ? Date.parse(v) : Number.NaN

  return Number.isFinite(at) ? at : null
}

/**
 * One epic's row: its tickets from its Orchestrator's run file, or kept from it, each
 * ticket's stage from its own file, and how many are blocked. All closed reads `done`; any blocked,
 * `blocked`; an Orchestrator not started yet, `waiting`; an Orchestrator that reported or ended
 * with no run file left, `done` (with no count when nothing was kept); else
 * `in work`.
 */
function rowOf(
  epic: string,
  orchestrator: Record<string, unknown> | undefined,
  files: Record<string, string>,
  { tickets, isGone, isQueued, orchestratorStats, log }: ReturnType<typeof epicRun>,
): { row: Omit<SupervisorRow, 'title'>; looks: SupervisorLook[] } {
  const orchestratorState = orchestratorStateOf(orchestrator)
  const stages = (tickets ?? []).map(id => ({ id, file: parse(files[`${id}.json`]) }))
  const done = stages.filter(t => t.file?.stage === 'closed').length
  const blocked = stages.filter(t => t.file?.stage === 'blocked')
  const total = tickets?.length ?? null
  const timesOf = (stage: string) =>
    stages
      .flatMap(t => (t.file?.stage === stage ? [stamp(t.file.updated)] : []))
      .flatMap(at => (at === null ? [] : [at]))
      .sort((a, b) => a - b)
  const closes = timesOf('closed')
  // An epic starts at its Orchestrator's first step, as an Orchestrator's run does on its own pane: its log's oldest line, else when its
  // stats began. A ticket's stats name no start: its file stays after a close, so they can be an earlier run's.
  const started = isQueued ? null : startOf(log, orchestratorStats)
  const isEnded = orchestratorState === 'reported' || orchestratorState === 'ended'
  const state: SupervisorState =
    total !== null && total > 0 && done === total
      ? 'done'
      : blocked.length > 0
        ? 'blocked'
        : orchestratorState === 'queued'
          ? 'waiting'
          : isEnded && isGone
            ? 'done'
            : 'in work'
  const looks = blocked.map(t => ({
    epic,
    id: t.id,
    waits: logOf(files[logName(t.id)]).at(-1)?.text ?? 'no reason in its log yet',
  }))

  return {
    row: {
      epic,
      state,
      done: total === null ? null : done,
      total,
      blocked: blocked.length,
      orchestratorState,
      stops: stages.map(t => stopOf(t.file)).sort((a, b) => STOPS.indexOf(a) - STOPS.indexOf(b)),
      started,
      ended: state === 'done' ? (closes.at(-1) ?? null) : null,
      closes,
      blocks: timesOf('blocked'),
    },
    looks,
  }
}

/**
 * The board of the Supervisor run file `name`, or null when it does not parse.
 * `github` is each repo's last answer, by `owner/repo`; `memory` is what this
 * tab kept of each epic's Orchestrator.
 */
export function buildSupervisor(
  name: string,
  files: Record<string, string>,
  epicTitles: ReadonlyMap<string, string>,
  now: number,
  github: ReadonlyMap<string, RepoAnswer> = new Map(),
  memory: SupervisorMemory | null = null,
): SupervisorBoard | null {
  const s = supervisorRunOf(files[name])
  if (s === null) return null
  const launchId = supervisorIdOf(name)
  const kept = memory?.launchId === launchId ? memory.epics : {}
  const runs = s.epics.map(epic => ({ epic, ...epicRun(epic, s.orchestrators[epic], files, kept) }))
  const built = runs.map(r => rowOf(r.epic, s.orchestrators[r.epic], files, r))
  const stats = supervisorStats(
    files,
    launchId,
    runs.map((r, i) => ({
      epic: r.epic,
      orchestratorStats: r.orchestratorStats,
      tickets: r.tickets ?? [],
      done: built[i]?.row.done ?? null,
      total: built[i]?.row.total ?? null,
    })),
  )

  const rows = built.map(b => ({ ...b.row, title: epicName(epicTitles.get(b.row.epic)) }))
  // The run starts at Supervisor's first step: its log's oldest line, else when its stats began, else its first epic's
  // start. The stats began when the tab's session opened, which can be long before the run: the log comes first.
  const epicStarts = rows.flatMap(r => (r.started === null ? [] : [r.started]))
  const started =
    startOf(files[supervisorLogName(launchId)], files[supervisorStatsName(launchId)]) ?? (epicStarts.length === 0 ? null : Math.min(...epicStarts))

  return {
    launchId,
    started,
    rows,
    looks: built.flatMap(b => b.looks),
    settings: supervisorSettingsOf(s.run, files[supervisorSettingsName(launchId)]),
    stats: stats.view,
    epicStats: stats.epics,
    // A ticket two epics list is one ticket, as every count on the board takes it.
    tickets: new Set(runs.flatMap(r => r.tickets ?? [])).size,
    github: buildSupervisorGithub(
      runs.map(r => ({
        epic: r.epic,
        tickets: (r.tickets ?? []).map(id => {
          const file = parse(files[`${id}.json`])
          return { id, name: ticketName(id, r.titles, file), pr: file?.pr }
        }),
      })),
      github,
    ),
    log: supervisorLog(launchId, files, runs.map((r, i) => ({ epic: r.epic, name: rows[i]?.title ?? null, log: r.log })), now),
    endedAt: null,
    readAt: now,
  }
}

/** An epic's title as the Orchestrator pane names its epic: less its `EPIC:`, `[tag]` and `repo: ` leads; null with none. */
function epicName(title: string | undefined): string | null {
  const name = title === undefined ? '' : nameOf(title).name

  return name === '' ? null : name
}

/**
 * The Log tab: Supervisor's own steps, and each epic's Orchestrator's steps from its
 * run log, or the lines kept of it, newest first. An Orchestrator's step names its
 * epic, by its row's name.
 */
function supervisorLog(
  launchId: string,
  files: Record<string, string>,
  runs: readonly { epic: string; name: string | null; log: string | undefined }[],
  now: number,
): LogView {
  return buildLog(
    [
      { who: 'Supervisor', isRun: true, text: files[supervisorLogName(launchId)] },
      ...runs.map(r => ({ who: r.name ?? '', id: r.epic, text: r.log })),
    ],
    now,
  )
}

/** The Supervisor Overview's answers to its two questions, in plain words. */
export type SupervisorSummary = {
  /** What the run works on: its count of epics, and its name. */
  work: string
  /** Under it: the count of the tickets its epics list, `so far` while an epic has no list yet; empty with none. */
  where: string
  /** Where the run stands: its epics done, in work, blocked and waiting, a sentence each. */
  status: string
  /** How many blocked tickets are worth a look, as a sentence; null with none. */
  looks: string | null
  /** The newest step of the run's logs, after its local time; null with no step yet. */
  latest: string | null
}

const isAre = (n: number) => (n === 1 ? 'is' : 'are')

/**
 * What the run works on and what happens now, for the two questions at the
 * top of the Overview on every surface. Counts and the newest step only,
 * never a forecast.
 */
export function supervisorSummaryOf(board: Pick<SupervisorBoard, 'launchId' | 'rows' | 'looks' | 'tickets' | 'log'>): SupervisorSummary {
  const total = board.rows.length
  const count = (state: SupervisorState) => board.rows.filter(r => r.state === state).length
  const done = count('done')
  const status =
    total === 0
      ? 'The run has no epic yet.'
      : done === total
        ? total === 1
          ? 'The 1 epic is done.'
          : `All ${total} epics are done.`
        : [
            done === 0 ? 'No epic is done yet.' : `${done} of ${total} epics ${isAre(done)} done.`,
            ...(['in work', 'blocked', 'waiting'] as const).flatMap(state => (count(state) > 0 ? [`${count(state)} ${isAre(count(state))} ${state}.`] : [])),
          ].join(' ')
  // An epic with no ticket list yet (an Orchestrator not started) will add its tickets: the count is the run's so far.
  const isWhole = board.rows.every(r => r.total !== null)
  const looks = board.looks.length
  const day = board.log.days[0]
  const newest = day?.entries[0]
  // A step of another day says its day, as the Log tab does: `yesterday 23:50`, `Sat 28 Nov 23:50`.
  const dayWords = day === undefined || day.label === null || day.label === 'Today' ? '' : `${day.label === 'Yesterday' ? 'yesterday' : day.label} `
  // An Orchestrator's step is named for its epic: its title, else its id.
  const who = newest === undefined ? '' : newest.who !== null && newest.who !== '' ? newest.who : (newest.id ?? '')

  return {
    work: total === 0 ? `The run ${board.launchId}` : `${counted(total, 'epic')} in the run ${board.launchId}`,
    where: board.tickets === 0 ? '' : `${counted(board.tickets, 'ticket')}${isWhole ? '' : ' so far'}`,
    status,
    looks: looks === 0 ? null : looks === 1 ? '1 blocked ticket is worth a look.' : `${looks} blocked tickets are worth a look.`,
    latest: newest === undefined ? null : `Last step, ${dayWords}${newest.clock}: ${who === '' ? '' : `${who}: `}${newest.text}`,
  }
}

/**
 * The files a Supervisor board reads beyond the run files: its settings,
 * stats and log files, each Orchestrator's stats file, each started Orchestrator's log, and
 * each epic's tickets' files and stats files.
 */
export function supervisorReads(name: string, files: Record<string, string>, kept: Kept = {}): string[] {
  const s = supervisorRunOf(files[name])
  const launchId = supervisorIdOf(name)
  const runs = s === null ? [] : s.epics.map(epic => epicRun(epic, s.orchestrators[epic], files, kept))

  return [
    supervisorSettingsName(launchId),
    supervisorStatsName(launchId),
    supervisorLogName(launchId),
    ...runs.flatMap(r => [runStatsName(r.launch), ...(r.isQueued ? [] : [runLogName(r.launch)])]),
    ...runs.flatMap(r => r.tickets ?? []).flatMap(id => [`${id}.json`, statsName(id)]),
  ]
}

/** The logs a Supervisor board reads once its tickets' files are in: each blocked ticket's, for what it waits on. */
export function supervisorLogs(name: string, files: Record<string, string>, kept: Kept = {}): string[] {
  return supervisorTickets(name, files, kept)
    .filter(id => parse(files[`${id}.json`])?.stage === 'blocked')
    .map(logName)
}
