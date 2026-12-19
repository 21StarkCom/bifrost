import { expect, test } from 'claude-code/testing'

import { buildTicket, ticketSettingsName, ticketSettingsOf, ticketSummaryOf } from './ticket'

const T0 = Date.parse('2026-10-29T12:00:00Z')
const MIN = 60_000
const iso = (minutesAgo: number) => new Date(T0 - minutesAgo * MIN).toISOString()
const ticket = (stage: string, extra: Record<string, unknown> = {}) =>
  JSON.stringify({ id: 'STARK-1', title: '[bug] bragi: read the words file (slice 2 of 3)', stage, pr: null, updated: iso(10), ...extra })

test("the ticket's settings take their defaults when absent or of the wrong type", () => {
  const defaults = { mergeOnGreen: true, reviewDepth: 'by-change', release: 'run' }
  expect(ticketSettingsName('STARK-1')).toBe('STARK-1.settings.json')
  expect(ticketSettingsOf(undefined)).toEqual(defaults)
  expect(ticketSettingsOf('{ not json')).toEqual(defaults)
  expect(ticketSettingsOf(JSON.stringify({ mergeOnGreen: 'no', reviewDepth: 'deeper', release: false }))).toEqual(defaults)
  expect(ticketSettingsOf(JSON.stringify({ mergeOnGreen: false, reviewDepth: 'deep', release: 'stop' }))).toEqual({
    mergeOnGreen: false,
    reviewDepth: 'deep',
    release: 'stop',
  })
})

test('the ticket pane reads the name, the repo, the epic, the activity and the next step', () => {
  const files: Record<string, string> = {
    'run-STARK-10.json': JSON.stringify({ epic: 'STARK-10', session: 'orchestrator', tickets: ['STARK-1', 'STARK-2'] }),
    'STARK-1.json': ticket('pr'),
    'STARK-1.beat.json': JSON.stringify({
      lastActivity: iso(1),
      running: null,
      minutes: [{ at: Math.floor(T0 / MIN) - 2, calls: 7, fails: 1 }],
      recent: [false, true, false],
    }),
    'STARK-1.settings.json': JSON.stringify({ reviewDepth: 'deep' }),
  }
  const t = buildTicket('STARK-1', T0, files, new Map(), { commits: [T0 - 5 * MIN, T0 - 3 * MIN], added: 40, removed: 3 })
  expect(t).toMatchObject({
    id: 'STARK-1',
    name: 'Read the words file',
    repo: 'bragi',
    slice: 'slice 2 of 3',
    epic: 'STARK-10',
    at: 1,
    state: 'pr',
    status: '10m',
    hold: null,
    attention: null,
    next: 'Review the PR.',
    settings: { mergeOnGreen: true, reviewDepth: 'deep', release: 'run' },
  })
  expect(t?.activity).toEqual([
    'Last tool call 1m ago.',
    '7 tool calls in the last 15 minutes.',
    '1 of the last 3 calls failed.',
    '+40 −3 in its worktree.',
    '2 commits since its base.',
  ])
  // Its last hour, as the Orchestrator pane's opened row reads it: the stage change, then a commit in each of the last two 5 minutes, whose marks win over the calls.
  expect(t?.cells.map(c => c.ch).join('')).toBe('·········◆◆◆')
  expect(buildTicket('STARK-9', T0, files, new Map(), null)).toBe(null)
})

test('the next step follows the stage, and a hold waits for your OK', () => {
  const next = (stage: string, extra: Record<string, unknown> = {}) =>
    buildTicket('STARK-1', T0, { 'STARK-1.json': ticket(stage, extra) }, new Map(), null)
  expect(next('ticket')?.next).toBe('Open the PR.')
  expect(next('review')?.next).toBe('Merge the PR.')
  expect(next('merged')?.next).toBe('Release, or close the ticket.')
  expect(next('blocked')).toMatchObject({ next: 'Wait for the block to clear.', attention: 'blocked for 10m' })
  expect(next('closed')).toMatchObject({ next: null, at: 5, state: 'shipped' })
  // A deferred ticket is done in its run's branch: its next step is its repo's ship.
  expect(next('merged', { ship: 'deferred' })).toMatchObject({ next: "Wait for the repo's ship.", at: 5, state: 'done', attention: null })
  expect(next('review', { hold: 'merge' })).toMatchObject({
    hold: 'merge',
    next: 'Wait for your merge OK.',
    attention: 'Held by your settings: merge',
  })
  expect(next('merged', { hold: 'release' })?.next).toBe('Wait for your release OK.')
  // A closed ticket holds nothing, whatever its file says.
  expect(next('closed', { hold: 'release' })).toMatchObject({ hold: null, attention: null })
  // No heartbeat yet, and no epic: a `--tickets` run's epic is its first ticket.
  const own = buildTicket(
    'STARK-1',
    T0,
    { 'STARK-1.json': ticket('ticket'), 'run-STARK-1.json': JSON.stringify({ epic: 'STARK-1', session: 'g', tickets: ['STARK-1'] }) },
    new Map(),
    null,
  )
  expect(own).toMatchObject({ epic: null, activity: ['No tool call yet.'] })
  // A `--tickets` run, launched as `ORCHESTRATOR-n`, names no epic for its other tickets either.
  const listed = buildTicket(
    'STARK-1',
    T0,
    { 'STARK-1.json': ticket('ticket'), 'run-ORCHESTRATOR-3.json': JSON.stringify({ epic: 'STARK-7', session: 'g', tickets: ['STARK-7', 'STARK-1'] }) },
    new Map(),
    null,
  )
  expect(listed?.epic).toBe(null)
  // A worker tab's own heartbeat before its first call says the same.
  const quiet = JSON.stringify({ lastActivity: null, running: null, minutes: [], recent: [] })
  const fresh = buildTicket('STARK-1', T0, { 'STARK-1.json': ticket('ticket'), 'STARK-1.beat.json': quiet }, new Map(), null)
  expect(fresh?.activity).toEqual(['No tool call yet.'])
})

test("a ticket's start is its log's oldest line, else when its stats began, and its epic's title is ticketctl's or its row's", () => {
  const log = `${JSON.stringify({ at: iso(30), text: 'Opened the PR.' })}\n${JSON.stringify({ at: iso(90), text: 'Read the ticket.' })}\n`
  const stats = JSON.stringify({ session: 'w', since: iso(60), updated: iso(1) })
  const files: Record<string, string> = {
    'run-STARK-10.json': JSON.stringify({ epic: 'STARK-10', session: 'g', tickets: ['STARK-1'] }),
    'STARK-1.json': ticket('pr'),
    'STARK-1.stats.json': stats,
  }
  const titles = new Map([['STARK-10', 'EPIC: bragi: read the words file aloud']])
  expect(buildTicket('STARK-1', T0, files, new Map(), null, titles)).toMatchObject({
    epic: 'STARK-10',
    epicTitle: 'Read the words file aloud',
    started: T0 - 60 * MIN,
  })
  // The log's oldest line wins over the stats, in whatever order the lines are.
  expect(buildTicket('STARK-1', T0, { ...files, 'STARK-1.log.jsonl': log }, new Map(), null, titles)?.started).toBe(T0 - 90 * MIN)
  // No title known yet: the epic's id alone.
  expect(buildTicket('STARK-1', T0, files, new Map(), null)?.epicTitle).toBe(null)
  // An epic that is a ticket of its own run takes its row's name, and never ticketctl's.
  const listed = {
    ...files,
    'run-STARK-10.json': JSON.stringify({
      epic: 'STARK-10',
      session: 'g',
      tickets: ['STARK-10', 'STARK-1'],
      titles: { 'STARK-10': '[epic] Speak the hints' },
    }),
  }
  expect(buildTicket('STARK-1', T0, listed, new Map(), null, titles)?.epicTitle).toBe('Speak the hints')
})

test('a ticket with no title, no log and no stats has no name and no start: the pane shows its id alone', () => {
  const t = buildTicket('STARK-1', T0, { 'STARK-1.json': JSON.stringify({ id: 'STARK-1', stage: 'ticket' }) }, new Map(), null)
  expect(t).toMatchObject({ name: '', repo: null, slice: null, epic: null, epicTitle: null, started: null })
})

/** The summary of the ticket that these files make, read as the pane reads it. */
const summary = (stage: string, extra: Record<string, unknown> = {}, more: Record<string, string> = {}, titles: ReadonlyMap<string, string> = new Map()) => {
  const t = buildTicket('STARK-1', T0, { 'STARK-1.json': ticket(stage, extra), ...more }, new Map(), null, titles)
  if (t === null) throw new Error('no ticket')

  return ticketSummaryOf(t)
}

test('the summary says what the worker works on: the name, then the id with its repo, the slice and the epic', () => {
  const run = { 'run-STARK-10.json': JSON.stringify({ epic: 'STARK-10', session: 'g', tickets: ['STARK-1'] }) }
  expect(summary('pr', {}, run, new Map([['STARK-10', 'EPIC: bragi: read the words file aloud']]))).toMatchObject({
    work: 'Read the words file',
    where: 'STARK-1 in bragi · slice 2 of 3',
    epic: 'Part of STARK-10 · Read the words file aloud',
  })
  // An epic with no title known yet is its id alone; a ticket in no epic's run names none.
  expect(summary('pr', {}, run).epic).toBe('Part of STARK-10')
  expect(summary('pr').epic).toBe(null)
  // A title with no repo lead and no slice: the id alone stands under the name.
  expect(summary('pr', { title: 'Read the words file' })).toMatchObject({ work: 'Read the words file', where: 'STARK-1' })
  // A ticket with no title is its id, with nothing under it.
  expect(summary('pr', { title: '' })).toMatchObject({ work: 'STARK-1', where: '' })
})

test('the summary says where the ticket is: its step and how long, and the next step of the spine', () => {
  expect(summary('ticket')).toMatchObject({
    status: 'The ticket has no PR yet. It has been at this step for 10m.',
    look: null,
    next: 'Next step: open the PR.',
  })
  expect(summary('pr')).toMatchObject({ status: 'The PR is open. It has been at this step for 10m.', next: 'Next step: review the PR.' })
  expect(summary('review')).toMatchObject({ status: 'The PR is in review. It has been at this step for 10m.', next: 'Next step: merge the PR.' })
  expect(summary('merged')).toMatchObject({
    status: 'The PR is merged. It has been at this step for 10m.',
    next: 'Next step: release, or close the ticket.',
  })
  // A closed ticket is shipped: no time, no next step, nothing to look at.
  expect(summary('closed')).toMatchObject({ status: 'The ticket is shipped.', look: null, next: null })
  // A deferred ticket is done, and waits on its repo's ship.
  expect(summary('merged', { ship: 'deferred' })).toMatchObject({
    status: "The ticket is done. It waits on its repo's ship.",
    look: null,
    next: "Next step: wait for the repo's ship.",
  })
  // A file with no time of its stage names the step alone.
  expect(summary('pr', { updated: null }).status).toBe('The PR is open.')
  // Counts and elapsed times only: no answer forecasts.
  for (const stage of ['ticket', 'pr', 'review', 'merged', 'closed', 'blocked'])
    expect(Object.values(summary(stage)).join(' ')).not.toMatch(/left|ETA|~\d|remain/)
})

test('the summary says a hold, a block, a quiet worker, a long call and a slow ticket, and why each is worth a look', () => {
  // A hold names its step and the time in the stage; the pane adds the setting that clears it.
  expect(summary('review', { hold: 'merge' })).toMatchObject({
    status: 'The PR is in review. Your settings hold the merge. It has been at this step for 10m.',
    look: 'It is worth a look.',
    next: 'Next step: wait for your merge OK.',
  })
  expect(summary('merged', { hold: 'release' }).status).toBe('The PR is merged. Your settings hold the release. It has been at this step for 10m.')
  // A blocked ticket's file keeps no stage history: the answer says only whether it has a PR, never that the PR is open.
  expect(summary('blocked')).toMatchObject({
    status: 'The ticket has no PR yet. It has been blocked for 10m.',
    look: 'It is worth a look.',
    next: 'Next step: wait for the block to clear.',
  })
  expect(summary('blocked', { pr: 'https://github.com/o/r/pull/7' }).status).toBe('The ticket has a PR. It has been blocked for 10m.')
  expect(summary('blocked', { updated: null }).status).toBe('The ticket has no PR yet. It is blocked.')

  const beat = (b: Record<string, unknown>) => ({ 'STARK-1.beat.json': JSON.stringify({ minutes: [], recent: [], running: null, ...b }) })
  // No call started or ended for 15 minutes, and none runs.
  expect(summary('pr', {}, beat({ lastActivity: iso(20) }))).toMatchObject({
    status: 'The PR is open. Its worker has made no tool call for 20m.',
    look: 'It is worth a look.',
  })
  // One call still runs, in a tab that lives: the sentence names its tool.
  expect(summary('pr', {}, beat({ updated: iso(1), lastActivity: iso(20), running: { tool: 'Bash', since: iso(20) } }))).toMatchObject({
    status: 'The PR is open. One Bash call has run for 20m.',
    look: 'It is worth a look.',
  })
  // No stage change or commit for 45 minutes is slow, and worth a look from 90.
  expect(summary('pr', { updated: iso(50) })).toMatchObject({
    status: 'The PR is open. It has had no stage change or commit for 50m.',
    look: null,
  })
  expect(summary('pr', { updated: iso(100) })).toMatchObject({
    status: 'The PR is open. It has had no stage change or commit for 1h40m.',
    look: 'It is worth a look.',
  })
  // Failed calls are a reason the status does not give, so the look names it.
  const failing = beat({ lastActivity: iso(1), recent: [true, true, true, true, true, false, false, false, false, false] })
  expect(summary('pr', {}, failing)).toMatchObject({
    status: 'The PR is open. It has been at this step for 10m.',
    look: 'It is worth a look: 5 of the last 10 calls failed.',
  })
})

test('the summary has a sentence for a ticket not started, and for a state whose words name no time', () => {
  // buildTicket makes none of these: a ticket pane's ticket has a file, and its quiet and slow states have a time.
  const base = buildTicket('STARK-1', T0, { 'STARK-1.json': ticket('pr') }, new Map(), null)
  if (base === null) throw new Error('no ticket')
  const of = (change: Partial<typeof base>) => ticketSummaryOf({ ...base, ...change }).status
  expect(of({ at: -1, state: 'todo', status: '' })).toBe('The ticket is not started.')
  expect(of({ state: 'quiet', status: '' })).toBe('The PR is open. Its worker is quiet.')
  expect(of({ state: 'slow', status: '' })).toBe('The PR is open. It is slow.')
  // A hold with no time of its stage names the hold alone, and a long call with no reason names no tool.
  expect(of({ state: 'held', status: 'release' })).toBe('The PR is open. Your settings hold the release.')
  expect(of({ state: 'running', status: '20m', attention: null })).toBe('The PR is open. One call has run for 20m.')
})

test("the summary ends on the newest step of the ticket's log, with its day when that is not today", () => {
  const at = (minutesAgo: number) => new Date(T0 - minutesAgo * MIN)
  const clock = (d: Date) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
  const log = (lines: [number, string][]) => ({
    'STARK-1.log.jsonl': lines.map(([ago, text]) => `${JSON.stringify({ at: iso(ago), text })}\n`).join(''),
  })
  expect(summary('pr').latest).toBe(null)
  expect(summary('pr', {}, log([[30, 'Read the job.'], [5, 'Opened the PR.']])).latest).toBe(`Last step, ${clock(at(5))}: Opened the PR.`)
  // A step of two days before says its day, as the Log tab does.
  const old = summary('pr', {}, log([[2 * 24 * 60, 'Read the job.']])).latest
  expect(old).toMatch(/^Last step, \w{3} \d{1,2} \w{3} \d\d:\d\d: Read the job\.$/)
})
