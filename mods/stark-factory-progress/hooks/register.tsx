import { atom, read, update } from 'claude-code'
import type { Elements, EngineInterface, Register } from 'claude-code'

import type {
  Cell,
  GitSignal,
  OrchestratorSettings,
  PaneTab,
  PictureShows,
  Row,
  Seg,
  SupervisorMemory,
  SupervisorSettings,
  TicketSettings,
  Tone,
} from '../types'
import { beatFile, callEnded, callStarted, newBeat, seedBeat } from './beat'
import { buildBoard, clockOf, launchIdOf, parse, pickRun, runsOf, settingsName, tabIsLive } from './board'
import { readGit } from './git'
import { githubQuery, parseGithub, prRefOf, repoKey } from './github'
import type { PrRef, RepoAnswer } from './github'
import { logName, runLogName } from './log'
import { drawPane, paletteFor } from './pane'
import { CLOCK_KEY, clockPicture, PROBE_KEY, probePicture, showsOf } from './pictures'
import {
  addCall,
  addPrompt,
  addReview,
  addStats,
  addTime,
  addUsage,
  newStats,
  noteGit,
  noteModel,
  runStatsName,
  statsFile,
  statsName,
  statsOf,
  supervisorStatsName,
} from './stats'
import {
  buildSupervisor,
  isSupervisorName,
  ownSupervisor,
  rememberSupervisor,
  supervisorIdOf,
  supervisorLogs,
  supervisorReads,
  supervisorSettingsName,
  supervisorSettingsOf,
  supervisorTickets,
} from './supervisor'
import { drawSupervisorPane } from './supervisor-pane'
import { buildTicket, epicRunOf, ticketSettingsName, ticketSettingsOf } from './ticket'
import { drawTicketPane } from './ticket-pane'
import { buildView, isRunName, ownRun, startsWorker, ticketOf, worktreeOf } from './view'

// The state contract is in ../README.md.
const POLL_MS = 1000
const GIT_MS = 30_000
const BEAT_MS = 5000
/** A worker's tab writes its heartbeat at least this often, with no call too, so the Orchestrator pane sees the tab is open. */
const ALIVE_MS = 60_000
/**
 * A poll round still running after this long waits on an engine call that never answers: the next poll drops it and starts a new one.
 * A round awaits only quick engine calls (files, state, the session, panes, pictures, `mv` and `rm`); git, gh and ticketctl
 * run beside it. So a sound round ends in milliseconds. With a held keep-alive, the heartbeat gets at most
 * ALIVE_MS + STUCK_MS + POLL_MS old: 81 s, under 90 s.
 */
const STUCK_MS = 20_000
/** How long a command or a press waits on a poll round, each time: its hook has 10 s of its own time, and the wait counts. */
const WAIT_MS = 3000
const PANE = 'orchestrator-board'
const PANE_TITLE = 'Orchestrator'
const TICKET_PANE = 'factory-ticket-board'
const SUPERVISOR_PANE = 'supervisor-board'

const view = atom({ plugin: 'stark-factory-progress', key: 'view' } as const, null, { shape: 'view-2' })
const board = atom({ plugin: 'stark-factory-progress', key: 'board' } as const, null, { shape: 'board-9' })
const tabAtom = atom({ plugin: 'stark-factory-progress', key: 'tab' } as const, 'overview' as PaneTab)
const focusAtom = atom({ plugin: 'stark-factory-progress', key: 'focus' } as const, '')
const ghFocusAtom = atom({ plugin: 'stark-factory-progress', key: 'ghFocus' } as const, '')
const pickAtom = atom({ plugin: 'stark-factory-progress', key: 'pick' } as const, '')
/** True once this tab ran /orchestrator-board: only such a tab shows a run with no `r` press that is not its own. */
const wantedAtom = atom({ plugin: 'stark-factory-progress', key: 'wanted' } as const, false)
/** The epic of this tab's own run, once found: Orchestrator's tab names it after Orchestrator deletes the run file. */
const ownEpicAtom = atom({ plugin: 'stark-factory-progress', key: 'ownEpic' } as const, '')
const doneLastAtom = atom({ plugin: 'stark-factory-progress', key: 'doneLast' } as const, false)
/** The `$.store` key that keeps the pane's doneLast choice across sessions. */
const DONE_LAST = 'doneLast'
/** The panes' Pictures choice: their graphs as pictures, in a terminal. On until the person sets it Off. */
const picturesAtom = atom({ plugin: 'stark-factory-progress', key: 'pictures' } as const, true)
/** The `$.store` key that keeps the pane's Pictures choice across sessions. */
const PICTURES = 'pictures'
/** Whether this terminal shows the pictures, as the probe found. The session's own: a store would carry one terminal's answer to the next. */
const showsAtom = atom({ plugin: 'stark-factory-progress', key: 'shows' } as const, 'unknown' as PictureShows)
const ticketAtom = atom({ plugin: 'stark-factory-progress', key: 'ticket' } as const, null, { shape: 'ticket-8' })
const ticketTabAtom = atom({ plugin: 'stark-factory-progress', key: 'ticketTab' } as const, 'overview' as PaneTab)
const supervisorAtom = atom({ plugin: 'stark-factory-progress', key: 'supervisorBoard' } as const, null, { shape: 'supervisor-4' })
const supervisorTabAtom = atom({ plugin: 'stark-factory-progress', key: 'supervisorTab' } as const, 'overview' as PaneTab)
const supervisorGhFocusAtom = atom({ plugin: 'stark-factory-progress', key: 'supervisorGhFocus' } as const, '')
/** What Supervisor's tab kept of each epic's Orchestrator: an Orchestrator deletes its files at its end, and the board reads these after. */
const supervisorMemoryAtom = atom({ plugin: 'stark-factory-progress', key: 'supervisorMemory' } as const, null, { shape: 'memory-1' })
/** The ticket whose file this worker's tab found, once found: its pane names the ticket's end after the file goes. */
const ownTicketAtom = atom({ plugin: 'stark-factory-progress', key: 'ownTicket' } as const, '')
/** True once the person closed the ticket pane by hand in this session: only /factory-ticket-board opens it again. */
const ticketClosedAtom = atom({ plugin: 'stark-factory-progress', key: 'ticketClosed' } as const, false)

// The pane's run: Orchestrator's tab shows its own; a session that asked for the pane
// with /orchestrator-board shows the most recently active run, or the one `r` picked.
// Orchestrator's tab never counts as asking: once its run file is gone, it shows no run.
let isBoardWanted = false
/** The name of this tab's own run file, once found: a poll that lists it but could not read it is no run's end. */
let ownRunFile = ''
let isPaneOpened = false
// A worker's own tab: its ticket, and whether the ticket pane opened by itself yet.
let ownTicket: string | null = null
let isTicketPaneOpened = false
/** Supervisor's tab: whether its pane opened by itself yet. */
let isSupervisorPaneOpened = false
/** The name of this tab's own Supervisor run file, once found: a poll that lists it but could not read it is no run's end. */
let ownSupervisorFile = ''
/** True once this load found its own Supervisor run file gone: the pane keeps the last board, marked ended. */
let isSupervisorEnded = false
/** What this tab kept of each epic's Orchestrator, as the session's state holds it; undefined until this load reads it. */
let supervisorMemory: SupervisorMemory | null | undefined
/** supervisorMemory as JSON, as this load last wrote it: a poll compares one string, not two. */
let supervisorMemoryKey = ''
/** True while the last poll found this worker tab's own ticket file. */
let isOwnFileFound = false
/** The ownTicket atom's value as this load of the mod last wrote or read it, or null before the first poll. */
let ownTicketFound: string | null = null
let stateDir = ''
let pollNow: () => Promise<void> = async () => {}

// A worker's own tab keeps its heartbeat here; a reload starts it over and
// seeds it from the file this session wrote.
let beat = newBeat()
let isWorker = false
let isSeeded = false
let isDirty = false
let lastFlush = 0
let calls = 0

// Every session counts its stats in memory from its start; a worker's tab and
// Orchestrator's tab write them to their stats file, seeded once from what that file
// held, so a reload or a relaunch keeps the total. A reload starts it over.
let stats = newStats()
let isStatsDirty = false
let lastStatsFlush = 0
/** Each stats file this tab wrote, by the file it lives beside, so each goes once that file does. */
const statsWritten = new Map<string, string>()
let statsSeededFor = ''
/**
 * The last poll's time, for the session's open time; whether the main loop is
 * inside a turn now; and the subagents' turns running now, by turn id, which
 * count as working too (a background agent can run after the main turn ends).
 */
let lastTick = 0
/** True once the probe had an answer in this load: until then, it asks at each poll. */
let isProbed = false
let isTurning = false
const agentTurns = new Set<string>()
/** Each epic's title as ticketctl gave it, and when each epic was last asked: a failed ask is tried again after ASK_AGAIN_MS. */
const epicTitles = new Map<string, string>()
const epicsAsked = new Map<string, number>()
const ASK_AGAIN_MS = 5 * 60_000
/** A ticket id ticketctl knows: never a value that could read as a flag. */
const EPIC_ID = /^[A-Z][A-Z0-9]*-\d+$/

/**
 * Asks ticketctl for an epic's title in the background, and a later poll draws
 * the answer: for an epic that is no ticket of its run (whose own file or
 * run-file title names it). One answer is kept; a failed ask is tried again later.
 */
function askEpicTitle($: EngineInterface, epic: string, now: number) {
  const asked = epicsAsked.get(epic)
  if (!EPIC_ID.test(epic) || epicTitles.has(epic) || (asked !== undefined && now - asked < ASK_AGAIN_MS)) return
  epicsAsked.set(epic, now)
  void $.process
    .run(['ticketctl', 'task', 'show', epic, '--json'], { timeoutMs: 30_000 })
    .then(r => {
      const name = r.exitCode === 0 ? (parse(r.stdout)?.item as Record<string, unknown> | undefined)?.name : undefined
      if (typeof name === 'string' && name !== '') epicTitles.set(epic, name)
    })
    .catch(() => undefined)
}

const gitCache = new Map<string, { at: number; signal: GitSignal | null; isReading: boolean }>()

/**
 * Git's last signal for a worktree. One older than GIT_MS starts a new read in
 * the background, so a slow or hung git never holds the poll: a later poll
 * draws what the read found.
 */
function gitFor($: EngineInterface, dir: string, now: number): GitSignal | null {
  const hit = gitCache.get(dir)
  if (hit === undefined || (!hit.isReading && now - hit.at >= GIT_MS)) {
    gitCache.set(dir, { at: now, signal: hit?.signal ?? null, isReading: true })
    void readGit($, dir)
      .catch(() => null)
      .then(signal => gitCache.set(dir, { at: now, signal, isReading: false }))
  }
  // Drop the worktrees no row has asked for in a while (a finished run's).
  for (const [key, entry] of gitCache) {
    if (!entry.isReading && now - entry.at >= 10 * GIT_MS) gitCache.delete(key)
  }

  return gitCache.get(dir)?.signal ?? null
}

/** The GitHub tab asks each repo once a minute while it is shown, and at once when it opens (if 10 s have passed). */
const GH_MS = 60_000
const GH_OPEN_MS = 10_000
const GH_TIMEOUT_MS = 30_000
/** Each repo's last good answer, its last failure, and its last ask, by `owner/repo`. */
const ghAnswers = new Map<string, RepoAnswer & { asked: number; isReading: boolean }>()
/** Whether the last poll found each pane's GitHub tab shown: a poll that finds one newly shown asks at once. */
let wasGithubShown = false
let wasSupervisorGithubShown = false

/**
 * Ask GitHub, in the background, for each repo of `refs` whose answer is due:
 * one `gh api graphql` call a repo, never two at once for one repo. A failure
 * keeps the last good answer and names itself.
 */
function askGithub($: EngineInterface, refs: readonly PrRef[], now: number, isNewlyShown: boolean): void {
  const byRepo = new Map<string, PrRef[]>()
  for (const ref of refs) byRepo.set(repoKey(ref), [...(byRepo.get(repoKey(ref)) ?? []), ref])
  for (const [key, prs] of byRepo) {
    const was = ghAnswers.get(key)
    const since = was === undefined ? Number.POSITIVE_INFINITY : now - was.asked
    if (was?.isReading === true || since < (isNewlyShown ? GH_OPEN_MS : GH_MS)) continue
    const kept = { at: was?.at ?? null, prs: was?.prs ?? new Map(), error: was?.error ?? null }
    ghAnswers.set(key, { ...kept, asked: now, isReading: true })
    const failed = (why: string) =>
      ghAnswers.set(key, { ...kept, error: `${key}: GitHub did not answer at ${clockOf(now)}: ${why}`, asked: now, isReading: false })
    const first = prs[0]
    if (first === undefined) continue
    const query = githubQuery(first.owner, first.repo, prs.map(p => p.number))
    void $.process
      .run(['gh', 'api', 'graphql', '-f', `query=${query}`], { timeoutMs: GH_TIMEOUT_MS })
      .then(r => {
        // `gh` exits 1 on any GraphQL error, a wrong PR number too, yet still prints the other PRs: keep them.
        const answer = parseGithub(r.stdout)
        const why = r.exitCode === 0 ? null : r.stderr.trim().split('\n')[0] || `gh exited ${r.exitCode}`
        if (answer === null) failed(why ?? 'no answer')
        else {
          const error = why === null ? null : `${key}: GitHub answered at ${clockOf(now)} with an error: ${why}`
          ghAnswers.set(key, { at: now, prs: answer, error, asked: now, isReading: false })
        }
      })
      .catch((err: unknown) => failed(err instanceof Error ? err.message : String(err)))
  }
}

/**
 * Whole JSON, written to a `.tmp` beside it and renamed over it, as the contract asks.
 * A poll round passes `isLive` and a `.tmp` of its own: a round dropped while its write waited
 * renames nothing and removes its `.tmp`, and its late write never lands in a newer round's.
 */
async function writeWhole(
  $: EngineInterface,
  path: string,
  text: string,
  isLive: () => boolean = () => true,
  tmp = `${path}.tmp`,
): Promise<void> {
  await $.fs.write(tmp, text)
  if (!isLive()) {
    await $.process.run(['rm', '-f', tmp]).catch(() => undefined)
    return
  }
  // `run` resolves on any exit code: a rename that failed left the old file in place.
  const moved = await $.process.run(['mv', '-f', tmp, path])
  if (moved.exitCode !== 0) throw new Error(`mv exited ${moved.exitCode}: ${moved.stderr.trim()}`)
}

const paint = (tone: Tone) =>
  tone === 'good' ? 'success' : tone === 'warn' ? 'warning' : tone === 'bad' ? 'error' : 'subtle'

const segColor = (s: Seg) => (s.tone === 'done' ? 'suggestion' : s.tone === 'todo' ? 'subtle' : paint(s.tone))

const cellColor = (c: Cell) =>
  c.kind === 'milestone' ? 'success' : c.kind === 'fail' ? 'error' : c.kind === 'busy' ? 'text' : 'subtle'

/** The plain width of a row's verdict part, so the titles line up. */
const tailWidth = (r: Row) =>
  r.verdict.text.length + (r.failed === null ? 0 : r.failed.length + 3) + (r.diff === null ? 0 : r.diff.length + 3)

/** The Pictures choice's load and its presses, one at a time: a press applies after the load, so the store ends on the value the panes show. */
let picturesWrites: Promise<void> = Promise.resolve()

/** Flips the panes' Pictures choice, and keeps it in the plugin's store, never in a run's or a ticket's settings file. */
function flipPictures($: EngineInterface): Promise<void> {
  picturesWrites = picturesWrites.catch(() => undefined).then(async () => {
    const isOn = await update($, picturesAtom, now => !now)
    try {
      await $.store.set(PICTURES, isOn)
    } catch {
      await $.ui.toast('The choice was not saved.')
    }
  })

  return picturesWrites
}

/** Whether the panes draw pictures: the choice is On, and the probe found no terminal that holds them back. */
const drawsPictures = (on: boolean, shows: PictureShows) => on && (shows === 'shown' || shows === 'unknown')

/**
 * The elements a pane draws with. Only the terminal has an Image. While the
 * Pictures choice is On, the tab bar ends in the probe; the graphs are
 * pictures too, unless the probe found that this terminal holds them back.
 * Every other surface has an Svg, which the Orchestrator pane's Overview draws its
 * graphs with while the choice is On.
 */
async function uiOf($: EngineInterface, e: { surface: string }, els: Pick<Elements['terminal'], 'Box' | 'Text' | 'Button'>) {
  const pictures = await read($, picturesAtom)
  const shows = await read($, showsAtom)
  const Probe = pictures && e.surface === 'terminal' ? (els as Elements['terminal']).Image : undefined
  const Image = drawsPictures(pictures, shows) ? Probe : undefined
  const held = Probe === undefined || Image !== undefined ? undefined : shows === 'none' ? ('none' as const) : ('tmux' as const)
  const Svg = pictures && e.surface !== 'terminal' ? (els as Partial<Elements['desktop']>).Svg : undefined

  return { ui: { Box: els.Box, Text: els.Text, Button: els.Button, P: paletteFor(e.surface), Image, Probe, held, Svg, cells: e.surface === 'terminal' }, pictures }
}

/**
 * A Stats tab's clock ticks each second: while its pane is placed and shows
 * the tab, a blit swaps the clock's picture in place, with no redraw of the pane.
 */
async function tickClock($: EngineInterface, pane: string, tab: PaneTab, started: number | null, now: number): Promise<void> {
  if (started === null || tab !== 'stats' || !drawsPictures(await read($, picturesAtom), await read($, showsAtom))) return
  if (!(await $.ui.panes()).some(p => p.id === pane && p.isPlaced)) return
  void $.ui.blit({ requestId: pane, key: CLOCK_KEY, source: { png: clockPicture(now - started).png } }).catch(() => undefined)
}

/**
 * Asks whether this terminal shows the pictures: a blit to the probe of a
 * placed pane drawn with one. It asks at each poll until it has an answer,
 * then no more: the engine reads the terminal and tmux once, when the session
 * starts. A change of answer redraws the panes, as pictures or as text. The
 * Pictures choice stays as the person set it.
 */
async function probePictures($: EngineInterface, panes: ReadonlySet<string>): Promise<void> {
  if (isProbed || panes.size === 0 || !(await read($, picturesAtom))) return
  for (const pane of await $.ui.panes()) {
    if (!pane.isPlaced || !panes.has(pane.id)) continue
    const answer = await $.ui.blit({ requestId: pane.id, key: PROBE_KEY, source: { png: probePicture().png } }).catch(() => ({ deny: 'failed' }))
    const shows = showsOf(answer)
    if (shows === null) continue
    isProbed = true
    if (shows !== (await read($, showsAtom))) await update($, showsAtom, () => shows)
    return
  }
}

export const register: Register = on => {
  // The first poll of each load always draws: after a reload, the session's
  // state still holds what the last load drew, which may be old.
  let last = ''
  let lastBoard = ''
  let lastTicket = ''
  let lastSupervisor = ''
  // Settings presses apply one at a time, each over the one before it.
  let settingsWrites: Promise<void> = Promise.resolve()
  let ticketWrites: Promise<void> = Promise.resolve()
  let supervisorWrites: Promise<void> = Promise.resolve()
  let doneLastWrites: Promise<void> = Promise.resolve()
  let isPolling = false
  let polling: Promise<void> = Promise.resolve()
  /** The number of the poll's newest round, and when it started: a round whose number is no longer `round` was dropped. */
  let round = 0
  let roundStartedAt = 0
  // A log only grows, and a poll reads it each second: keep its text until its size or time changes.
  const logReads = new Map<string, { stamp: string; text: string }>()
  // The panes this load drew with the probe: only those hold it, and a clock a blit can swap. The desktop app's pane has none.
  const picturePanes = new Set<string>()

  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: 'orchestrator-board',
      description: "Open the Orchestrator board: a calm view of an Orchestrator run's tickets, and the settings Orchestrator reads",
    })
    await $.command.register({
      name: 'factory-ticket-board',
      description: "Open the ticket pane in an Executor's or a Solo agent's tab: its ticket, and the settings its worker reads",
    })
    await $.command.register({
      name: 'supervisor-board',
      description: "Open the Supervisor board in Supervisor's tab: the epics in groups by state, and the settings Supervisor reads",
    })
    // The pane's own choice outlives the session; a store that cannot be read leaves the default.
    // It loads in the background, so no session waits on it, and a press queues behind it.
    doneLastWrites = doneLastWrites.catch(() => undefined).then(async () => {
      const stored = await $.store.get(DONE_LAST).catch(() => undefined)
      if (typeof stored === 'boolean') await update($, doneLastAtom, () => stored)
    })
    picturesWrites = picturesWrites.catch(() => undefined).then(async () => {
      const stored = await $.store.get(PICTURES).catch(() => undefined)
      if (typeof stored === 'boolean') await update($, picturesAtom, () => stored)
    })
    // Podium team panes clear TERM_PROGRAM. Never use a cmux id inherited by Podium.
    const program = (await $.env.get('TERM_PROGRAM').catch(() => undefined))?.trim()
    const team = !program && (await $.env.get('PODIUM_AGENT_TEAMS_TEAM_ID').catch(() => undefined))?.trim()
    const app = program === 'Podium' || team ? 'podium' : 'cmux'
    const id = app === 'podium'
      ? await $.env.get('PODIUM_LEAF_ID').catch(() => undefined)
      : await $.env.get('CMUX_SURFACE_ID').catch(() => undefined)
    const tmux = await $.env.get('TMUX').catch(() => undefined)
    const surface = app === 'cmux' && (tmux || program === 'tmux') ? null : id || null
    // Inside tmux the panes start as text: tmux holds the pictures back unless its passthrough is on, and the probe
    // then finds them. A reload keeps the probe's answer.
    if (tmux) await update($, showsAtom, s => (s === 'unknown' ? 'tmux' : s))
    const home = await $.env.get('HOME')
    if (!home) return next(e)
    const dir = `${home}/.cache/stark-factory`
    stateDir = dir

    const poll = async () => {
      const now = await $.clock.now()
      // A slow round must not overlap the next one and write an older view last.
      // A caller that finds one reading waits for it (`pollNow`, for at most WAIT_MS).
      // A round that ran STUCK_MS waits on a call that never answers: it is dropped and
      // writes nothing more, and a new round starts, so the heartbeat, the stats and the panes go on.
      if (isPolling && now - roundStartedAt < STUCK_MS) return polling
      if (isPolling) {
        // The dropped round may hold a write of the heartbeat or the stats: the new round writes both again.
        isDirty = true
        isStatsDirty = true
        // It may also hold a draw whose key it kept: the new round draws each view again.
        last = ''
        lastBoard = ''
        lastTicket = ''
        lastSupervisor = ''
        supervisorMemoryKey = ''
      }
      const mine = ++round
      roundStartedAt = now
      isPolling = true
      polling = tick(mine).finally(() => {
        if (round === mine) isPolling = false
      })

      return polling
    }
    /**
     * One poll round. A round whose number is no longer `round` was dropped: after each wait it
     * checks `isLive` before it changes the tab's state, a file or a view, so a call that answers
     * late changes nothing that a newer round owns.
     */
    const tick = async (mine: number) => {
      const isLive = () => round === mine
      const now = await $.clock.now()
      if (!isLive()) return
      // The time since the last poll: open, and busy while the main loop is in a turn.
      if (addTime(stats, lastTick === 0 ? 0 : now - lastTick, isTurning || agentTurns.size > 0, now)) isStatsDirty = true
      lastTick = now
      // A listing that failed is no file's end: the Supervisor run ends only on a listing without its file.
      let isListed = true
      const listed = await $.fs.list(dir).catch(() => {
        isListed = false
        return []
      })
      // A log file is JSON Lines (`.jsonl`); every other file is whole JSON.
      const jsons = listed.filter(f => f.kind === 'file' && (f.name.endsWith('.json') || f.name.endsWith('.jsonl')))
      const names = new Set(jsons.map(f => f.name))
      const mtimes = new Map(jsons.map(f => [f.name, f.mtimeMs]))
      const stamps = new Map(jsons.map(f => [f.name, `${f.size}:${f.mtimeMs}`]))
      for (const name of logReads.keys()) if (!names.has(name)) logReads.delete(name)
      const files: Record<string, string> = {}
      const load = async (name: string) => {
        if (!names.has(name)) return
        const isLog = name.endsWith('.jsonl')
        const kept = isLog ? logReads.get(name) : undefined
        if (kept !== undefined && kept.stamp === stamps.get(name)) {
          files[name] = kept.text
          return
        }
        const text = await $.fs.read(`${dir}/${name}`).catch(() => undefined)
        if (typeof text !== 'string') return
        files[name] = text
        if (isLog) logReads.set(name, { stamp: stamps.get(name) ?? '', text })
      }

      // The run files first; then only the files this tab draws, so a
      // directory of old tickets costs a listing, not a read of each.
      const [root, session] = await Promise.all([$.session.root(), $.session.id()])
      await Promise.all([...names].filter(n => isRunName(n) || isSupervisorName(n)).map(load))
      // Supervisor's tab: its run file, found by its session. One listed but not read leaves its pane as it is.
      const supervisorName = ownSupervisor(session, files)
      // What this tab kept of each epic's Orchestrator: read once per load (a reload keeps it in the session's state).
      if (supervisorMemory === undefined) supervisorMemory = await read($, supervisorMemoryAtom)
      const supervisorKept = supervisorName !== null && supervisorMemory?.launchId === supervisorIdOf(supervisorName) ? supervisorMemory.epics : {}
      const isSupervisorUnread = supervisorName === null && ownSupervisorFile !== '' && names.has(ownSupervisorFile) && files[ownSupervisorFile] === undefined
      const run = ownRun(session, files)
      const own = run === null ? ticketOf(root) : null
      // A reload starts the module's own variables over: the session's state
      // says this tab asked with /orchestrator-board. Orchestrator's own board never does.
      if (!isBoardWanted && (await read($, wantedAtom))) isBoardWanted = true
      // Orchestrator's run file, listed but not read (a read that failed), is not the run's end:
      // this poll leaves the pane and the band as they are, and picks no other run.
      const isOwnUnread = run === null && ownRunFile !== '' && names.has(ownRunFile) && files[ownRunFile] === undefined
      // The pane's run, when this tab shows the pane: its tickets and its settings file.
      let pick = await read($, pickAtom)
      const runs = (run !== null || isBoardWanted) && !isOwnUnread ? runsOf(files, mtimes) : []
      const shown = pickRun(runs, session, pick)
      // Outside Orchestrator's own run, the pane stays on the run it chose until `r` or
      // that run's end: which run is most active changes as other runs' files do.
      if (shown !== undefined && shown.session !== session && shown.launchId !== pick && isLive()) {
        pick = shown.launchId
        await update($, pickAtom, () => shown.launchId)
      }
      // The epic of the pane's run, and of a worker's epic run, when it is no ticket of its run.
      if (shown !== undefined && !shown.tickets.includes(shown.epic)) askEpicTitle($, shown.epic, now)
      const epicRun = own === null ? undefined : epicRunOf(own, files, mtimes)
      if (epicRun !== undefined && !epicRun.tickets.includes(epicRun.epic)) askEpicTitle($, epicRun.epic, now)
      const wanted = [
        ...new Set([...(run !== null ? run.tickets : own === null ? [] : [own]), ...(shown?.tickets ?? [])]),
      ]
      // This tab's stats file: a worker's ticket's, or Orchestrator's run's.
      const statsAnchor =
        own !== null
          ? { base: `${own}.json`, name: statsName(own) }
          : run !== null
            ? { base: run.name, name: runStatsName(launchIdOf(run.name)) }
            : supervisorName !== null
              ? { base: supervisorName, name: supervisorStatsName(supervisorIdOf(supervisorName)) }
              : null
      const reads = new Set([
        ...wanted.flatMap(id => [`${id}.json`, `${id}.beat.json`, logName(id), statsName(id)]),
        ...(shown === undefined ? [] : [settingsName(shown.launchId), runLogName(shown.launchId), runStatsName(shown.launchId)]),
        ...(own === null ? [] : [ticketSettingsName(own)]),
        // An epic that is a ticket of its own run takes its title from its own file, as the Orchestrator pane's does.
        ...(epicRun !== undefined && epicRun.tickets.includes(epicRun.epic) ? [`${epicRun.epic}.json`] : []),
        ...(statsAnchor === null ? [] : [statsAnchor.name]),
        ...(supervisorName === null ? [] : supervisorReads(supervisorName, files, supervisorKept)),
      ])
      // This tab's own stats file is read once, for the seed: its counts are in memory after that.
      reads.delete(statsSeededFor)
      await Promise.all([...reads].map(load))
      // Then the logs of the Supervisor board's blocked tickets: their last line says what each waits on.
      if (supervisorName !== null) await Promise.all(supervisorLogs(supervisorName, files, supervisorKept).map(load))
      // A round dropped while it read writes nothing, not even the tab's own state: a newer round read the files after it.
      if (!isLive()) return
      if (supervisorName !== null) {
        ownSupervisorFile = supervisorName
        isSupervisorEnded = false
      }
      isWorker = own !== null
      ownTicket = own
      if (run !== null) {
        ownRunFile = run.name
        if (run.epic !== (await read($, ownEpicAtom)) && isLive()) await update($, ownEpicAtom, () => run.epic)
      }
      // Keep what each epic's Orchestrator files say while they exist: the Orchestrator deletes them at its end.
      if (supervisorName !== null && isLive()) {
        const remembered = rememberSupervisor(supervisorName, files, supervisorMemory)
        const key = JSON.stringify(remembered)
        if (key !== supervisorMemoryKey) {
          supervisorMemory = remembered
          supervisorMemoryKey = key
          await update($, supervisorMemoryAtom, () => remembered)
        }
      }
      // A worker's ticket file, listed but not read (a read that failed), is not the ticket's end:
      // this poll leaves the ticket pane, the band and the heartbeat as they are.
      const isTicketUnread = own !== null && names.has(`${own}.json`) && files[`${own}.json`] === undefined
      // The ticket this tab found keeps its end on the pane, but only while the tab stays in that ticket's
      // worktree: a session that moved to another one names no ticket's end until it finds that ticket's file.
      // The session's state is read once per load of the mod (a reload keeps it there), then kept in memory.
      const found = ownTicketFound ?? (await read($, ownTicketAtom))
      if (!isLive()) return
      const isFound = own !== null && files[`${own}.json`] !== undefined
      isOwnFileFound = isFound
      const nowFound = isFound ? own : own === found ? found : ''
      if (nowFound !== found) await update($, ownTicketAtom, () => nowFound)
      if (!isLive()) return
      ownTicketFound = nowFound

      // A worker's own tab writes its heartbeat while its ticket's file
      // exists, draws its own row from memory, and removes the heartbeat
      // once the file is gone (a Solo agent deletes it at stand-down).
      if (own !== null && isLive()) {
        const name = `${own}.beat.json`
        if (!isSeeded) {
          isSeeded = true
          seedBeat(beat, files[name], session)
        }
        if (files[`${own}.json`] !== undefined) {
          // A keep-alive never takes the heartbeat from another session whose tab lives (a second session in the worktree).
          const onDisk = parse(files[name])
          const isMine = onDisk === null || onDisk.session === session || !tabIsLive(onDisk, now)
          const text = JSON.stringify(beatFile(beat, own, session, now, surface, app))
          files[name] = text
          // A call's change at most every BEAT_MS; with no call, a keep-alive every ALIVE_MS (the first poll's at once).
          if ((isDirty && now - lastFlush >= BEAT_MS) || (isMine && now - lastFlush >= ALIVE_MS)) {
            isDirty = false
            lastFlush = now
            await writeWhole($, `${dir}/${name}`, text, isLive, `${dir}/${name}.${mine}.tmp`).catch(() => undefined)
          }
        } else if (names.has(name) && !isTicketUnread) {
          await $.process.run(['rm', '-f', `${dir}/${name}`]).catch(() => undefined)
        }
      }

      // Git only for a ticket whose file is listed here: a tab in a worktree named for a ticket of
      // another tool (a stark-ops Minion's `STARK-n`) has no file here, and reads no git.
      const git: Record<string, GitSignal | null> = {}
      for (const id of wanted) {
        const worktree = names.has(`${id}.json`) ? worktreeOf(id, files[`${id}.json`], root) : null
        git[id] = worktree === null ? null : gitFor($, worktree, now)
      }

      // This tab's stats file, written as the heartbeat is: while the file it
      // lives beside exists, at most once every BEAT_MS, and removed with it.
      // Orchestrator's tab outlives its run file, and then no longer knows its run: so
      // each stats file it wrote is kept in mind until it goes.
      if (!isLive()) return
      for (const [name, base] of statsWritten) {
        if (names.has(base)) continue
        if (names.has(name)) await $.process.run(['rm', '-f', `${dir}/${name}`]).catch(() => undefined)
        else statsWritten.delete(name)
      }
      if (statsAnchor !== null && isLive()) {
        const { base, name } = statsAnchor
        // A stats file listed but not read this poll waits for the next: a seed without it would overwrite its total.
        const isUnread = statsSeededFor !== name && names.has(name) && files[name] === undefined
        if (names.has(base) && !isUnread) {
          statsWritten.set(name, base)
          if (statsSeededFor !== name) {
            // A new run in the same tab starts its counts over: the last run's are its own file's.
            if (statsSeededFor !== '') stats = { ...newStats(), model: stats.model, effort: stats.effort }
            statsSeededFor = name
            const kept = statsOf(files[name])
            if (kept !== null) stats = addStats(kept, stats)
            isStatsDirty = true
          }
          // A worker keeps its last git signal, so its lines and commits outlive its worktree.
          if (own !== null && noteGit(stats, git[own] ?? null)) isStatsDirty = true
          const text = JSON.stringify(statsFile(stats, session, now))
          files[name] = text
          if (isStatsDirty && now - lastStatsFlush >= BEAT_MS) {
            isStatsDirty = false
            lastStatsFlush = now
            await writeWhole($, `${dir}/${name}`, text, isLive, `${dir}/${name}.${mine}.tmp`).catch(() => {
              isStatsDirty = true
            })
          }
        } else if (!names.has(base) && names.has(name) && !statsWritten.has(name)) {
          // One an earlier load of the mod wrote, whose file is gone (a Solo agent deletes its ticket's at stand-down).
          await $.process.run(['rm', '-f', `${dir}/${name}`]).catch(() => undefined)
        }
      }

      // A round dropped while it wrote draws nothing: the newer round draws.
      if (!isLive()) return
      // Supervisor's tab opens its pane once, the first time its run file is found, and draws its epics.
      if (supervisorName !== null && !isSupervisorPaneOpened) {
        isSupervisorPaneOpened = true
        void $.ui.open({ id: SUPERVISOR_PANE, title: 'Supervisor' }).catch(() => undefined)
      }
      // Orchestrator's tab opens the pane once, the first time its run is found.
      if (run !== null && !isPaneOpened) {
        isPaneOpened = true
        void $.ui.open({ id: PANE, title: PANE_TITLE }).catch(() => undefined)
      }

      // A GitHub tab asks GitHub only while its pane is placed and shows it: a closed pane asks nothing.
      // One ask serves both panes, so a repo's answer holds the PRs of each.
      const isGithubShown =
        shown !== undefined &&
        (await read($, tabAtom)) === 'github' &&
        (await $.ui.panes()).some(p => p.id === PANE && p.isPlaced)
      const isSupervisorGithubShown =
        supervisorName !== null &&
        (await read($, supervisorTabAtom)) === 'github' &&
        (await $.ui.panes()).some(p => p.id === SUPERVISOR_PANE && p.isPlaced)
      // A round dropped while it asked for the panes asks and draws nothing: each draw below checks again after each wait.
      if (!isLive()) return
      if (isGithubShown || isSupervisorGithubShown) {
        const ids = new Set([
          ...(isGithubShown ? shown.tickets : []),
          ...(isSupervisorGithubShown && supervisorName !== null ? supervisorTickets(supervisorName, files, supervisorKept) : []),
        ])
        const refs = [...ids].flatMap(id => {
          const ref = prRefOf(parse(files[`${id}.json`])?.pr)
          return ref === null ? [] : [ref]
        })
        askGithub($, refs, now, (isGithubShown && !wasGithubShown) || (isSupervisorGithubShown && !wasSupervisorGithubShown))
      }
      wasGithubShown = isGithubShown
      wasSupervisorGithubShown = isSupervisorGithubShown

      // Supervisor deleted its run file at its end: the pane keeps the last board, marked ended, and draws no more.
      const isSupervisorGone = isListed && supervisorName === null && ownSupervisorFile !== '' && !names.has(ownSupervisorFile)
      if (isSupervisorGone) {
        if (!isSupervisorEnded) {
          isSupervisorEnded = true
          lastSupervisor = ''
          await update($, supervisorAtom, b => (b === null || b.endedAt !== null ? b : { ...b, endedAt: now }))
          // The ended board keeps its counts; what was kept of each Orchestrator is no later run's, even one with this launch id.
          supervisorMemory = null
          supervisorMemoryKey = 'null'
          await update($, supervisorMemoryAtom, () => null)
        }
      } else {
        const shownSupervisor = supervisorName === null ? null : buildSupervisor(supervisorName, files, epicTitles, now, ghAnswers, supervisorMemory ?? null)
        for (const r of shownSupervisor?.rows ?? []) if (r.title === null) askEpicTitle($, r.epic, now)
        const supervisorKey = shownSupervisor === null ? 'null' : JSON.stringify([{ ...shownSupervisor, readAt: 0 }, Math.floor(now / 60_000)])
        // A listing that failed leaves the board as it is, as a run file it could not read does.
        if (supervisorKey !== lastSupervisor && !isSupervisorUnread && isListed && isLive()) {
          lastSupervisor = supervisorKey
          // A tab with no run of its own keeps an ended board, in this load and after a reload.
          await update($, supervisorAtom, b => (shownSupervisor === null && b !== null && b.endedAt !== null ? b : shownSupervisor))
        }
        if (shownSupervisor !== null && picturePanes.has(SUPERVISOR_PANE)) await tickClock($, SUPERVISOR_PANE, await read($, supervisorTabAtom), shownSupervisor.started, now)
      }

      // No run to show (Orchestrator deleted its run file at the end) clears the
      // pane, so it never keeps drawing a finished run as live.
      const shownBoard = shown === undefined ? null : buildBoard(session, pick, now, files, mtimes, git, epicTitles, ghAnswers)
      // Draw again when a file changed, or once a minute for the times.
      const boardKey =
        shownBoard === null ? 'null' : JSON.stringify([{ ...shownBoard, readAt: 0 }, Math.floor(now / 60_000)])
      if (boardKey !== lastBoard && !isOwnUnread && isLive()) {
        lastBoard = boardKey
        await update($, board, () => shownBoard)
      }
      if (shownBoard !== null && picturePanes.has(PANE)) await tickClock($, PANE, await read($, tabAtom), shownBoard.started, now)

      // A worker's tab opens the ticket pane once, the first time its ticket's file is found, unless the
      // person closed it. The engine counts this open as the mod's own: it waits below 144 columns.
      // The close is read once, not each second while it holds.
      if (own !== null && files[`${own}.json`] !== undefined && !isTicketPaneOpened) {
        isTicketPaneOpened = true
        if (!(await read($, ticketClosedAtom))) void $.ui.open({ id: TICKET_PANE, title: own }).catch(() => undefined)
      }
      const shownTicket = own === null ? null : buildTicket(own, now, files, mtimes, git[own] ?? null, epicTitles)
      const ticketKey =
        shownTicket === null ? 'null' : JSON.stringify([{ ...shownTicket, readAt: 0 }, Math.floor(now / 60_000)])
      if (ticketKey !== lastTicket && !isTicketUnread && isLive()) {
        lastTicket = ticketKey
        await update($, ticketAtom, () => shownTicket)
      }
      if (shownTicket !== null && picturePanes.has(TICKET_PANE)) await tickClock($, TICKET_PANE, await read($, ticketTabAtom), shownTicket.started, now)
      await probePictures($, picturePanes)

      const fresh = buildView(root, session, now, files, git)
      const key = JSON.stringify(fresh)
      if (key === last || isOwnUnread || isTicketUnread || !isLive()) return
      last = key
      await update($, view, () => fresh)
    }
    // A command or a press waits for a poll already reading, which may have read
    // before its write, then polls again. Each wait ends after WAIT_MS: the engine stops a
    // hook after 10 s of its own time, and a wait on a held round counts, so the hook goes on
    // with what the tab knows, and the poll drops that round later.
    pollNow = async () => {
      await Promise.race([polling.catch(() => undefined), $.clock.sleep(WAIT_MS)])
      await Promise.race([poll(), $.clock.sleep(WAIT_MS)])
    }
    // The engine calls the poll each POLL_MS whether the last round settled or not: a round that
    // never settles does not stop the timer, and the next poll past STUCK_MS drops it.
    $.clock.every(POLL_MS, poll)

    return next(e)
  })

  on('command.run', { command: 'orchestrator-board' }, async $ => {
    isBoardWanted = true
    await update($, wantedAtom, () => true)
    await pollNow()
    const opened = await $.ui.open({ id: PANE, title: PANE_TITLE, focus: true, closeOnEscape: true })

    return { text: opened.isPlaced ? 'The Orchestrator board is open.' : `The Orchestrator board waits: ${opened.reason}.` }
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const { ui, pictures } = await uiOf($, e, $.ui.resolve(e))
    if (ui.Probe !== undefined) picturePanes.add(PANE)
    const { Box, Text, Button } = ui
    const shown = await read($, board)

    return drawPane(ui, Math.max(e.props.bodyColumns, 40), {
      board: shown,
      ended: await read($, ownEpicAtom),
      tab: await read($, tabAtom),
      focus: await read($, focusAtom),
      setTab: tab => update($, tabAtom, () => tab),
      setFocus: id => update($, focusAtom, () => id),
      ghFocus: await read($, ghFocusAtom),
      setGhFocus: id => update($, ghFocusAtom, () => id),
      pictures,
      now: lastTick,
      flipPictures: () => flipPictures($),
      doneLast: await read($, doneLastAtom),
      // The pane's own choice, kept in the plugin's store, never in the run's settings file: Orchestrator does not read it.
      // Presses apply one at a time, after the load, so the store ends on the value the pane shows.
      flipDoneLast: () => {
        doneLastWrites = doneLastWrites.catch(() => undefined).then(async () => {
          const isLast = await update($, doneLastAtom, now => !now)
          try {
            await $.store.set(DONE_LAST, isLast)
          } catch {
            await $.ui.toast('The choice was not saved.')
          }
        })

        return doneLastWrites
      },
      pick: async launchId => {
        await update($, pickAtom, () => launchId)
        await pollNow()
      },
      // Use the worker's app even when the board runs in the other one.
      openTab: async id => {
        const tab = (await read($, board))?.rows.find(r => r.id === id)?.tab ?? null
        if (tab === null) {
          await $.ui.toast(`The tab of ${id} is not open.`)
          return
        }
        const transport = tab.app === 'podium' ? 'podium' : 'cli'
        const run = (args: string[]) =>
          $.process.run(['/usr/bin/env', `MUXCTL_TRANSPORT=${transport}`, ...args], { timeoutMs: 10_000 })
            .catch((err: unknown) => ({ exitCode: 127, stdout: '', stderr: err instanceof Error ? err.message : String(err) }))
        let focused = await run(['muxctl', 'focus', tab.surface, '--json'])
        // env returns 127 for a missing command. Only old cmux installs can use hermod.
        if (focused.exitCode === 127 && tab.app === 'cmux') {
          const fallback = await run(['HERMOD_TRANSPORT=cli', 'hermod', 'focus', tab.surface])
          if (fallback.exitCode !== 127) focused = fallback
        }
        if (focused.exitCode !== 0) {
          const error = parse(focused.stdout)?.error
          const why = (typeof error === 'string' ? error : focused.stderr).trim().split('\n')[0] ?? ''
          await $.ui.toast(`The tab of ${id} did not come to the front${why === '' ? '.' : `: ${why}`}`)
        }
      },
      // The whole settings, written as one file, as the contract asks; Orchestrator reads it before each launch.
      // Each press reads the board as it is now, not as this render saw it, so quick presses all count,
      // and writes only to the run the operator saw.
      set: (change: (s: OrchestratorSettings) => Partial<OrchestratorSettings>) => {
        const seen = shown?.launchId
        settingsWrites = settingsWrites.catch(() => undefined).then(async () => {
          const current = await read($, board)
          if (current === null || stateDir === '') return
          if (current.launchId !== seen) {
            await $.ui.toast('The board moved to another run. Press again.')
            return
          }
          const settings: OrchestratorSettings = { ...current.settings, ...change(current.settings) }
          try {
            await writeWhole($, `${stateDir}/${settingsName(current.launchId)}`, `${JSON.stringify(settings, null, 2)}\n`)
          } catch {
            await $.ui.toast('The settings were not saved.')
            return
          }
          await update($, board, b => (b !== null && b.launchId === current.launchId ? { ...b, settings } : b))
          await pollNow()
        })

        return settingsWrites
      },
    })
  })

  on('command.run', { command: 'factory-ticket-board' }, async $ => {
    await pollNow()
    if (ownTicket === null) {
      return { text: "This tab has no ticket: /factory-ticket-board opens in an Executor's or a Solo agent's tab, whose worktree is named for its ticket." }
    }
    await update($, ticketClosedAtom, () => false)
    const opened = await $.ui.open({ id: TICKET_PANE, title: ownTicket, focus: true, closeOnEscape: true })

    return { text: opened.isPlaced ? `The ticket pane for ${ownTicket} is open.` : `The ticket pane waits: ${opened.reason}.` }
  })

  on('ui.render', { component: 'Pane', requestId: TICKET_PANE }, async ($, e) => {
    const { ui, pictures } = await uiOf($, e, $.ui.resolve(e))
    if (ui.Probe !== undefined) picturePanes.add(TICKET_PANE)
    const shown = await read($, ticketAtom)

    return drawTicketPane(ui, Math.max(e.props.bodyColumns, 40), {
      pictures,
      flipPictures: () => flipPictures($),
      now: lastTick,
      ticket: shown,
      ended: await read($, ownTicketAtom),
      tab: await read($, ticketTabAtom),
      setTab: tab => update($, ticketTabAtom, () => tab),
      // The whole settings, written as one file, as the contract asks; the worker reads it at three
      // steps of the spine. Each press reads the file as it is now, after the presses before it.
      set: (change: (s: TicketSettings) => Partial<TicketSettings>) => {
        const id = shown?.id
        ticketWrites = ticketWrites.catch(() => undefined).then(async () => {
          if (id === undefined || stateDir === '') return
          const path = `${stateDir}/${ticketSettingsName(id)}`
          const before = ticketSettingsOf(await $.fs.read(path).catch(() => undefined))
          const settings: TicketSettings = { ...before, ...change(before) }
          try {
            await writeWhole($, path, `${JSON.stringify(settings, null, 2)}\n`)
          } catch {
            await $.ui.toast('The settings were not saved.')
            return
          }
          await update($, ticketAtom, t => (t !== null && t.id === id ? { ...t, settings } : t))
          await pollNow()
        })

        return ticketWrites
      },
    })
  })

  on('command.run', { command: 'supervisor-board' }, async $ => {
    await pollNow()
    if ((await read($, supervisorAtom)) === null) {
      return { text: "This tab has no Supervisor run: /supervisor-board opens in Supervisor's own tab, once its supervisor file is written." }
    }
    const opened = await $.ui.open({ id: SUPERVISOR_PANE, title: 'Supervisor', focus: true, closeOnEscape: true })

    return { text: opened.isPlaced ? 'The Supervisor board is open.' : `The Supervisor board waits: ${opened.reason}.` }
  })

  on('ui.render', { component: 'Pane', requestId: SUPERVISOR_PANE }, async ($, e) => {
    const { ui, pictures } = await uiOf($, e, $.ui.resolve(e))
    if (ui.Probe !== undefined) picturePanes.add(SUPERVISOR_PANE)
    const shown = await read($, supervisorAtom)

    return drawSupervisorPane(ui, Math.max(e.props.bodyColumns, 40), {
      pictures,
      flipPictures: () => flipPictures($),
      now: lastTick,
      board: shown,
      tab: await read($, supervisorTabAtom),
      setTab: tab => update($, supervisorTabAtom, () => tab),
      ghFocus: await read($, supervisorGhFocusAtom),
      setGhFocus: id => update($, supervisorGhFocusAtom, () => id),
      // The whole settings, written as one file. Each press reads the file as it is now, after the presses before it,
      // and writes only to the run the operator saw.
      set: (change: (s: SupervisorSettings) => Partial<SupervisorSettings>) => {
        const seen = shown?.launchId
        supervisorWrites = supervisorWrites.catch(() => undefined).then(async () => {
          const current = await read($, supervisorAtom)
          // An ended run has no settings file left to write: Supervisor reads none.
          if (current === null || current.endedAt !== null || stateDir === '') return
          if (current.launchId !== seen) {
            await $.ui.toast('The board moved to another run. Press again.')
            return
          }
          const path = `${stateDir}/${supervisorSettingsName(current.launchId)}`
          const before = supervisorSettingsOf({ settings: current.settings }, await $.fs.read(path).catch(() => undefined))
          const settings: SupervisorSettings = { ...before, ...change(before) }
          try {
            await writeWhole($, path, `${JSON.stringify(settings, null, 2)}\n`)
          } catch {
            await $.ui.toast('The settings were not saved.')
            return
          }
          await update($, supervisorAtom, b => (b !== null && b.launchId === current.launchId ? { ...b, settings } : b))
          await pollNow()
        })

        return supervisorWrites
      },
    })
  })

  // Each tool call, subagents' included: it counts in the stats of every
  // session, and its start and end make the heartbeat in a worker's own tab.
  on('tool.call', async ($, e, next) => {
    const isBeat = isWorker
    calls += 1
    const key = e.tool_use_id ?? `call-${calls}`
    if (isBeat) {
      callStarted(beat, key, e.tool, await $.clock.now())
      isDirty = true
    }
    let isFailed = true
    try {
      const result = await next(e)
      // A deny (a guard or a refused permission) is a failed call too.
      isFailed = result.isError === true || result.deny !== undefined

      return result
    } finally {
      const now = await $.clock.now()
      const call = {
        tool: e.tool,
        command: e.tool === 'Bash' ? e.command : undefined,
        skill: e.tool === 'Skill' ? e.skill : undefined,
        hasMessage: e.tool === 'SendMessage' && typeof e.message === 'string' && e.message !== '',
      }
      addCall(stats, call, isFailed, now)
      isStatsDirty = true
      if (isBeat) {
        callEnded(beat, key, isFailed, now)
        // The end changes the file too (`running`, the counts): a flush that
        // ran while the call ran must not be the last one.
        isDirty = true
      }
    }
  })

  // The session's working time: while the main loop or a subagent is inside a turn, counted once however many run.
  on('turn.start', async ($, e, next) => {
    if (e.agentId === undefined) isTurning = true
    else agentTurns.add(e.turnId)

    return next(e)
  })
  on('turn.complete', async ($, e, next) => {
    if (e.agentId === undefined) isTurning = false
    else agentTurns.delete(e.turnId)

    return next(e)
  })

  // Each model request, the main loop's and its subagents': its tokens, and
  // the main loop's model and effort. A request cut off before its response
  // counts nothing.
  on('turn.step', async function* ($, e, next) {
    if (e.agentId === undefined) noteModel(stats, e.model, e.effort)
    const response = yield* next(e)
    addUsage(stats, response.usage, await $.clock.now())
    isStatsDirty = true

    return response
  })

  // The person's own close of the ticket pane holds for the session, once the
  // pane is gone: a hook beneath that keeps it open leaves no close.
  on('ui.close', async ($, e, next) => {
    const closed = await next(e)
    if (e.id === TICKET_PANE && e.origin.kind === 'person' && !(await $.ui.panes()).some(p => p.id === TICKET_PANE)) {
      await update($, ticketClosedAtom, () => true)
    }

    return closed
  })

  on('prompt.submit', async ($, e, next) => {
    // A worker's tab opens its ticket pane here, once the prompt entered: the
    // engine places an open from this hook at any width when the person entered
    // the prompt, and a launch's first prompt counts. The poll's own open waits
    // below 144 columns. The prompt that starts the worker opens the pane before
    // the ticket's file exists; a later prompt opens it once the poll found that file.
    // Orchestrator's tab, whose worktree is named for its epic, is no worker's tab, whatever its prompt.
    const own = ownRunFile === '' ? ticketOf(await $.session.root()) : null
    const isWorkerTab = own !== null && (startsWorker(e.text, e.command) || (own === ownTicket && isOwnFileFound))

    // Each prompt that entered, by where it came from: the operator, another
    // session, or neither. A dropped prompt starts no worker and opens no pane.
    const entered = await next(e)
    if (entered.drop !== undefined) return entered
    addPrompt(stats, e.origin.kind, e.isMeta === true, await $.clock.now())
    isStatsDirty = true

    if (isWorkerTab && !(await read($, ticketClosedAtom))) {
      const isPlaced = (await $.ui.panes()).some(p => p.id === TICKET_PANE && p.isPlaced)
      if (!isPlaced) {
        isTicketPaneOpened = true
        await $.ui.open({ id: TICKET_PANE, title: own }).catch(() => undefined)
      }
    }

    return entered
  })

  // A review round the operator typed: /code-review. (`skill.prompt` would
  // see both forms, but a built-in plugin above the mod passes it on past
  // this tier; the model's own run is a Skill tool call, counted in addCall.)
  on('command.run', { command: 'code-review' }, async ($, e, next) => {
    const ran = await next(e)
    addReview(stats, await $.clock.now())
    isStatsDirty = true

    return ran
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    const current = await read($, view)
    if (e.props.hasSurvey || current === null || current.rows.length === 0) {
      return next(e)
    }

    const { Box, Text } = $.ui.resolve(e)
    // Orchestrator's tab: the pane holds the run. One line stands in while the pane is not placed.
    if (current.heading !== null) {
      const isPlaced = (await $.ui.panes()).some(p => p.id === PANE && p.isPlaced)
      if (isPlaced) return next(e)
      // The pane may show another run (`r`); this line is always this tab's own.
      const shown = await read($, board)
      // Done counts both endings, as the pane does: shipped, and merged into the run's branch to wait on the ship.
      const closed = current.rows.filter(r => r.verdict.word === 'done').length
      const epic = shown?.isOwn === true ? shown.epic : (current.heading.split(' · ')[1] ?? '')

      return (
        <Text wrap="truncate-end">
          <Text bold>{`Orchestrator · ${epic}`}</Text>
          <Text dimColor>{` · ${closed} of ${current.rows.length} done · /orchestrator-board opens the board`}</Text>
        </Text>
      )
    }
    // A worker's tab: the ticket pane holds the ticket. Its one row stands in while the pane is not placed.
    if ((await $.ui.panes()).some(p => p.id === TICKET_PANE && p.isPlaced)) return next(e)
    const width = Math.max(...current.rows.map(tailWidth)) + 2
    const idWidth = Math.max(...current.rows.map(r => r.id.length)) + 1
    const inStageWidth = Math.max(6, ...current.rows.map(r => r.inStage.length))

    // A worker's tab: its one row, with no heading and no legend.
    return (
      <Box flexDirection="column">
        {current.rows.map(r => (
          <Text key={r.id} wrap="truncate-end">
            {r.id.padEnd(idWidth)}
            {r.track.map((s, i) => (
              <Text key={`t${i}`} color={segColor(s)}>
                {s.ch}
              </Text>
            ))}
            {' '}
            {r.stage.padEnd(7)}
            {r.inStage.padStart(inStageWidth)}
            {'  '}
            {r.cells.map((c, i) => (
              <Text key={`c${i}`} color={cellColor(c)}>
                {c.ch}
              </Text>
            ))}
            {'  '}
            <Text color={paint(r.verdict.tone)}>{r.verdict.text}</Text>
            {r.failed === null ? null : <Text color="error">{` · ${r.failed}`}</Text>}
            {r.diff === null ? null : <Text dimColor>{` · ${r.diff}`}</Text>}
            {' '.repeat(Math.max(1, width - tailWidth(r)))}
            <Text dimColor>{r.title}</Text>
          </Text>
        ))}
      </Box>
    )
  })
}
