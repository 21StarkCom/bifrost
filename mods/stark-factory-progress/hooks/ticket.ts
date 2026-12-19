import type { GitSignal, Stage, TicketBoard, TicketSettings } from '../types'
import { beatFields } from './beat'
import { calm, callsOf, epicTitleOf, nameOf, parse, runsOf, startOf } from './board'
import type { RunEntry } from './board'
import { buildLog, logName } from './log'
import { statsName, ticketStats } from './stats'
import { holdOf, hourOf, row } from './view'

// What the ticket pane draws (ticket-pane.tsx), from the contract's files
// (../README.md): a worker's own ticket, read as the Orchestrator pane reads a row, and
// the settings its worker reads. Pure: the poller reads the disk. Counts and
// elapsed times only, never a forecast.

export const ticketSettingsName = (id: string) => `${id}.settings.json`

/**
 * The settings the worker reads before its review, its merge and its release.
 * A field that is absent or of the wrong type takes its default.
 */
export function ticketSettingsOf(text: string | undefined): TicketSettings {
  const s = parse(text)

  return {
    mergeOnGreen: typeof s?.mergeOnGreen === 'boolean' ? s.mergeOnGreen : true,
    reviewDepth: s?.reviewDepth === 'deep' ? 'deep' : 'by-change',
    release: s?.release === 'stop' ? 'stop' : 'run',
  }
}

/** The next spine step at each stage; a closed ticket has none. */
const NEXT: Record<Stage, string | null> = {
  ticket: 'Open the PR.',
  pr: 'Review the PR.',
  review: 'Merge the PR.',
  merged: 'Release, or close the ticket.',
  blocked: 'Wait for the block to clear.',
  closed: null,
}

/**
 * The epic run that lists `id`, or undefined. Only an epic's run (launched
 * under the epic's own id) names a parent. A `--tickets` run (launched as
 * `ORCHESTRATOR-n`) writes its first ticket as `epic`, which is no parent of the
 * others; and no ticket is part of itself.
 */
export function epicRunOf(id: string, files: Record<string, string>, mtimes: ReadonlyMap<string, number>): RunEntry | undefined {
  return runsOf(files, mtimes).find(run => run.tickets.includes(id) && run.epic === run.launchId && run.epic !== id)
}

/** The Overview's answers to its two questions, in plain words. */
export type TicketSummary = {
  /** What the worker works on: the ticket's name, else its id. */
  work: string
  /** Under it: the id when a name stands above, with the repo, then the slice; '' with none of them. */
  where: string
  /** The epic the ticket is part of, with its title once one is known; null with no epic. */
  epic: string | null
  /** Where the ticket is: its step, then its state and how long, a sentence each. */
  status: string
  /** That it is worth a look, with the reason when the status does not say it; null when nothing needs the person. */
  look: string | null
  /** The next spine step, as a sentence; null once the ticket is closed. */
  next: string | null
  /** The newest step of the ticket's log, after its local time; null with no step yet. */
  latest: string | null
}

/** The step a ticket is at, by its station: before the PR, the PR open, in review, merged. */
const STEPS = ['The ticket has no PR yet.', 'The PR is open.', 'The PR is in review.', 'The PR is merged.'] as const

const capital = (words: string) => words.charAt(0).toUpperCase() + words.slice(1)

/** A state's own sentence after the step's: how long the ticket has been there, or what its state says. Null with nothing to add. */
function stateWords(t: Pick<TicketBoard, 'state' | 'status' | 'attention'>): string | null {
  const here = (time: string) => (time === '' ? null : `It has been at this step for ${time}.`)
  switch (t.state) {
    case 'todo':
    case 'shipped':
      return null
    case 'done':
      return "It waits on its repo's ship."
    case 'blocked':
      return t.status === '' ? 'It is blocked.' : `It has been blocked for ${t.status}.`
    case 'held': {
      // A held ticket's words are its hold, then its time in the step when the file has one: `merge · 12m`.
      const [hold = '', time = ''] = t.status.split(' · ')
      const held = `Your settings hold the ${hold}.`
      const since = here(time)

      return since === null ? held : `${held} ${since}`
    }
    case 'running':
      // The pane's own reason names the tool: `one Bash call has run for 20m`.
      return `${capital(t.attention ?? `one call has run for ${t.status}`)}.`
    case 'quiet':
      return t.status === '' ? 'Its worker is quiet.' : `Its worker has made no tool call for ${t.status}.`
    case 'slow':
      return t.status === '' ? 'It is slow.' : `It has had no stage change or commit for ${t.status}.`
    default:
      return here(t.status)
  }
}

/** The states whose own sentence already says why the ticket is worth a look. */
const SAYS_WHY: ReadonlySet<TicketBoard['state']> = new Set(['blocked', 'held', 'running', 'quiet'])

/**
 * The answers the ticket pane's Overview opens with on every surface: what
 * the worker works on, and what happens now. From the words the pane
 * already reads: a step, a state and elapsed times, never a forecast.
 */
export function ticketSummaryOf(
  t: Pick<TicketBoard, 'id' | 'name' | 'repo' | 'slice' | 'epic' | 'epicTitle' | 'at' | 'state' | 'status' | 'attention' | 'next' | 'log'>,
): TicketSummary {
  // A blocked ticket's file keeps no stage history: it says only whether the ticket has a PR, never that PR's state.
  const step =
    t.state === 'blocked'
      ? t.at > 0
        ? 'The ticket has a PR.'
        : 'The ticket has no PR yet.'
      : t.at < 0
        ? 'The ticket is not started.'
        : t.state === 'shipped'
          ? 'The ticket is shipped.'
          : (STEPS[t.at] ?? 'The ticket is done.')
  const state = stateWords(t)
  // A slow ticket's own sentence says it has no stage change or commit; failed calls are a reason of their own.
  const saysWhy = SAYS_WHY.has(t.state) || (t.attention?.startsWith('no stage change') ?? false)
  const named = t.name === '' ? null : t.repo === null ? t.id : `${t.id} in ${t.repo}`
  const day = t.log.days[0]
  const newest = day?.entries[0]
  // A step of another day says its day, as the Log tab does: `yesterday 23:50`, `Sat 28 Nov 23:50`.
  const dayWords = day === undefined || day.label === null || day.label === 'Today' ? '' : `${day.label === 'Yesterday' ? 'yesterday' : day.label} `

  return {
    work: t.name === '' ? t.id : t.name,
    where: [named, t.slice].filter((words): words is string => words !== null).join(' · '),
    epic: t.epic === null ? null : t.epicTitle === null ? `Part of ${t.epic}` : `Part of ${t.epic} · ${t.epicTitle}`,
    status: state === null ? step : `${step} ${state}`,
    look: t.attention === null ? null : saysWhy ? 'It is worth a look.' : `It is worth a look: ${t.attention}.`,
    next: t.next === null ? null : `Next step: ${t.next.charAt(0).toLowerCase()}${t.next.slice(1)}`,
    latest: newest === undefined ? null : `Last step, ${dayWords}${newest.clock}: ${newest.text}`,
  }
}

/** The ticket pane for `id`, or null while the ticket has no file. */
export function buildTicket(
  id: string,
  now: number,
  files: Record<string, string>,
  mtimes: ReadonlyMap<string, number>,
  git: GitSignal | null,
  /** Each epic's title as ticketctl gave it, for an epic that is no ticket of its run. */
  epicTitles: ReadonlyMap<string, string> = new Map(),
): TicketBoard | null {
  const text = files[`${id}.json`]
  if (text === undefined) return null
  const t = parse(text)
  const beat = parse(files[`${id}.beat.json`])
  const lastActivity = beat === null ? null : beatFields(beat).lastActivity
  const r = row(id, files, git, now)
  // The pane draws in the worker's own tab, which lives: an old heartbeat there is one its mod has not written yet.
  const reading = calm(r, true, beat, now, false)
  // The verdict reads a hold only while the ticket is neither closed nor blocked.
  const hold = r.verdict.word === 'held' ? holdOf(t?.hold) : null
  // A ticket with no title shows its id alone, as the Orchestrator pane's row does.
  const words = typeof t?.title === 'string' && t.title !== '' ? nameOf(t.title) : null
  const run = epicRunOf(id, files, mtimes)
  // A heartbeat with no call yet (a worker tab's own, before its first call) says so.
  const activity = beat === null || lastActivity === null ? ['No tool call yet.'] : callsOf(beat, now)
  if (git !== null && r.diff !== null) {
    activity.push(`${r.diff} in its worktree.`)
    activity.push(git.commits.length === 1 ? '1 commit since its base.' : `${git.commits.length} commits since its base.`)
  }

  return {
    ...reading,
    name: words?.name ?? '',
    repo: words?.repo ?? null,
    slice: words?.slice ?? null,
    epic: run?.epic ?? null,
    epicTitle: run === undefined ? null : epicTitleOf(run, files, epicTitles),
    // Its worker's first log line, else when its stats began, as a run's start is.
    started: startOf(files[logName(id)], files[statsName(id)]),
    hold,
    attention: hold === null ? reading.attention : `Held by your settings: ${hold}`,
    activity,
    cells: r.cells,
    hour: hourOf(id, files, git, now),
    // A deferred ticket's next step is its repo's ship, which another worker runs.
    next: hold !== null ? `Wait for your ${hold} OK.` : reading.state === 'done' ? "Wait for the repo's ship." : NEXT[r.stage],
    settings: ticketSettingsOf(files[ticketSettingsName(id)]),
    log: buildLog([{ who: null, text: files[logName(id)] }], now),
    stats: ticketStats(files, id, git),
    readAt: now,
  }
}
