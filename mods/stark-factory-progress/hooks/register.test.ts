import type { On } from 'claude-code'
import { expect, mock, test } from 'claude-code/testing'
import type { Engine } from 'claude-code/testing'

import { buildBoard } from './board'
import { ANSWER } from './github-fixture'
import { detailParts, paletteFor, wrapWords } from './pane'
import { ORCHESTRATOR_INK } from './supervisor-pane'

const T0 = Date.parse('2026-10-29T12:00:00Z')
const MIN = 60_000
const DIR = '/h/.cache/stark-factory'
const BAND = {
  plugin: 'stark-factory-progress',
  surface: 'terminal',
  component: 'AbovePrompt',
  props: { hasSurvey: false, isCollapsed: false, isWorking: false, maxRows: 20, bodyColumns: 140, scroll: { offset: 0, bodyRows: 19 }, view: {} },
} as const

const ticket = (id: string, stage: string, extra: Record<string, unknown> = {}) =>
  JSON.stringify({ id, title: `title ${id}`, stage, pr: null, updated: new Date(T0 - 10 * MIN).toISOString(), ...extra })

const nameOf = (path: string) => path.slice(DIR.length + 1)

const PANE = {
  plugin: 'stark-factory-progress',
  surface: 'terminal',
  component: 'Pane',
  requestId: 'orchestrator-board',
  props: { title: 'Orchestrator', isFocused: true, bodyColumns: 80, placement: 'dock', scroll: { offset: 0, bodyRows: 80 }, view: {} },
} as const

const TICKET_PANE = {
  ...PANE,
  requestId: 'factory-ticket-board',
  props: { ...PANE.props, title: 'STARK-1' },
} as const

/**
 * The run an Orchestrator pane shows, by its card's answer: the epic alone when the run
 * has no title, else the epic before its count of tickets.
 */
const runShown = (epic: string) => new RegExp(`^${epic}( · |$)`)

/**
 * The first `count` Texts of a pane's card, from its first question: none sets
 * a `wrap` that cuts its line, so a narrow pane wraps each one whole.
 */
async function cardWraps(pane: { findAll: (q: { type: string }) => Promise<{ text?: unknown; props: Record<string, unknown> }[]> }, count: number) {
  const all = await pane.findAll({ type: 'Text' })
  const at = all.findIndex(t => t.text === 'What are we working on?')
  expect(at).toBeGreaterThan(-1)
  expect(all.slice(at, at + count).map(t => t.props.wrap)).toEqual(Array.from({ length: count }, () => undefined))
}

/** A run of the command in the composer, as a person types it. */
const command = (name: string) => ({
  command: name,
  args: '',
  origin: { kind: 'composer' as const },
  presentation: { isFullscreen: true, columns: 160 },
})

/**
 * The color and weight of a state word: `find` returns the outer Text first,
 * and a state with no time is the outer Text's whole text, so the inner,
 * colored one is the Text that carries a color.
 */
const inkOf = async (
  pane: { findAll: (q: { type: string; text: RegExp }) => Promise<{ props: Record<string, unknown> }[]> },
  text: RegExp,
) => {
  const inner = (await pane.findAll({ type: 'Text', text })).find(t => t.props.color !== undefined)

  return inner === undefined ? undefined : { color: inner.props.color, bold: inner.props.bold, backgroundColor: inner.props.backgroundColor }
}

/** Each pane opened so far, placed or not as `isPlaced` says, as `$.ui.panes()` lists them. */
const panesOf = (opens: string[], isPlaced: boolean) =>
  [...new Set(opens)].map(id => ({ id, title: id, isShown: isPlaced, isFocused: false, isPlaced }))

/** Sets the panes' Pictures choice Off, as a store that kept it does: the panes then draw their graphs as text. */
function textOnly(on: On) {
  on('store.get', (_$, e) => ({ value: e.key === 'pictures' ? false : undefined }))
}

/**
 * A session over `disk`: its id and root, the files' times, the `.tmp` and
 * `mv` a whole write needs, and its panes placed or not.
 */
function stage(
  on: On,
  disk: Record<string, string>,
  { session, root, mtimes = {}, env = {} }: { session: string; root: string; mtimes?: Record<string, number>; env?: Record<string, string> },
) {
  const seen = {
    /** The session's project root: a test moves the session to another worktree by setting it. */
    root,
    reads: [] as string[],
    runs: [] as string[][],
    opens: [] as string[],
    toasts: [] as string[],
    isPlaced: false,
    isMvFailing: false,
    /** Files that stay listed but whose read fails, as a read of a file mid-swap can. */
    failReads: new Set<string>(),
    /** What `env` returns for `muxctl focus`, or `null` when the process cannot start. */
    muxctl: { exitCode: 0, stderr: '' } as { exitCode: number; stdout?: string; stderr: string } | null,
    /** What `env` returns for `hermod focus`, or `null` when the process cannot start. */
    hermod: { exitCode: 0, stderr: '' } as { exitCode: number; stderr: string } | null,
    /** What `ticketctl task show --json` answers: by default, no such ticket. */
    ticketctl: { exitCode: 1, stdout: '' },
    /** What `gh api graphql` answers. */
    gh: { exitCode: 1, stdout: '', stderr: 'gh: not set up in this test' },
  }
  const writes: Record<string, string> = {}
  mock.env(on, { HOME: '/h', ...env })
  on('session.start', (_$, e) => ({ cwd: e.cwd }))
  on('command.register', (_$, e) => ({ value: { command: e.name } }))
  on('session.root', () => ({ value: seen.root }))
  on('session.id', () => ({ value: session }))
  on('ui.open', (_$, e) => {
    seen.opens.push(e.id)
    return { value: seen.isPlaced ? { isPlaced: true as const } : { isPlaced: false as const, reason: 'the terminal is narrow' } }
  })
  on('ui.panes', () => ({ value: panesOf(seen.opens, seen.isPlaced) }))
  // Stands for the engine's own drawing, where the mod hands a site on.
  on('ui.render', ($, e) => $.ui.resolve(e).Text({ children: 'engine' }))
  on('fs.list', () => ({
    value: Object.keys(disk).map(name => ({
      name,
      kind: 'file' as const,
      size: disk[name]?.length ?? 0,
      mtimeMs: mtimes[name] ?? T0,
      isLink: false,
    })),
  }))
  on('fs.read', (_$, e) => {
    seen.reads.push(e.path)
    if (seen.failReads.has(nameOf(e.path))) throw new Error(`EIO ${e.path}`)
    const text = disk[nameOf(e.path)]
    if (text === undefined) throw new Error(`ENOENT ${e.path}`)
    return { value: text }
  })
  on('fs.write', (_$, e) => {
    writes[e.path] = e.text
    return { value: undefined }
  })
  on('process.run', (_$, e) => {
    const argv = [...e.argv]
    seen.runs.push(argv)
    const bin = argv[2] === 'HERMOD_TRANSPORT=cli' ? argv[3] : argv[2]
    if (argv[0] === '/usr/bin/env' && (bin === 'muxctl' || bin === 'hermod')) {
      const answer = seen[bin]
      if (answer === null) throw new Error('Could not start /usr/bin/env')
      return { value: { stdout: '', ...answer, isStdoutTruncated: false, isStderrTruncated: false } }
    }
    if (argv[0] === 'ticketctl') {
      return { value: { ...seen.ticketctl, stderr: '', isStdoutTruncated: false, isStderrTruncated: false } }
    }
    if (argv[0] === 'gh') return { value: { ...seen.gh, isStdoutTruncated: false, isStderrTruncated: false } }
    const isMoved = argv[0] === 'mv' && !seen.isMvFailing
    if (isMoved) disk[nameOf(argv[3] ?? '')] = writes[argv[2] ?? ''] ?? ''
    return { value: { exitCode: isMoved ? 0 : 1, stdout: '', stderr: '', isStdoutTruncated: false, isStderrTruncated: false } }
  })
  on('ui.toast', (_$, e) => {
    seen.toasts.push(e.text)
    return { value: undefined }
  })

  return seen
}

test("Orchestrator's tab opens the pane once, and the band keeps one line only while the pane is not placed", async ($, on) => {
  const disk: Record<string, string> = {
    'run-STARK-10.json': JSON.stringify({ epic: 'STARK-10', session: 'orchestrator', tickets: ['STARK-1', 'STARK-13631'] }),
    'STARK-1.json': ticket('STARK-1', 'review'),
    'STARK-2.json': ticket('STARK-2', 'closed'),
    'STARK-13631.json': ticket('STARK-13631', 'pr'),
  }
  const seen = stage(on, disk, { session: 'orchestrator', root: '/r/.claude/worktrees/STARK-10' })
  const clock = mock.clock(on, { now: T0 })

  await $.session.start({ cwd: '/r/.claude/worktrees/STARK-10', surface: 'terminal', isInteractive: true })
  await clock.advance(1000)
  await clock.advance(1000)
  expect(seen.opens).toEqual(['orchestrator-board'])

  const band = await $.ui.mount(BAND)
  expect(await band.find({ type: 'Text', text: 'Orchestrator · STARK-10 · 0 of 2 done · /orchestrator-board opens the board' })).toBeDefined()
  // No band rows and no legend in Orchestrator's tab: the pane holds the run.
  expect(await band.find({ type: 'Text', text: /◆ milestone|STARK-1 / })).toBeUndefined()
  await band.unmount()

  seen.isPlaced = true
  const placed = await $.ui.mount(BAND)
  expect(await placed.find({ type: 'Text', text: 'engine' })).toBeDefined()
  expect(await placed.find({ type: 'Text', text: /\/orchestrator-board/ })).toBeUndefined()

  // Only the run's own files are read: STARK-2 is not in the run.
  expect([...new Set(seen.reads)].sort()).toEqual([
    `${DIR}/STARK-1.json`,
    `${DIR}/STARK-13631.json`,
    `${DIR}/run-STARK-10.json`,
  ])
  // No worktree is named for these tickets here, so git never runs: the processes
  // are one ask of ticketctl for the epic's title, over two polls, and the rename of
  // Orchestrator's stats file, written once, from the `.tmp` of the first poll round.
  expect(seen.runs).toEqual([
    ['ticketctl', 'task', 'show', 'STARK-10', '--json'],
    ['mv', '-f', `${DIR}/run-STARK-10.stats.json.1.tmp`, `${DIR}/run-STARK-10.stats.json`],
  ])
})

test("the Overview names the epic and the run's start; the Stats tab adds the start and each session's time", async ($, on) => {
  const iso = (minutesAgo: number) => new Date(T0 - minutesAgo * MIN).toISOString()
  const disk: Record<string, string> = {
    'run-STARK-10.json': JSON.stringify({ epic: 'STARK-10', session: 'orchestrator', tickets: ['STARK-1'] }),
    'STARK-1.json': ticket('STARK-1', 'pr'),
    // Orchestrator's first step 2h10m ago: the run's start. A later step does not move it.
    'run-STARK-10.log.jsonl': `${JSON.stringify({ at: iso(130), text: 'Started 1 job.' })}\n${JSON.stringify({ at: iso(5), text: 'Checked a job.' })}\n`,
    'STARK-1.stats.json': JSON.stringify({ session: 'w', since: iso(120), updated: iso(1), openMs: 2 * 60 * MIN, busyMs: 90 * MIN }),
  }
  const seen = stage(on, disk, { session: 'orchestrator', root: '/r/.claude/worktrees/STARK-10' })
  seen.ticketctl = { exitCode: 0, stdout: JSON.stringify({ item: { kind: 'epic', name: 'EPIC: demo: read the words file aloud' } }) }
  // Stands for the engine beneath the mod's turn hooks.
  on('turn.start', (_$, e) => ({ turnId: e.turnId }))
  on('turn.complete', () => ({ text: '' }))
  const clock = mock.clock(on, { now: T0 })
  await $.session.start({ cwd: '/r/.claude/worktrees/STARK-10', surface: 'terminal', isInteractive: true })
  // A turn of the main loop over three polls; a subagent's turn inside it adds nothing.
  await $.turn.start({ text: '', turnId: 't1' } as never)
  await clock.advance(1000)
  await $.turn.start({ text: '', turnId: 's1', agentId: 'a1' } as never)
  await clock.advance(1000)
  await $.turn.complete({ turnId: 's1', agentId: 'a1', reason: 'answer', answer: '', durationMs: 1000, isAborted: false } as never)
  await clock.advance(1000)
  await $.turn.complete({ turnId: 't1', reason: 'answer', answer: '', durationMs: 3000, isAborted: false } as never)
  await clock.advance(1000)
  await clock.advance(1000)

  const pane = await $.ui.mount(PANE)
  // ticketctl's title, less its `EPIC:` and `repo: ` leads.
  expect(await pane.find({ type: 'Text', text: /^Read the words file aloud$/ })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: /^STARK-10 · 1 ticket · started \d\d:\d\d, 2h10m ago$/ })).toBeDefined()
  expect(seen.runs.filter(argv => argv[0] === 'ticketctl')).toHaveLength(1)

  await pane.press({ key: 'tab-stats' })
  expect(await pane.find({ type: 'Text', text: /The run started \d\d:\d\d, 2h10m ago\. Counted since \d\d:\d\d\.$/ })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: 'Time' })).toBeDefined()
  // Orchestrator's own time, then the whole run's: Orchestrator's added to the worker's 2h00m and 1h30m.
  expect(await pane.find({ type: 'Text', text: /^ {2}session time +0m +2h00m$/ })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: /^ {2}working time +0m +1h30m$/ })).toBeDefined()
  // Orchestrator's file: time alone writes it when a shown minute changes, at the poll that makes 60 s open,
  // with the 2 s between the three polls inside its main-loop turn (the first poll counts no gap);
  // the subagent's turn inside it counts once.
  await clock.advance(60_000)
  const orchestrator = JSON.parse(disk['run-STARK-10.stats.json'] ?? '{}')
  expect(orchestrator.openMs).toBe(60_000)
  expect(orchestrator.busyMs).toBe(2000)
})

test("a --tickets run's epic takes its title from the run file, and ticketctl is never asked; a failed ask is not repeated", async ($, on) => {
  const disk: Record<string, string> = {
    'run-ORCHESTRATOR-7.json': JSON.stringify({ epic: 'STARK-1', session: 'orchestrator', tickets: ['STARK-1'], titles: { 'STARK-1': '[bug] demo: say the names' } }),
  }
  const seen = stage(on, disk, { session: 'orchestrator', root: '/r/.claude/worktrees/ORCHESTRATOR-7' })
  const clock = mock.clock(on, { now: T0 })
  await $.session.start({ cwd: '/r/.claude/worktrees/ORCHESTRATOR-7', surface: 'terminal', isInteractive: true })
  await clock.advance(1000)
  const pane = await $.ui.mount(PANE)
  expect(await pane.find({ type: 'Text', text: /^Say the names$/ })).toBeDefined()
  // No log: the start is when Orchestrator's stats began, which this tab's first poll wrote.
  expect(await pane.find({ type: 'Text', text: /^STARK-1 · 1 ticket in demo · started \d\d:\d\d, 0m ago$/ })).toBeDefined()
  expect(seen.runs.filter(argv => argv[0] === 'ticketctl')).toEqual([])

  // An epic ticketctl does not know: one ask, and no title line.
  disk['run-ORCHESTRATOR-7.json'] = JSON.stringify({ epic: 'STARK-9', session: 'orchestrator', tickets: ['STARK-1'] })
  await clock.advance(1000)
  await clock.advance(1000)
  await clock.advance(1000)
  expect(seen.runs.filter(argv => argv[0] === 'ticketctl')).toEqual([['ticketctl', 'task', 'show', 'STARK-9', '--json']])
  expect(await pane.find({ type: 'Text', text: /^Say the names$/ })).toBeUndefined()
  // The Stats tab names no start that only repeats `Counted since`.
  await pane.press({ key: 'tab-stats' })
  expect(await pane.find({ type: 'Text', text: /The run started/ })).toBeUndefined()
  // Keep the polling loop, but avoid hundreds of pane renders while advancing the mock clock.
  await pane.unmount()
  // A failed ask is tried again 5 minutes later, and a title once found is kept.
  seen.ticketctl = { exitCode: 0, stdout: JSON.stringify({ item: { name: 'Read aloud' } }) }
  await clock.advance(5 * MIN)
  await clock.advance(1000)
  await clock.advance(10 * MIN)
  expect(seen.runs.filter(argv => argv[0] === 'ticketctl')).toHaveLength(2)
  const refreshed = await $.ui.mount(PANE)
  await refreshed.press({ key: 'tab-overview' })
  expect(await refreshed.find({ type: 'Text', text: /^Read aloud$/ })).toBeDefined()
})

test('a background subagent that runs after the main turn ended counts as working time', async ($, on) => {
  const disk: Record<string, string> = { 'STARK-1.json': ticket('STARK-1', 'pr') }
  stage(on, disk, { session: 'w', root: WORKTREE })
  on('turn.start', (_$, e) => ({ turnId: e.turnId }))
  on('turn.complete', () => ({ text: '' }))
  const clock = mock.clock(on, { now: T0 })
  await $.session.start({ cwd: WORKTREE, surface: 'terminal', isInteractive: true })
  await clock.advance(1000)
  await $.turn.start({ text: '', turnId: 'bg', agentId: 'a1' } as never)
  for (let i = 0; i < 4; i++) await clock.advance(1000)
  await $.turn.complete({ turnId: 'bg', agentId: 'a1', reason: 'answer', answer: '', durationMs: 4000, isAborted: false } as never)
  // The minute that writes the file: the 4 s of the subagent's turn are working time.
  await clock.advance(60_000)
  expect(JSON.parse(disk['STARK-1.stats.json'] ?? '{}')).toMatchObject({ openMs: 60_000, busyMs: 4000 })
})

test('the pane draws the run: counts, a ticket worth a look, and a row opened to its detail', async ($, on) => {
  const iso = (minutesAgo: number) => new Date(T0 - minutesAgo * MIN).toISOString()
  const disk: Record<string, string> = {
    'run-STARK-10.json': JSON.stringify({
      epic: 'STARK-10',
      session: 'orchestrator',
      tickets: ['STARK-1', 'STARK-2', 'STARK-3', 'STARK-4'],
      titles: { 'STARK-4': 'bragi: speak the hints (slice 3 of 3)' },
    }),
    'STARK-1.json': ticket('STARK-1', 'closed', { title: 'bragi: say the names (slice 1 of 3)' }),
    'STARK-2.json': ticket('STARK-2', 'review', { title: 'bragi: read the words file (slice 2 of 3)' }),
    'STARK-2.beat.json': JSON.stringify({ lastActivity: iso(1), running: { tool: 'Bash', since: iso(1) }, minutes: [], recent: [] }),
    // A file that names no title.
    'STARK-3.json': ticket('STARK-3', 'pr', { updated: iso(120), title: undefined }),
  }
  textOnly(on)
  stage(on, disk, { session: 'orchestrator', root: '/r/.claude/worktrees/STARK-10' })
  const clock = mock.clock(on, { now: T0 })
  await $.session.start({ cwd: '/r/.claude/worktrees/STARK-10', surface: 'terminal', isInteractive: true })
  await clock.advance(1000)

  const pane = await $.ui.mount(PANE)
  // With no Svg, the pane opens on the desktop's card: the two questions, each over the same answers, in the same order.
  const texts = (await pane.findAll({ type: 'Text' })).map(t => String(t.text))
  const work = texts.indexOf('What are we working on?')
  expect(work).toBeGreaterThan(0)
  expect(texts.slice(work, work + 8)).toEqual([
    'What are we working on?',
    ' ● this run ',
    // The run has no title, so its id says what it works on.
    'STARK-10',
    expect.stringMatching(/^4 tickets in bragi · started \d\d:\d\d, 0m ago$/),
    'What is happening now?',
    '1 of 4 tickets is shipped. 2 are in progress. 1 is not started.',
    '1 ticket is worth a look.',
    // The graph comes next: no log has a step yet.
    expect.stringMatching(/^not started +1 /),
  ])
  await cardWraps(pane, 7)
  expect(await pane.find({ type: 'Text', text: runShown('STARK-10') })).toBeDefined()
  // The terminal keeps its palette for a dark theme: the run's status on a green badge, each question bold and underlined
  // in the text's own color, each main answer bold, a look in amber.
  expect((await pane.find({ type: 'Text', text: ' ● this run ' }))?.props).toMatchObject({ bold: true, backgroundColor: '#95d5b2', color: '#262626' })
  for (const ask of ['What are we working on?', 'What is happening now?']) {
    const props = (await pane.find({ type: 'Text', text: ask }))?.props
    expect(props).toMatchObject({ bold: true, underline: true })
    expect(props?.color).toBeUndefined()
  }
  expect((await pane.find({ type: 'Text', text: /^STARK-10$/ }))?.props.bold).toBe(true)
  expect((await pane.find({ type: 'Text', text: '1 of 4 tickets is shipped. 2 are in progress. 1 is not started.' }))?.props.bold).toBe(true)
  expect((await pane.find({ type: 'Text', text: '1 ticket is worth a look.' }))?.props.color).toBe('#e9c46a')
  // The card says the run's name, start and counts, so no line repeats them over the graph.
  expect(await pane.find({ type: 'Text', text: /^Orchestrator · |^bragi · 4 tickets| done · \d+ in progress/ })).toBeUndefined()
  // The graph: the count, then a bar, 48 cells all 4 tickets (80 less the label, the count, a space and the longest note), and the stalled PR named worth a look.
  expect(await pane.find({ type: 'Text', text: `not started  1 ${'█'.repeat(12)}` })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: 'ticket       0' })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: `PR           1 ${'█'.repeat(12)} · 1 worth a look` })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: `review       1 ${'█'.repeat(12)}` })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: 'merge        0' })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: `done         1 ${'█'.repeat(12)}` })).toBeDefined()
  // The box names each ticket worth a look and why; its title does not say the card's count again.
  expect(await pane.find({ type: 'Text', text: /^🙋 Worth a look$/ })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: /^🙋 \d/ })).toBeUndefined()
  expect(await pane.find({ type: 'Text', text: 'no stage change or commit for 2h00m' })).toBeDefined()
  // A state is UPPERCASE on a bold badge of its own color, with no emoji; its time stays as it is.
  expect(await pane.find({ type: 'Text', text: /^ IN REVIEW  · 10m$/ })).toBeDefined()
  expect(await inkOf(pane, /^ IN REVIEW $/)).toMatchObject({ backgroundColor: '#f4a6cd', color: '#262626', bold: true })
  expect(await inkOf(pane, /^ SHIPPED $/)).toMatchObject({ backgroundColor: '#95d5b2', color: '#262626', bold: true })
  expect(await inkOf(pane, /^ NOT STARTED $/)).toMatchObject({ backgroundColor: '#a7adc2', color: '#262626', bold: true })
  // Only a state that wants a look has an emoji, before its badge.
  expect(await inkOf(pane, /^ SLOW $/)).toMatchObject({ backgroundColor: '#e9c46a', color: '#262626', bold: true })
  expect(await pane.find({ type: 'Text', text: /^🐢  SLOW  · 2h00m$/ })).toBeDefined()
  // A ticket reads `[id] name`: the id in its own color, then the name, dimmed on a done or not started row.
  expect(await pane.find({ type: 'Text', text: /^\[STARK-2\] Read the words file$/ })).toBeDefined()
  expect((await pane.find({ type: 'Text', text: /^\[STARK-2\]$/ }))?.props.color).toBe('#c9b3f5')
  expect((await pane.find({ type: 'Text', text: /^Read the words file$/ }))?.props.color).toBeUndefined()
  expect((await pane.find({ type: 'Text', text: /^Say the names$/ }))?.props.color).toBe('#b8bdd0')
  // A ticket with no file yet takes its title from the run file, in its row; the list names it once, with no Up next below.
  expect(await pane.findAll({ type: 'Text', text: /^\[STARK-4\] Speak the hints$/ })).toHaveLength(1)
  expect(await pane.find({ type: 'Text', text: '👉 Up next' })).toBeUndefined()
  expect(await pane.find({ type: 'Text', text: /^Then close / })).toBeUndefined()
  // A file that names no title shows the id alone, in its row and in the box of tickets worth a look.
  expect(await pane.findAll({ type: 'Text', text: /^\[STARK-3\]$/ })).toHaveLength(4)
  expect(await pane.find({ type: 'Text', text: /^\[STARK-3\] / })).toBeUndefined()
  // A name loses its repo lead and slice tail; the row's detail keeps the title whole.
  expect(await pane.find({ type: 'Text', text: 'Read the words file' })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: 'Running Bash for 1m.' })).toBeUndefined()
  await pane.press({ key: 'row-STARK-2' })
  expect(await pane.find({ type: 'Text', text: 'Running Bash for 1m.' })).toBeDefined()
  // Each value of the line draws bold in its own color, the words around it in the text's.
  expect(await inkOf(pane, /^Bash$/)).toMatchObject({ color: '#8ecae6', bold: true })
  expect(await inkOf(pane, /^1m$/)).toMatchObject({ color: '#e9c46a', bold: true })
  expect(await pane.find({ type: 'Text', text: 'This is slice 2 of 3.' })).toBeDefined()
  // Its last hour: quiet, its stage change 10 minutes ago, and the Bash call running for the last minute.
  expect(await pane.find({ type: 'Text', text: 'Last hour  ·········◆·─  now' })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: '◆ milestone' })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: '─ one long call' })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: '· no calls' })).toBeDefined()
  // The legend names only the marks the hour shows.
  expect(await pane.find({ type: 'Text', text: '▃ tool calls per 5 min' })).toBeUndefined()
  // A ticket with no file has no heartbeat and no milestone, so its detail draws no hour.
  await pane.press({ key: 'row-STARK-4' })
  expect(await pane.find({ type: 'Text', text: /^Last hour/ })).toBeUndefined()
  expect(await pane.find({ type: 'Text', text: 'bragi: speak the hints (slice 3 of 3)' })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: 'Its worker has not started yet.' })).toBeDefined()
  // Counts and elapsed times only: nothing forecasts the time left.
  expect(await pane.find({ type: 'Text', text: /left|ETA|~\d/ })).toBeUndefined()
})

test("a ticket's hour marks calls, a failed 5 minutes and blanks, and an hour with nothing in it draws none", async ($, on) => {
  const iso = (minutesAgo: number) => new Date(T0 - minutesAgo * MIN).toISOString()
  const at = (minutesAgo: number) => Math.floor((T0 - minutesAgo * MIN) / MIN)
  const disk: Record<string, string> = {
    'run-STARK-10.json': JSON.stringify({ epic: 'STARK-10', session: 'orchestrator', tickets: ['STARK-1', 'STARK-2', 'STARK-3'] }),
    // Calls 3 minutes ago, mostly failed calls 8 minutes ago, its stage change outside the hour.
    'STARK-1.json': ticket('STARK-1', 'pr', { updated: iso(120) }),
    'STARK-1.beat.json': JSON.stringify({
      lastActivity: iso(3),
      running: null,
      minutes: [
        { at: at(3), calls: 13, fails: 0 },
        { at: at(8), calls: 10, fails: 8 },
      ],
      recent: [],
    }),
    // Closed hours ago; its heartbeat stays behind.
    'STARK-2.json': ticket('STARK-2', 'closed', { updated: iso(180) }),
    'STARK-2.beat.json': JSON.stringify({ lastActivity: iso(170), running: null, minutes: [], recent: [] }),
    // No heartbeat, a stage change 20 minutes ago.
    'STARK-3.json': ticket('STARK-3', 'review', { updated: iso(20) }),
  }
  textOnly(on)
  stage(on, disk, { session: 'orchestrator', root: '/r/.claude/worktrees/STARK-10' })
  const clock = mock.clock(on, { now: T0 })
  await $.session.start({ cwd: '/r/.claude/worktrees/STARK-10', surface: 'terminal', isInteractive: true })
  await clock.advance(1000)
  const pane = await $.ui.mount(PANE)

  await pane.press({ key: 'row-STARK-1' })
  expect(await pane.find({ type: 'Text', text: 'Last hour  ··········✕▃  now' })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: '▃ tool calls per 5 min' })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: '✕ most calls failed' })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: '· no calls' })).toBeDefined()

  await pane.press({ key: 'row-STARK-2' })
  expect(await pane.find({ type: 'Text', text: /^Last hour/ })).toBeUndefined()
  // A done ticket makes no calls: its 0 draws dim, not in a trouble's red.
  expect(await pane.find({ type: 'Text', text: '0 tool calls in the last 15 minutes.' })).toBeDefined()
  expect(await inkOf(pane, /^0$/)).toMatchObject({ color: '#9ba1b8', bold: false })

  await pane.press({ key: 'row-STARK-3' })
  expect(await pane.find({ type: 'Text', text: `Last hour  ${' '.repeat(7)}◆${' '.repeat(4)}  now` })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: 'blank: no heartbeat' })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: '· no calls' })).toBeUndefined()
})

/** The ticket rows of "Where each ticket is", top to bottom. */
const listOrder = async (pane: { findAll: (q: { type: string }) => Promise<{ key: string | undefined }[]> }) =>
  (await pane.findAll({ type: 'Button' })).map(b => b.key ?? '').filter(key => key.startsWith('row-')).map(key => key.slice('row-'.length))

/** The lines over the groups of a list, top to bottom, without their rule. */
const dividers = async (pane: { findAll: (q: { type: string; text: RegExp }) => Promise<{ text: string }[]> }) =>
  (await pane.findAll({ type: 'Text', text: /^── .+ · \d+ ─+$/ })).map(t => t.text.replace(/─+$/, ''))

type Drawn = { type?: string; props?: Record<string, unknown>; children?: unknown[] }

/** The element of a drawn tree whose props carry `key`, and the element that holds it. */
const byKey = (node: unknown, key: string, parent?: Drawn): { node: Drawn; parent: Drawn | undefined } | undefined => {
  if (typeof node !== 'object' || node === null) return undefined
  const n = node as Drawn
  if (n.props?.key === key) return { node: n, parent }
  for (const child of n.children ?? []) {
    const hit = byKey(child, key, n)
    if (hit !== undefined) return hit
  }

  return undefined
}
const parentOf = (tree: unknown, key: string) => byKey(tree, key)?.parent

const DONE_LAST_RUN: Record<string, string> = {
  'run-STARK-10.json': JSON.stringify({ epic: 'STARK-10', session: 'orchestrator', tickets: ['STARK-1', 'STARK-2', 'STARK-3', 'STARK-4'] }),
  'STARK-1.json': ticket('STARK-1', 'closed'),
  'STARK-2.json': ticket('STARK-2', 'review'),
  'STARK-3.json': ticket('STARK-3', 'closed'),
}

test('Done tickets last lists the done tickets at the bottom, kept in the store and never in the run settings', async ($, on) => {
  const seen = stage(on, { ...DONE_LAST_RUN }, { session: 'orchestrator', root: '/r/.claude/worktrees/STARK-10' })
  // The plugin's store, in memory, read back below.
  const store: Record<string, unknown> = {}
  on('store.get', (_$, e) => ({ value: store[e.key] }))
  on('store.set', (_$, e) => {
    store[e.key] = e.value
    return { value: undefined }
  })
  const clock = mock.clock(on, { now: T0 })
  await $.session.start({ cwd: '/r/.claude/worktrees/STARK-10', surface: 'terminal', isInteractive: true })
  await clock.advance(1000)
  const pane = await $.ui.mount(PANE)
  expect(await listOrder(pane)).toEqual(['STARK-1', 'STARK-2', 'STARK-3', 'STARK-4'])

  await pane.press({ key: 'tab-settings' })
  expect(await pane.find({ type: 'Text', text: 'This pane' })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: 'The ticket list and the GitHub tab keep the order of the run.' })).toBeDefined()
  await pane.press({ key: 'set-done-last' })
  expect(
    await pane.find({ type: 'Text', text: 'The ticket list shows in progress, then terminated, then to do, then done, each under its own line. The GitHub tab shows open and draft PRs, then merged, then closed.' }),
  ).toBeDefined()
  expect(store.doneLast).toBe(true)
  // Orchestrator reads the run's settings file; this choice is the pane's alone.
  expect(seen.runs.filter(argv => argv[0] === 'mv' && argv[3]?.endsWith('.settings.json'))).toEqual([])

  await pane.press({ key: 'tab-overview' })
  // In progress, then to do, then done, each group in run order under its own line.
  expect(await listOrder(pane)).toEqual(['STARK-2', 'STARK-4', 'STARK-1', 'STARK-3'])
  expect(await dividers(pane)).toEqual(['── In progress · 1 ', '── To do · 1 ', '── Done · 2 '])

  await pane.press({ key: 'tab-settings' })
  await pane.press({ key: 'set-done-last' })
  expect(store.doneLast).toBe(false)
  await pane.press({ key: 'tab-overview' })
  expect(await listOrder(pane)).toEqual(['STARK-1', 'STARK-2', 'STARK-3', 'STARK-4'])
  // The run's order has no groups, so no line.
  expect(await dividers(pane)).toEqual([])
})

test('each value of a detail line draws in its own color; a trouble count draws red, a zero count dim', () => {
  const keys = (line: string, done = false) => detailParts(line, done).map(p => [p.words, p.key ?? null, p.bold === true])
  expect(keys('Pull request: odin#992')).toEqual([['Pull request: ', null, false], ['odin#992', 'pr', true]])
  expect(keys('In this step since 11:31.')).toEqual([['In this step since ', null, false], ['11:31', 'blue', true], ['.', null, false]])
  expect(keys('+1934 −476 in its worktree.')).toEqual([['+1934', 'green', true], [' ', null, false], ['−476', 'blocked', true], [' in its worktree.', null, false]])
  // A count of none draws dim, whatever its sign.
  expect(keys('+12 −0 in its worktree.')).toEqual([['+12', 'green', true], [' ', null, false], ['−0', 'hint', false], [' in its worktree.', null, false]])
  expect(keys('+0 −0 in its worktree.').map(p => p[1])).toEqual(['hint', null, 'hint', null])
  expect(keys('Last tool call 1h14m ago.')).toEqual([['Last tool call ', null, false], ['1h14m', 'amber', true], [' ago.', null, false]])
  expect(keys('Running Bash for 5m.')).toEqual([['Running ', null, false], ['Bash', 'blue', true], [' for ', null, false], ['5m', 'amber', true], ['.', null, false]])
  expect(keys('0 tool calls in the last 15 minutes.')).toEqual([['0', 'blocked', true], [' tool calls in the last ', null, false], ['15 minutes', null, true], ['.', null, false]])
  expect(keys('12 tool calls in the last 15 minutes.')[0]).toEqual(['12', 'green', true])
  // A done ticket makes no calls: its none is no trouble.
  expect(keys('0 tool calls in the last 15 minutes.', true)[0]).toEqual(['0', 'hint', false])
  expect(keys('0 of the last 10 calls failed.')[0]).toEqual(['0', 'hint', false])
  expect(keys('3 of the last 10 calls failed.')[0]).toEqual(['3', 'blocked', true])
  // The ticket pane's commit count: green, or dim at none.
  expect(keys('2 commits since its base.')).toEqual([['2', 'green', true], [' commits since its base.', null, false]])
  expect(keys('1 commit since its base.')[0]).toEqual(['1', 'green', true])
  expect(keys('0 commits since its base.')[0]).toEqual(['0', 'hint', false])
  // A line with no value is one part, as it was; so is a title worded like a value line.
  for (const line of ['Its worker has not started yet.', 'Running evals for the release skill', 'Pull request: merge on a green check', 'In this step since the spec merged.']) {
    expect(keys(line)).toEqual([[line, null, false]])
  }
})

test("no state's color is the id's, in the terminal or in an app's theme", () => {
  const STATE_INKS = ['gray', 'starting', 'pr', 'review', 'merged', 'green', 'blocked', 'amber'] as const
  for (const surface of ['terminal', 'desktop'] as const) {
    const P = paletteFor(surface)
    const inks = STATE_INKS.map(k => P[k])
    expect(inks).not.toContain(P.id)
    // An Orchestrator's state is a badge too: its inks keep off the id's color.
    expect(Object.values(ORCHESTRATOR_INK).map(k => P[k])).not.toContain(P.id)
    // The app's `permission` is close to its `suggestion`, the id's color off the terminal.
    if (surface !== 'terminal') expect(inks).not.toContain('permission')
    // The six plain states each have their own color.
    expect(new Set(inks.slice(0, 6)).size).toBe(6)
  }
})

test('an empty group draws no line', async ($, on) => {
  const disk: Record<string, string> = {
    'run-STARK-10.json': JSON.stringify({ epic: 'STARK-10', session: 'orchestrator', tickets: ['STARK-1', 'STARK-2'] }),
    'STARK-1.json': ticket('STARK-1', 'closed'),
    'STARK-2.json': ticket('STARK-2', 'pr'),
  }
  stage(on, disk, { session: 'orchestrator', root: '/r/.claude/worktrees/STARK-10' })
  mock.store(on, { doneLast: true })
  const clock = mock.clock(on, { now: T0 })
  await $.session.start({ cwd: '/r/.claude/worktrees/STARK-10', surface: 'terminal', isInteractive: true })
  await clock.advance(1000)
  const pane = await $.ui.mount(PANE)
  expect(await dividers(pane)).toEqual(['── In progress · 1 ', '── Done · 1 '])
  // The line runs to the pane's edge: 80 columns.
  expect((await pane.find({ type: 'Text', text: /^── Done · 1 ─+$/ }))?.text).toHaveLength(80)
})

test("a ticket whose worker's session ended reads TERMINATED under a line of its own, and is no ticket in progress or worth a look", async ($, on) => {
  const iso = (minutesAgo: number) => new Date(T0 - minutesAgo * MIN).toISOString()
  // The heartbeat stopped inside the worker's last call, which never ends.
  const beat = (minutesAgo: number) =>
    JSON.stringify({ updated: iso(minutesAgo), lastActivity: iso(minutesAgo), running: { tool: 'Bash', since: iso(minutesAgo) }, minutes: [], recent: [] })
  const disk: Record<string, string> = {
    'run-STARK-10.json': JSON.stringify({ epic: 'STARK-10', session: 'orchestrator', tickets: ['STARK-1', 'STARK-2', 'STARK-3', 'STARK-4', 'STARK-5'] }),
    'STARK-1.json': ticket('STARK-1', 'closed'),
    // Merged into the run's branch on a `ship deferred`: its worker stood down by design, and it waits on the ship.
    'STARK-5.json': ticket('STARK-5', 'merged', { updated: iso(40), ship: 'deferred' }),
    'STARK-5.beat.json': beat(28),
    // Stood down on the operator's word with its merge held, 28 min ago.
    'STARK-2.json': ticket('STARK-2', 'review', { updated: iso(40), hold: 'merge' }),
    'STARK-2.beat.json': beat(28),
    'STARK-3.json': ticket('STARK-3', 'pr', { updated: iso(5) }),
    'STARK-3.beat.json': beat(0),
  }
  stage(on, disk, { session: 'orchestrator', root: '/r/.claude/worktrees/STARK-10' })
  mock.store(on, { doneLast: true, pictures: false })
  const clock = mock.clock(on, { now: T0 })
  await $.session.start({ cwd: '/r/.claude/worktrees/STARK-10', surface: 'terminal', isInteractive: true })
  await clock.advance(1000)
  const pane = await $.ui.mount(PANE)

  // In progress, then terminated, then to do, then done: a long to-do list never hides a terminated ticket.
  expect(await dividers(pane)).toEqual(['── In progress · 1 ', '── Terminated · 1 ', '── To do · 1 ', '── Done · 2 '])
  expect(await listOrder(pane)).toEqual(['STARK-3', 'STARK-2', 'STARK-4', 'STARK-1', 'STARK-5'])
  // The two endings: a deferred ticket is DONE in the merged ink and waits on the ship; a closed one is SHIPPED.
  expect(await pane.find({ type: 'Text', text: /^ DONE  · waits on the ship$/ })).toBeDefined()
  expect(await inkOf(pane, /^ DONE $/)).toMatchObject({ backgroundColor: '#c5e384', color: '#262626', bold: true })
  expect(await pane.find({ type: 'Text', text: /^ SHIPPED $/ })).toBeDefined()
  // A gray badge and the time since the session ended; no emoji, since no one needs to look.
  expect(await pane.find({ type: 'Text', text: /^ TERMINATED  · 28m$/ })).toBeDefined()
  expect(await inkOf(pane, /^ TERMINATED $/)).toMatchObject({ backgroundColor: '#a7adc2', color: '#262626', bold: true })
  expect(await pane.find({ type: 'Text', text: '🌿 Nothing needs you right now.' })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: '2 of 5 tickets are done. 1 of them is shipped. 1 is in progress. 1 is terminated. 1 is not started.' })).toBeDefined()

  // Its detail says when the session ended, and names no call as running.
  await pane.press({ key: 'row-STARK-2' })
  expect(await pane.find({ type: 'Text', text: `Its worker's session ended at ${clockAt(28)}.` })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: /^Running / })).toBeUndefined()
})

test('each group line has an empty row above and below it, and an open last row of a group adds no second one', async ($, on) => {
  stage(on, { ...DONE_LAST_RUN }, { session: 'orchestrator', root: '/r/.claude/worktrees/STARK-10' })
  mock.store(on, { doneLast: true })
  const clock = mock.clock(on, { now: T0 })
  await $.session.start({ cwd: '/r/.claude/worktrees/STARK-10', surface: 'terminal', isInteractive: true })
  await clock.advance(1000)
  const pane = await $.ui.mount(PANE)
  for (const name of ['In progress', 'To do', 'Done']) expect((await pane.find({ key: `g${name}` }))?.props).toMatchObject({ marginY: 1 })

  // STARK-2, the last of In progress, opens: the line under it gives the one empty row.
  await pane.press({ key: 'row-STARK-2' })
  const last = byKey(await pane.drawn(), 'rSTARK-2')?.node
  expect(last?.children?.at(-1)).toMatchObject({ props: { marginBottom: 0 } })
  // STARK-1, the first of Done but not its last, keeps its own empty row.
  await pane.press({ key: 'row-STARK-1' })
  const first = byKey(await pane.drawn(), 'rSTARK-1')?.node
  expect(first?.children?.at(-1)).toMatchObject({ props: { marginBottom: 1 } })
  // STARK-3, the last of the list: the list's gap below gives the one empty row.
  await pane.press({ key: 'row-STARK-3' })
  const end = byKey(await pane.drawn(), 'rSTARK-3')?.node
  expect(end?.children?.at(-1)).toMatchObject({ props: { marginBottom: 0 } })
})

test('with Done tickets last on, the GitHub tab groups the PRs: open and draft, then merged, then closed', async ($, on) => {
  const seen = stage(on, { ...GH_RUN }, { session: 'orchestrator', root: '/r/.claude/worktrees/STARK-10' })
  seen.gh = { exitCode: 0, stdout: JSON.stringify(ANSWER), stderr: '' }
  seen.isPlaced = true
  mock.store(on, { doneLast: true })
  const clock = mock.clock(on, { now: Date.parse('2026-11-01T14:43:30Z') })
  await $.session.start({ cwd: '/r/.claude/worktrees/STARK-10', surface: 'terminal', isInteractive: true })
  await clock.advance(1000)
  const pane = await $.ui.mount(PANE)
  await pane.press({ key: 'tab-github' })
  await clock.advance(1000)
  await clock.advance(1000)

  // #447 is a draft, so STARK-2 comes first; no PR is closed, so no Closed line.
  expect(await dividers(pane)).toEqual(['── Open · 1 ', '── Merged · 1 '])
  const cards = (await pane.findAll({ type: 'Button' })).map(b => b.key ?? '').filter(k => k.startsWith('gh-'))
  expect(cards).toEqual(['gh-STARK-2', 'gh-STARK-1'])
  // The lines and the PRs share one list with an empty row between each two.
  const tree = await pane.drawn()
  expect(parentOf(tree, 'gOpen')?.props?.gap).toBe(1)
  expect(parentOf(tree, 'ghSTARK-1')).toBe(parentOf(tree, 'gOpen'))
})

test('in a narrow pane each commit line still fits: the headline shrinks to its first letter', async ($, on) => {
  const seen = stage(on, { ...GH_RUN }, { session: 'orchestrator', root: '/r/.claude/worktrees/STARK-10' })
  seen.gh = { exitCode: 0, stdout: JSON.stringify(ANSWER), stderr: '' }
  seen.isPlaced = true
  const clock = mock.clock(on, { now: Date.parse('2026-11-01T14:43:30Z') })
  await $.session.start({ cwd: '/r/.claude/worktrees/STARK-10', surface: 'terminal', isInteractive: true })
  await clock.advance(1000)
  const pane = await $.ui.mount({ ...PANE, props: { ...PANE.props, bodyColumns: 40 } })
  await pane.press({ key: 'tab-github' })
  await clock.advance(1000)
  await clock.advance(1000)
  await pane.press({ key: 'gh-STARK-1' })

  // The Commits line: 40 columns less its 2-cell indent and its label.
  const summary = await pane.findAll({ type: 'Text', text: /^\d+ · last / })
  expect(summary.length).toBeGreaterThan(0)
  for (const c of summary) expect([...c.text].length).toBeLessThanOrEqual(40 - 2 - 'After merge  '.length)
  // The open detail's commits: 40 columns less its 4-cell indent.
  const commits = await pane.findAll({ type: 'Text', text: /^[✓✕● ] \d\d:\d\d [0-9a-f]{7} / })
  expect(commits).toHaveLength(3)
  for (const c of commits) expect([...c.text].length).toBeLessThanOrEqual(40 - 4)
})

const GH_RUN: Record<string, string> = {
  'run-STARK-10.json': JSON.stringify({ epic: 'STARK-10', session: 'orchestrator', tickets: ['STARK-1', 'STARK-2', 'STARK-3'] }),
  'STARK-1.json': ticket('STARK-1', 'closed', { pr: 'https://github.com/21StarkCom/bifrost/pull/446' }),
  'STARK-2.json': ticket('STARK-2', 'review', { pr: 'https://github.com/21StarkCom/bifrost/pull/447' }),
  'STARK-3.json': ticket('STARK-3', 'ticket'),
}

test('the GitHub tab asks GitHub only while the pane is placed and shows it, once a minute, one call a repo', async ($, on) => {
  const seen = stage(on, { ...GH_RUN }, { session: 'orchestrator', root: '/r/.claude/worktrees/STARK-10' })
  seen.gh = { exitCode: 0, stdout: JSON.stringify(ANSWER), stderr: '' }
  const clock = mock.clock(on, { now: T0 })
  const asks = () => seen.runs.filter(argv => argv[0] === 'gh')
  await $.session.start({ cwd: '/r/.claude/worktrees/STARK-10', surface: 'terminal', isInteractive: true })
  await clock.advance(1000)
  const pane = await $.ui.mount(PANE)
  // The Overview, placed: no ask.
  seen.isPlaced = true
  await clock.advance(1000)
  expect(asks()).toEqual([])

  // The GitHub tab, but the pane is not placed: no ask.
  seen.isPlaced = false
  await pane.press({ key: 'tab-github' })
  await clock.advance(5000)
  expect(asks()).toEqual([])

  // Placed: one call for the repo's two PRs at once, then one a minute.
  seen.isPlaced = true
  await clock.advance(1000)
  expect(asks()).toHaveLength(1)
  const query = asks()[0]?.[4] ?? ''
  expect(asks()[0]?.slice(0, 4)).toEqual(['gh', 'api', 'graphql', '-f'])
  expect(query.match(/p\d+: pullRequest/g)).toEqual(['p446: pullRequest', 'p447: pullRequest'])
  await clock.advance(30_000)
  expect(asks()).toHaveLength(1)
  await clock.advance(30_000)
  expect(asks()).toHaveLength(2)

  // Back to the Overview: no more asks.
  await pane.press({ key: 'tab-overview' })
  await clock.advance(120_000)
  expect(asks()).toHaveLength(2)
})

test("the GitHub tab draws each ticket's PR, its runs and its newest commit, and keeps the last answer when GitHub fails", async ($, on) => {
  const seen = stage(on, { ...GH_RUN }, { session: 'orchestrator', root: '/r/.claude/worktrees/STARK-10' })
  seen.gh = { exitCode: 0, stdout: JSON.stringify(ANSWER), stderr: '' }
  seen.isPlaced = true
  // The fixture's time: #447's `ci` run started at 14:41:18 and still runs.
  const NOW = Date.parse('2026-11-01T14:43:30Z')
  const clock = mock.clock(on, { now: NOW })
  await $.session.start({ cwd: '/r/.claude/worktrees/STARK-10', surface: 'terminal', isInteractive: true })
  await clock.advance(1000)
  const pane = await $.ui.mount(PANE)
  await pane.press({ key: 'tab-github' })
  await clock.advance(1000)
  await clock.advance(1000)

  expect(await pane.find({ type: 'Text', text: '2 PRs: 1 merged · 0 open · 1 draft · 0 closed' })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: 'runs: 3 passed · 0 failing · 1 running · 0 queued' })).toBeDefined()
  // A count above 0 bold in its state's color, a 0 in the hint's.
  expect(await inkOf(pane, /^1 merged$/)).toMatchObject({ color: '#c5e384', bold: true })
  expect(await inkOf(pane, /^1 draft$/)).toMatchObject({ color: '#a7adc2', bold: true })
  expect(await inkOf(pane, /^0 open$/)).toMatchObject({ color: '#9ba1b8', bold: false })
  expect(await inkOf(pane, /^3 passed$/)).toMatchObject({ color: '#95d5b2', bold: true })
  expect(await inkOf(pane, /^0 failing$/)).toMatchObject({ color: '#9ba1b8', bold: false })
  expect(await inkOf(pane, /^1 running$/)).toMatchObject({ color: '#8ecae6', bold: true })
  expect(await pane.find({ type: 'Text', text: /^PR #446  MERGED  · opened \d\d:\d\d · merged \d\d:\d\d · open 15m · \+681 −120$/ })).toBeDefined()
  expect(await inkOf(pane, /^ MERGED $/)).toMatchObject({ backgroundColor: '#c5e384', color: '#262626', bold: true })
  expect(await inkOf(pane, /^ DRAFT $/)).toMatchObject({ backgroundColor: '#a7adc2', color: '#262626', bold: true })
  // Lines added in green, lines removed in red.
  expect(await inkOf(pane, /^\+681$/)).toMatchObject({ color: '#95d5b2' })
  expect(await inkOf(pane, /^ −120$/)).toMatchObject({ color: '#ff8f87' })
  expect(await pane.find({ type: 'Text', text: /^✓ ci #1278 1m43s$/ })).toBeDefined()
  expect(await inkOf(pane, /^#1278 1m43s$/)).toMatchObject({ color: '#9ba1b8' })
  expect(await pane.find({ type: 'Text', text: /^● ci #1280 running 2m$/ })).toBeDefined()
  // The merged PR's runs on its merge commit; the draft has none.
  expect(await pane.findAll({ type: 'Text', text: 'After merge' })).toHaveLength(1)
  expect(await pane.find({ type: 'Text', text: /^✓ ci #1279 1m40s$/ })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: /^3 · last \d\d:\d\d 0966587 chore\(changelog\)/ })).toBeDefined()
  expect(await inkOf(pane, /^0966587$/)).toMatchObject({ color: '#c9b3f5' })
  // Each Commits line fits the 80-column pane, less its 2-cell indent.
  for (const c of await pane.findAll({ type: 'Text', text: /^\d+ · last / })) expect([...c.text].length).toBeLessThanOrEqual(78 - 'After merge  '.length)
  // An empty row between two PRs; with Done tickets last off, no group lines.
  expect(parentOf(await pane.drawn(), 'ghSTARK-1')?.props?.gap).toBe(1)
  expect(await dividers(pane)).toEqual([])
  expect(await pane.find({ type: 'Text', text: 'No PR yet:' })).toBeDefined()
  // A name opens the PR's jobs and commits.
  await pane.press({ key: 'gh-STARK-1' })
  expect(await pane.find({ type: 'Text', text: /^ {2}✓ test 1m39s$/ })).toBeDefined()
  // Each commit stays on one line of the 80-column pane, less its 4-cell indent.
  const commits = await pane.findAll({ type: 'Text', text: /^[✓✕● ] \d\d:\d\d [0-9a-f]{7} / })
  expect(commits).toHaveLength(3)
  for (const c of commits) expect([...c.text].length).toBeLessThanOrEqual(76)

  // GitHub fails: the last answer stays, and the tab names the failure by its first line.
  seen.gh = { exitCode: 1, stdout: '', stderr: 'HTTP 502: Bad Gateway (https://api.github.com/graphql)\nmore' }
  await clock.advance(60_000)
  await clock.advance(1000)
  expect(await pane.find({ type: 'Text', text: /^PR #446  MERGED / })).toBeDefined()
  expect(
    await pane.find({ type: 'Text', text: /^21StarkCom\/bifrost: GitHub did not answer at \d\d:\d\d: HTTP 502: Bad Gateway \(https:\/\/api\.github\.com\/graphql\)$/ }),
  ).toBeDefined()
})

const SURFACE = '0A1B2C3D-4E5F-4A6B-8C7D-9E0F1A2B3C4D'
const LEAF = '5d4e3c2b-1a09-48f7-8654-3210abcdef12'
const CMUX_FOCUS = ['/usr/bin/env', 'MUXCTL_TRANSPORT=cli', 'muxctl', 'focus', SURFACE, '--json']
const HERMOD_FOCUS = ['/usr/bin/env', 'MUXCTL_TRANSPORT=cli', 'HERMOD_TRANSPORT=cli', 'hermod', 'focus', SURFACE]
const focusRuns = (seen: { runs: string[][] }) => seen.runs.filter(argv => argv.includes('focus'))

test("a ticket whose worker tab is open draws its id as a button that brings that tab to the front", async ($, on) => {
  const iso = (minutesAgo: number) => new Date(T0 - minutesAgo * MIN).toISOString()
  const beat = (updatedMin: number) =>
    JSON.stringify({ updated: iso(updatedMin), lastActivity: iso(1), running: null, minutes: [], recent: [], surface: SURFACE })
  const disk: Record<string, string> = {
    'run-STARK-10.json': JSON.stringify({ epic: 'STARK-10', session: 'orchestrator', tickets: ['STARK-1', 'STARK-2'] }),
    'STARK-1.json': ticket('STARK-1', 'pr'),
    'STARK-1.beat.json': beat(1),
    // Its heartbeat is 5 minutes old: the tab is gone.
    'STARK-2.json': ticket('STARK-2', 'pr'),
    'STARK-2.beat.json': beat(5),
  }
  const seen = stage(on, disk, { session: 'orchestrator', root: '/r/.claude/worktrees/STARK-10' })
  const clock = mock.clock(on, { now: T0 })
  await $.session.start({ cwd: '/r/.claude/worktrees/STARK-10', surface: 'terminal', isInteractive: true })
  await clock.advance(1000)
  const pane = await $.ui.mount(PANE)

  // The open tab's id: dark on the lavender, as wide as `[STARK-1]`; the title beside it still opens the row.
  const chip = await pane.find({ type: 'Text', text: /^ STARK-1 $/ })
  expect(chip?.props).toMatchObject({ backgroundColor: '#c9b3f5', color: '#262626', bold: true })
  expect(await pane.find({ type: 'Text', text: /^\[STARK-1\]/ })).toBeUndefined()
  expect(await pane.find({ type: 'Text', text: /^\[STARK-2\] Title STARK-2$/ })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: 'Select a name to see more, or a highlighted id to go to its tab.' })).toBeDefined()
  await pane.press({ key: 'row-STARK-1' })
  expect(await pane.find({ type: 'Text', text: /^In this step since/ })).toBeDefined()

  await pane.press({ key: 'tab-STARK-1' })
  expect(focusRuns(seen)).toEqual([CMUX_FOCUS])
  expect(seen.toasts).toEqual([])
  // No button for a closed tab.
  expect((await pane.findAll({ type: 'Button' })).map(b => b.key)).not.toContain('tab-STARK-2')
})

/** An Orchestrator board with one open tab, STARK-1's, and the pane drawn. */
async function oneOpenTab($: Engine, on: On, app?: 'cmux' | 'podium', env: Record<string, string> = {}) {
  const disk: Record<string, string> = {
    'run-STARK-10.json': JSON.stringify({ epic: 'STARK-10', session: 'orchestrator', tickets: ['STARK-1'] }),
    'STARK-1.json': ticket('STARK-1', 'pr'),
    'STARK-1.beat.json': JSON.stringify({ updated: new Date(T0).toISOString(), app, surface: app === 'podium' ? LEAF : SURFACE }),
  }
  const seen = stage(on, disk, { session: 'orchestrator', root: '/r/.claude/worktrees/STARK-10', env })
  const clock = mock.clock(on, { now: T0 })
  await $.session.start({ cwd: '/r/.claude/worktrees/STARK-10', surface: 'terminal', isInteractive: true })
  await clock.advance(1000)
  return { seen, pane: await $.ui.mount(PANE) }
}

test('a cmux board opens a Podium leaf and never tries hermod if muxctl is missing', async ($, on) => {
  const { seen, pane } = await oneOpenTab($, on, 'podium', { CMUX_SURFACE_ID: SURFACE, MUXCTL_TRANSPORT: 'cli' })
  const focus = ['/usr/bin/env', 'MUXCTL_TRANSPORT=podium', 'muxctl', 'focus', LEAF, '--json']
  await pane.press({ key: 'tab-STARK-1' })
  expect(focusRuns(seen)).toEqual([focus])
  expect(seen.toasts).toEqual([])
  seen.muxctl = { exitCode: 127, stderr: 'env: muxctl: No such file or directory' }
  await pane.press({ key: 'tab-STARK-1' })
  expect(focusRuns(seen)).toEqual([focus, focus])
  expect(seen.toasts[0]).toContain('env: muxctl')
})

test('the board reports a Podium failure from muxctl JSON on stdout', async ($, on) => {
  const { seen, pane } = await oneOpenTab($, on, 'podium')
  seen.muxctl = { exitCode: 1, stdout: '{"error":"Podium is not running"}\n', stderr: '' }
  await pane.press({ key: 'tab-STARK-1' })
  expect(seen.toasts).toEqual(['The tab of STARK-1 did not come to the front: Podium is not running'])
  expect(focusRuns(seen)).toHaveLength(1)
})

test('a Podium board uses the cmux transport and reports a failed focus without retrying', async ($, on) => {
  const { seen, pane } = await oneOpenTab($, on, 'cmux', { TERM_PROGRAM: 'Podium', PODIUM_LEAF_ID: LEAF, MUXCTL_TRANSPORT: 'podium' })
  seen.muxctl = { exitCode: 2, stderr: 'surface not found\nmore' }
  await pane.press({ key: 'tab-STARK-1' })
  expect(seen.toasts).toEqual(['The tab of STARK-1 did not come to the front: surface not found'])
  expect(focusRuns(seen)).toEqual([CMUX_FOCUS])
})

test('a host with an old install and no muxctl brings the tab to the front with hermod', async ($, on) => {
  const { seen, pane } = await oneOpenTab($, on, undefined, { HERMOD_TRANSPORT: 'tmux' })
  seen.muxctl = { exitCode: 127, stderr: 'env: muxctl: No such file or directory' }
  await pane.press({ key: 'tab-STARK-1' })
  expect(focusRuns(seen)).toEqual([CMUX_FOCUS, HERMOD_FOCUS])
  expect(seen.toasts).toEqual([])
})

test('a host with neither muxctl nor hermod tries both, then says the tab did not come to the front', async ($, on) => {
  const { seen, pane } = await oneOpenTab($, on)
  seen.muxctl = null
  seen.hermod = null
  await pane.press({ key: 'tab-STARK-1' })
  expect(focusRuns(seen)).toEqual([CMUX_FOCUS, HERMOD_FOCUS])
  expect(seen.toasts).toHaveLength(1)
  expect(seen.toasts[0]).toStartWith('The tab of STARK-1 did not come to the front: ')
})

test("a worker's tab writes its cmux surface into its heartbeat, and a keep-alive once a minute with no call", async ($, on) => {
  const disk: Record<string, string> = { 'STARK-1.json': ticket('STARK-1', 'pr') }
  const seen = stage(on, disk, { session: 'w', root: WORKTREE, env: { CMUX_SURFACE_ID: SURFACE } })
  const clock = mock.clock(on, { now: T0 })
  await $.session.start({ cwd: WORKTREE, surface: 'terminal', isInteractive: true })
  await clock.advance(1000)
  const beatMoves = () => seen.runs.filter(argv => argv[0] === 'mv' && argv[3] === `${DIR}/STARK-1.beat.json`).length
  // The first poll says the tab is open, with no call yet.
  expect(beatMoves()).toBe(1)
  expect(JSON.parse(disk['STARK-1.beat.json'] ?? '{}')).toMatchObject({ app: 'cmux', surface: SURFACE, lastActivity: null })
  await clock.advance(30_000)
  expect(beatMoves()).toBe(1)
  await clock.advance(31_000)
  expect(beatMoves()).toBe(2)
  // 60 seconds after the first write, at the poll of T0 + 61 s.
  expect(JSON.parse(disk['STARK-1.beat.json'] ?? '{}').updated).toBe(new Date(T0 + 61_000).toISOString())
})

async function workerBeat($: Engine, on: On, env: Record<string, string>) {
  const disk: Record<string, string> = { 'STARK-1.json': ticket('STARK-1', 'pr') }
  stage(on, disk, { session: 'w', root: WORKTREE, env: { CMUX_SURFACE_ID: SURFACE, ...env } })
  const clock = mock.clock(on, { now: T0 })
  await $.session.start({ cwd: WORKTREE, surface: 'terminal', isInteractive: true })
  await clock.advance(1000)
  return JSON.parse(disk['STARK-1.beat.json'] ?? '{}')
}

test('a Podium worker records its leaf even with an inherited cmux surface', async ($, on) => {
  const file = await workerBeat($, on, { TERM_PROGRAM: 'Podium', PODIUM_LEAF_ID: LEAF })
  expect(file).toMatchObject({ app: 'podium', surface: LEAF })
})

test('a Podium team pane has a synthetic TMUX and no TERM_PROGRAM', async ($, on) => {
  const file = await workerBeat($, on, { PODIUM_AGENT_TEAMS_TEAM_ID: 'team', TMUX: 'synthetic', PODIUM_LEAF_ID: LEAF })
  expect(file).toMatchObject({ app: 'podium', surface: LEAF })
})

test('a Podium worker without a leaf never advertises an inherited cmux surface', async ($, on) => {
  const file = await workerBeat($, on, { TERM_PROGRAM: 'Podium' })
  expect(file).toMatchObject({ app: 'podium', surface: null })
})

test('a nested tmux worker never advertises an inherited team pane or cmux surface', async ($, on) => {
  const file = await workerBeat($, on, { TERM_PROGRAM: 'tmux', TMUX: 'nested', PODIUM_AGENT_TEAMS_TEAM_ID: 'team', PODIUM_LEAF_ID: LEAF })
  expect(file.surface).toBeNull()
})

test('a tmux worker without TERM_PROGRAM ignores an inherited cmux surface', async ($, on) => {
  const file = await workerBeat($, on, { TMUX: 'nested' })
  expect(file.surface).toBeNull()
})

/**
 * A worker tab whose engine can hold calls back: a held call never answers until the test lets it go.
 * `hold.beat` holds the next write of the heartbeat's `.tmp`, and `hold.ticketView` the next write of the
 * ticket pane's state. With `isLandingLate`, the held writes answer right before the next rename of the heartbeat.
 * `writes` keeps each `.tmp` until a rename moves it or an `rm` removes it.
 */
function holdingStage(on: On) {
  const disk: Record<string, string> = { 'STARK-1.json': ticket('STARK-1', 'pr') }
  const writes: Record<string, string> = {}
  const hold = { beat: false, ticketView: false, isLandingLate: false }
  const held: (() => void)[] = []
  const ticketViews: unknown[] = []
  mock.env(on, { HOME: '/h' })
  const clock = mock.clock(on, { now: T0 })
  on('session.start', (_$, e) => ({ cwd: e.cwd }))
  on('command.register', (_$, e) => ({ value: { command: e.name } }))
  on('session.root', () => ({ value: WORKTREE }))
  on('session.id', () => ({ value: 'w' }))
  on('ui.open', () => ({ value: { isPlaced: false as const, reason: 'the terminal is narrow' } }))
  on('ui.panes', () => ({ value: [] }))
  on('fs.list', () => ({
    value: Object.keys(disk).map(name => ({ name, kind: 'file' as const, size: 1, mtimeMs: 0, isLink: false })),
  }))
  on('fs.read', (_$, e) => {
    const text = disk[nameOf(e.path)]
    if (text === undefined) throw new Error(`ENOENT ${e.path}`)
    return { value: text }
  })
  on('fs.write', (_$, e) => {
    if (hold.beat && /\/STARK-1\.beat\.json\.(\d+\.)?tmp$/.test(e.path)) {
      hold.beat = false
      return new Promise(resolve => {
        held.push(() => {
          writes[e.path] = e.text
          resolve({ value: undefined })
        })
      })
    }
    writes[e.path] = e.text
    return { value: undefined }
  })
  on('state.set', (_$, e, next) => {
    if (e.key !== 'ticket') return next(e)
    ticketViews.push(e.value)
    if (!hold.ticketView) return next(e)
    hold.ticketView = false
    return new Promise(resolve => {
      held.push(() => resolve(next(e)))
    })
  })
  on('process.run', (_$, e) => {
    const argv = [...e.argv]
    const path = argv[2] ?? ''
    if (argv[0] === 'mv' && hold.isLandingLate && path.includes('/STARK-1.beat.json.')) {
      hold.isLandingLate = false
      for (const letGo of held.splice(0)) letGo()
    }
    if (argv[0] === 'mv') {
      disk[nameOf(argv[3] ?? '')] = writes[path] ?? ''
      delete writes[path]
    }
    if (argv[0] === 'rm') delete writes[path]
    const exitCode = argv[0] === 'mv' || argv[0] === 'rm' ? 0 : 1
    return { value: { exitCode, stdout: '', stderr: '', isStdoutTruncated: false, isStderrTruncated: false } }
  })
  on('tool.call', () => ({ result: {} }))
  const beat = () => JSON.parse(disk['STARK-1.beat.json'] ?? '{}') as { updated?: string; lastActivity?: string; minutes?: { calls: number }[] }
  const ageOf = (file: string) => {
    const updated = (JSON.parse(disk[file] ?? '{}') as { updated?: string }).updated
    return updated === undefined ? Number.POSITIVE_INFINITY : clock.now() - Date.parse(updated)
  }

  return { disk, writes, hold, held, ticketViews, clock, beat, ageOf }
}

test('a poll round held by a call that never answers is dropped: the heartbeat and the stats go on through a 5-minute gap with no call, and after it', async ($, on) => {
  const { hold, held, clock, beat, ageOf } = holdingStage(on)

  await $.session.start({ cwd: WORKTREE, surface: 'terminal', isInteractive: true })
  await clock.advance(1000)
  expect(beat().updated).toBe(new Date(T0 + 1000).toISOString())

  // A call, then the flush of its change: the engine never answers that write, so the round waits on it.
  const firstCallAt = clock.now()
  await $.tool.call({ tool: 'Bash', command: 'ls' })
  hold.beat = true
  await clock.advance(5000)
  expect(held).toHaveLength(1)

  // 20 seconds on, the next poll drops the held round, and the new round writes the call it held.
  await clock.advance(20_000)
  expect(beat().lastActivity).toBe(new Date(firstCallAt).toISOString())

  // Five minutes with no call: the heartbeat and the stats file stay under 90 seconds old.
  for (let s = 0; s < 300; s += 30) {
    await clock.advance(30_000)
    expect(ageOf('STARK-1.beat.json')).toBeLessThan(90_000)
    expect(ageOf('STARK-1.stats.json')).toBeLessThan(90_000)
  }

  // New calls after the gap reach the heartbeat within 5 seconds.
  const callsAt = clock.now()
  await $.tool.call({ tool: 'Bash', command: 'ls' })
  await $.tool.call({ tool: 'Bash', command: 'ls' })
  await clock.advance(5000)
  expect(beat().lastActivity).toBe(new Date(callsAt).toISOString())
  expect(beat().minutes?.reduce((sum, m) => sum + m.calls, 0)).toBe(3)
})

test("a held keep-alive leaves the heartbeat at most 80 seconds old, and its late write never lands in a newer round's file", async ($, on) => {
  const { writes, hold, held, clock, beat, ageOf } = holdingStage(on)
  await $.session.start({ cwd: WORKTREE, surface: 'terminal', isInteractive: true })
  await clock.advance(1000)

  // A keep-alive write that never answers: second by second, the heartbeat gets at most 80 seconds old
  // (60 to the keep-alive, 20 to the drop), so a slow poll on a real clock still keeps it under 90.
  hold.beat = true
  let oldest = 0
  for (let s = 0; s < 100; s += 1) {
    await clock.advance(1000)
    oldest = Math.max(oldest, ageOf('STARK-1.beat.json'))
  }
  expect(held).toHaveLength(1)
  expect(oldest).toBeLessThanOrEqual(80_000)

  // The held write answers at last, right before a newer round renames its own `.tmp`. It lands in its
  // own round's `.tmp`, so no old heartbeat is renamed into place, and the dropped round removes its `.tmp`.
  hold.isLandingLate = true
  const lateAt = clock.now()
  await $.tool.call({ tool: 'Bash', command: 'ls' })
  await clock.advance(6000)
  expect(hold.isLandingLate).toBe(false)
  expect(Date.parse(beat().updated ?? '')).toBeGreaterThan(lateAt)
  expect(beat().lastActivity).toBe(new Date(lateAt).toISOString())
  expect(Object.keys(writes).filter(path => path.endsWith('.tmp'))).toEqual([])
})

test("a command waits on a held poll round for at most 3 seconds a wait, inside the engine's 10-second limit", async ($, on) => {
  const { hold, held, clock } = holdingStage(on)
  await $.session.start({ cwd: WORKTREE, surface: 'terminal', isInteractive: true })
  await clock.advance(1000)
  await $.tool.call({ tool: 'Bash', command: 'ls' })
  hold.beat = true
  await clock.advance(5000)
  expect(held).toHaveLength(1)

  // The command waits on the round in flight, then on the poll it starts, as each command and press of the panes does.
  // The round stays held for 20 seconds; each wait ends after 3, so the command answers with what the tab knows.
  let answer: string | null = null
  void $.command.run(command('factory-ticket-board')).then(r => {
    answer = r.text ?? ''
  })
  await clock.advance(3000)
  expect(answer).toBe(null)
  await clock.advance(3000)
  expect(answer).toBe('The ticket pane waits: the terminal is narrow.')
})

test('a round held while it draws the ticket pane is dropped, and the next round draws the pane again', async ($, on) => {
  const { hold, held, ticketViews, clock } = holdingStage(on)
  // The first round's draw of the ticket pane never answers.
  hold.ticketView = true
  await $.session.start({ cwd: WORKTREE, surface: 'terminal', isInteractive: true })
  await clock.advance(1000)
  expect(held).toHaveLength(1)
  expect(ticketViews).toHaveLength(1)
  // Within the same minute, the round that drops it finds the same view, and still draws it.
  await clock.advance(21_000)
  expect(ticketViews).toHaveLength(2)
})

test("an idle second session in a worker's worktree never takes the heartbeat from the worker whose tab lives", async ($, on) => {
  const OTHER = '11111111-2222-4333-8444-555555555555'
  const workerBeat = (at: number) =>
    JSON.stringify({ id: 'STARK-1', session: 'worker', updated: new Date(at).toISOString(), lastActivity: null, running: null, minutes: [], recent: [], surface: OTHER })
  const disk: Record<string, string> = { 'STARK-1.json': ticket('STARK-1', 'pr'), 'STARK-1.beat.json': workerBeat(T0) }
  const seen = stage(on, disk, { session: 'second', root: WORKTREE, env: { CMUX_SURFACE_ID: SURFACE } })
  const clock = mock.clock(on, { now: T0 })
  await $.session.start({ cwd: WORKTREE, surface: 'terminal', isInteractive: true })
  const beatMoves = () => seen.runs.filter(argv => argv[0] === 'mv' && argv[3] === `${DIR}/STARK-1.beat.json`).length
  await clock.advance(1000)
  await clock.advance(61_000)
  // The worker's own keep-alive comes in time: the second session writes nothing.
  disk['STARK-1.beat.json'] = workerBeat(T0 + 62_000)
  await clock.advance(61_000)
  expect(beatMoves()).toBe(0)
  expect(JSON.parse(disk['STARK-1.beat.json'] ?? '{}').surface).toBe(OTHER)
  // The worker's tab closed 3 minutes ago: the heartbeat is no one's, and this tab's keep-alive takes it.
  await clock.advance(120_000)
  expect(beatMoves()).toBe(1)
  expect(JSON.parse(disk['STARK-1.beat.json'] ?? '{}')).toMatchObject({ session: 'second', surface: SURFACE })
})

test('a new session starts with the choice the store kept', async ($, on) => {
  stage(on, { ...DONE_LAST_RUN }, { session: 'orchestrator', root: '/r/.claude/worktrees/STARK-10' })
  mock.store(on, { doneLast: true })
  const clock = mock.clock(on, { now: T0 })
  await $.session.start({ cwd: '/r/.claude/worktrees/STARK-10', surface: 'terminal', isInteractive: true })
  await clock.advance(1000)
  const pane = await $.ui.mount(PANE)
  expect(await listOrder(pane)).toEqual(['STARK-2', 'STARK-4', 'STARK-1', 'STARK-3'])
})

test('a store that cannot be read, or holds no true or false, leaves Done tickets last Off', async ($, on) => {
  stage(on, { ...DONE_LAST_RUN }, { session: 'orchestrator', root: '/r/.claude/worktrees/STARK-10' })
  on('store.get', () => {
    throw new Error('EIO')
  })
  const clock = mock.clock(on, { now: T0 })
  await $.session.start({ cwd: '/r/.claude/worktrees/STARK-10', surface: 'terminal', isInteractive: true })
  await clock.advance(1000)
  expect(await listOrder(await $.ui.mount(PANE))).toEqual(['STARK-1', 'STARK-2', 'STARK-3', 'STARK-4'])
})

test('a stored value that is not true or false reads as Off', async ($, on) => {
  stage(on, { ...DONE_LAST_RUN }, { session: 'orchestrator', root: '/r/.claude/worktrees/STARK-10' })
  mock.store(on, { doneLast: 'yes' })
  const clock = mock.clock(on, { now: T0 })
  await $.session.start({ cwd: '/r/.claude/worktrees/STARK-10', surface: 'terminal', isInteractive: true })
  await clock.advance(1000)
  expect(await listOrder(await $.ui.mount(PANE))).toEqual(['STARK-1', 'STARK-2', 'STARK-3', 'STARK-4'])
})

test('a store write that fails keeps the press on screen and says the choice was not saved', async ($, on) => {
  const seen = stage(on, { ...DONE_LAST_RUN }, { session: 'orchestrator', root: '/r/.claude/worktrees/STARK-10' })
  on('store.get', () => ({ value: undefined }))
  on('store.set', () => {
    throw new Error('ENOSPC')
  })
  const clock = mock.clock(on, { now: T0 })
  await $.session.start({ cwd: '/r/.claude/worktrees/STARK-10', surface: 'terminal', isInteractive: true })
  await clock.advance(1000)
  const pane = await $.ui.mount(PANE)
  await pane.press({ key: 'tab-settings' })
  await pane.press({ key: 'set-done-last' })
  expect(seen.toasts).toEqual(['The choice was not saved.'])
  await pane.press({ key: 'tab-overview' })
  expect(await listOrder(pane)).toEqual(['STARK-2', 'STARK-4', 'STARK-1', 'STARK-3'])
})

test('a full bar keeps its note: all tickets at one step, one of them worth a look', async ($, on) => {
  const disk: Record<string, string> = {
    'run-STARK-10.json': JSON.stringify({ epic: 'STARK-10', session: 'orchestrator', tickets: ['STARK-1', 'STARK-2'] }),
    'STARK-1.json': ticket('STARK-1', 'pr'),
    'STARK-2.json': ticket('STARK-2', 'pr', { updated: new Date(T0 - 120 * MIN).toISOString() }),
  }
  textOnly(on)
  stage(on, disk, { session: 'orchestrator', root: '/r/.claude/worktrees/STARK-10' })
  const clock = mock.clock(on, { now: T0 })
  await $.session.start({ cwd: '/r/.claude/worktrees/STARK-10', surface: 'terminal', isInteractive: true })
  await clock.advance(1000)

  const pane = await $.ui.mount(PANE)
  // 80 columns: the label, the count, 48 cells of bar and the note fill the line and no more.
  expect(await pane.find({ type: 'Text', text: `PR           2 ${'█'.repeat(48)} · 1 worth a look` })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: 'not started  0' })).toBeDefined()
})

test('the counts line up on the right in a column as wide as the run count', async ($, on) => {
  const tickets = Array.from({ length: 10 }, (_, i) => `STARK-${i + 1}`)
  const disk: Record<string, string> = {
    'run-STARK-10.json': JSON.stringify({ epic: 'STARK-10', session: 'orchestrator', tickets }),
    'STARK-1.json': ticket('STARK-1', 'closed'),
  }
  textOnly(on)
  stage(on, disk, { session: 'orchestrator', root: '/r/.claude/worktrees/STARK-10' })
  const clock = mock.clock(on, { now: T0 })
  await $.session.start({ cwd: '/r/.claude/worktrees/STARK-10', surface: 'terminal', isInteractive: true })
  await clock.advance(1000)

  const pane = await $.ui.mount(PANE)
  // 46 cells are all 10 tickets: 80 less the label, two digits, a space and ` · 10 worth a look`.
  expect(await pane.find({ type: 'Text', text: `not started   9 ${'█'.repeat(41)}▍` })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: 'ticket        0' })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: `done          1 ${'█'.repeat(4)}▋` })).toBeDefined()
})

test('a pane too narrow for a 20-cell bar and the note gives the bar the whole line and drops the note', async ($, on) => {
  const disk: Record<string, string> = {
    'run-STARK-10.json': JSON.stringify({ epic: 'STARK-10', session: 'orchestrator', tickets: ['STARK-1', 'STARK-2'] }),
    'STARK-1.json': ticket('STARK-1', 'pr'),
    'STARK-2.json': ticket('STARK-2', 'pr', { updated: new Date(T0 - 120 * MIN).toISOString() }),
  }
  textOnly(on)
  stage(on, disk, { session: 'orchestrator', root: '/r/.claude/worktrees/STARK-10' })
  const clock = mock.clock(on, { now: T0 })
  await $.session.start({ cwd: '/r/.claude/worktrees/STARK-10', surface: 'terminal', isInteractive: true })
  await clock.advance(1000)

  const pane = await $.ui.mount({ ...PANE, props: { ...PANE.props, bodyColumns: 40 } })
  // 40 columns: 25 cells are all 2 tickets (40 less the label, the count and a space), so the full bar leaves no room for its note.
  expect(await pane.find({ type: 'Text', text: `PR           2 ${'█'.repeat(25)}` })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: /· 1 worth a look/ })).toBeUndefined()
  expect(await pane.find({ type: 'Text', text: /^🙋 Worth a look$/ })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: '1 ticket is worth a look.' })).toBeDefined()
})

/** A long title, as a ticket file names it: no repo lead and no slice, so the pane shows it as it is. */
const LONG = 'Reads change to a slow generic plan after five runs and keeps the old plan as a fallback for one day'

/**
 * The rows of a label that shows a whole title: together they say `lead` and
 * the title, each row no wider than `room`, and each row after the first
 * starts `indent` spaces in, under the title's first letter.
 */
function wrapsWhole(text: unknown, lead: string, room: number, indent: number) {
  const rows = String(text).split('\n')
  expect(rows.length).toBeGreaterThan(1)
  expect(rows.join(' ').replace(/\s+/g, ' ')).toBe(`${lead}${LONG}`)
  for (const row of rows) expect(row.length).toBeLessThanOrEqual(room)
  for (const row of rows.slice(1)) {
    expect(row.slice(0, indent)).toBe(' '.repeat(indent))
    expect(row.charAt(indent)).not.toBe(' ')
  }
  expect(String(text)).not.toContain('…')
}

test('a long ticket title shows whole in a narrow Orchestrator pane: its rows go on under its first letter, with no …', async ($, on) => {
  const iso = (minutesAgo: number) => new Date(T0 - minutesAgo * MIN).toISOString()
  const disk: Record<string, string> = {
    'run-STARK-10.json': JSON.stringify({ epic: 'STARK-10', session: 'orchestrator', tickets: ['STARK-1', 'STARK-2'] }),
    'STARK-1.json': ticket('STARK-1', 'pr', { title: LONG }),
    'STARK-1.beat.json': JSON.stringify({ updated: iso(1), lastActivity: iso(1), running: null, minutes: [], recent: [], surface: SURFACE }),
    // Two hours with no stage change: worth a look, so its name is also in the box.
    'STARK-2.json': ticket('STARK-2', 'pr', { title: LONG, updated: iso(120) }),
  }
  textOnly(on)
  stage(on, disk, { session: 'orchestrator', root: '/r/.claude/worktrees/STARK-10' })
  const clock = mock.clock(on, { now: T0 })
  await $.session.start({ cwd: '/r/.claude/worktrees/STARK-10', surface: 'terminal', isInteractive: true })
  await clock.advance(1000)

  const pane = await $.ui.mount({ ...PANE, props: { ...PANE.props, bodyColumns: 64 } })
  // A row and the box of tickets worth a look: `[STARK-2] ` leads, and the title goes on 10 cells in.
  const labels = await pane.findAll({ type: 'Text', text: /^\[STARK-2\] Reads/ })
  expect(labels).toHaveLength(2)
  for (const label of labels) wrapsWhole(label.text, '[STARK-2] ', 64, 10)
  // An open tab's title is beside its id's button, so its rows start in one column with no spaces before them.
  const titles = (await pane.findAll({ type: 'Text', text: /^Reads change/ })).map(t => String(t.text))
  // STARK-2's two titles hang under its `[STARK-2] `; STARK-1's is the one with no spaces before its rows.
  const live = titles.filter(t => !t.includes('\n '))
  expect(live).toHaveLength(1)
  const rows = String(live[0]).split('\n')
  expect(rows.length).toBeGreaterThan(1)
  expect(rows.join(' ')).toBe(LONG)
  for (const row of rows) expect(row.length + ' STARK-1 '.length + 1).toBeLessThanOrEqual(64)
  expect(await pane.find({ type: 'Text', text: /…/ })).toBeUndefined()
})

test('off the terminal, a long ticket title is one run of words, which the surface wraps itself', async ($, on) => {
  const disk: Record<string, string> = {
    'run-STARK-10.json': JSON.stringify({ epic: 'STARK-10', session: 'orchestrator', tickets: ['STARK-2'] }),
    'STARK-2.json': ticket('STARK-2', 'pr', { title: LONG }),
  }
  // Pictures Off: the desktop app draws the text Overview, with its rows of `[id] name`.
  textOnly(on)
  stage(on, disk, { session: 'orchestrator', root: '/r/.claude/worktrees/STARK-10' })
  const clock = mock.clock(on, { now: T0 })
  await $.session.start({ cwd: '/r/.claude/worktrees/STARK-10', surface: 'desktop', isInteractive: true })
  await clock.advance(1000)

  const pane = await $.ui.mount({ ...PANE, surface: 'desktop', props: { ...PANE.props, bodyColumns: 64 } })
  // A letter there is not one cell, so spaces could not line rows up: the name has no row break and no `…`.
  expect(await pane.find({ type: 'Text', text: `[STARK-2] ${LONG}` })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: /\n|…/ })).toBeUndefined()
})

test('words break at spaces into rows no wider than the room, and a word too long for a row breaks inside', () => {
  expect(wrapWords('a bb ccc dddd', 6)).toEqual(['a bb', 'ccc', 'dddd'])
  // A long word after a short one starts a row of its own, with no empty row before it.
  expect(wrapWords('go abcdefghij', 4)).toEqual(['go', 'abcd', 'efgh', 'ij'])
  expect(wrapWords('abcdefgh to', 4)).toEqual(['abcd', 'efgh', 'to'])
  expect(wrapWords('  spaced   words ', 20)).toEqual(['spaced words'])
  expect(wrapWords('', 10)).toEqual([])
  // An emoji is two code units: a break never splits one.
  expect(wrapWords('abc🚀de', 4)).toEqual(['abc', '🚀de'])
  const rows = wrapWords(LONG, 17)
  expect(rows.join(' ')).toBe(LONG)
  for (const row of rows) expect(row.length).toBeLessThanOrEqual(17)
})

test('a settings press writes the run settings file whole, and the pane reads it back', async ($, on) => {
  const disk: Record<string, string> = {
    'run-STARK-10.json': JSON.stringify({ epic: 'STARK-10', session: 'orchestrator', tickets: ['STARK-1'], maxWorkers: 4 }),
    'STARK-1.json': ticket('STARK-1', 'pr'),
  }
  const seen = stage(on, disk, { session: 'orchestrator', root: '/r/.claude/worktrees/STARK-10' })
  const clock = mock.clock(on, { now: T0 })
  await $.session.start({ cwd: '/r/.claude/worktrees/STARK-10', surface: 'terminal', isInteractive: true })
  await clock.advance(1000)

  const pane = await $.ui.mount(PANE)
  await pane.press({ key: 'tab-settings' })
  // The launch's value, from the run file, until the settings file says otherwise.
  expect(await pane.find({ type: 'Text', text: 'Orchestrator keeps up to 4 Executors alive at once.' })).toBeDefined()
  // Decide for me and Pick up follow-ups are on until the operator turns them off.
  expect(await pane.find({ type: 'Text', text: /Orchestrator splits a ticket across repos/ })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: 'A follow-up an Executor files joins this run.' })).toBeDefined()
  expect(disk['run-STARK-10.settings.json']).toBeUndefined()

  await pane.press({ key: 'set-more' })
  await pane.press({ key: 'set-decide' })
  expect(seen.runs).toContainEqual(['mv', '-f', `${DIR}/run-STARK-10.settings.json.tmp`, `${DIR}/run-STARK-10.settings.json`])
  expect(JSON.parse(disk['run-STARK-10.settings.json'] ?? '{}')).toEqual({
    decideForMe: false,
    maxWorkers: 5,
    followUps: true,
    executorAgent: 'claude',
  })
  expect(await pane.find({ type: 'Text', text: 'Orchestrator keeps up to 5 Executors alive at once.' })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: /Orchestrator holds a split or a blocking ticket/ })).toBeDefined()
  // A run file is never read as a settings file, nor the other way round.
  expect(await pane.find({ type: 'Text', text: 'Settings for STARK-10' })).toBeDefined()
})

test('two quick settings presses both count, and a failed rename says the settings were not saved', async ($, on) => {
  const disk: Record<string, string> = {
    'run-STARK-10.json': JSON.stringify({ epic: 'STARK-10', session: 'orchestrator', tickets: ['STARK-1'], maxWorkers: 3 }),
    'STARK-1.json': ticket('STARK-1', 'pr'),
  }
  const seen = stage(on, disk, { session: 'orchestrator', root: '/r/.claude/worktrees/STARK-10' })
  const clock = mock.clock(on, { now: T0 })
  await $.session.start({ cwd: '/r/.claude/worktrees/STARK-10', surface: 'terminal', isInteractive: true })
  await clock.advance(1000)

  const pane = await $.ui.mount(PANE)
  await pane.press({ key: 'tab-settings' })
  await Promise.all([pane.press({ key: 'set-more' }), pane.press({ key: 'set-more' })])
  expect(JSON.parse(disk['run-STARK-10.settings.json'] ?? '{}').maxWorkers).toBe(5)

  const before = disk['run-STARK-10.settings.json']
  seen.isMvFailing = true
  await pane.press({ key: 'set-decide' })
  expect(disk['run-STARK-10.settings.json']).toBe(before)
  expect(seen.toasts).toEqual(['The settings were not saved.'])
})

test("the pane clears once Orchestrator's run file is gone, and the band names this tab's own run", async ($, on) => {
  const disk: Record<string, string> = {
    'run-STARK-10.json': JSON.stringify({ epic: 'STARK-10', session: 'orchestrator', tickets: ['STARK-1'] }),
    'run-STARK-20.json': JSON.stringify({ epic: 'STARK-20', session: 'other', tickets: ['STARK-21'] }),
    'STARK-1.json': ticket('STARK-1', 'pr'),
    'STARK-21.json': ticket('STARK-21', 'pr'),
  }
  stage(on, disk, { session: 'orchestrator', root: '/r/.claude/worktrees/STARK-10' })
  const clock = mock.clock(on, { now: T0 })
  await $.session.start({ cwd: '/r/.claude/worktrees/STARK-10', surface: 'terminal', isInteractive: true })
  await clock.advance(1000)

  // The pane shows the other run; the band's line still names this tab's own.
  const pane = await $.ui.mount(PANE)
  await pane.press({ key: 'switch' })
  expect(await pane.find({ type: 'Text', text: runShown('STARK-20') })).toBeDefined()
  const band = await $.ui.mount(BAND)
  expect(await band.find({ type: 'Text', text: /^Orchestrator · STARK-10 · / })).toBeDefined()
  await band.unmount()
  await pane.unmount()

  // Step 6 deletes Orchestrator's own run files, and the other run goes on: an `r` press
  // was a look, not an ask, so the pane names its own run's end and shows no other.
  delete disk['run-STARK-10.json']
  await clock.advance(1000)
  await clock.advance(1000)
  const after = await $.ui.mount(PANE)
  expect(await after.find({ type: 'Text', text: 'The run STARK-10 ended' })).toBeDefined()
  expect(await after.find({ type: 'Text', text: /STARK-20|STARK-21/ })).toBeUndefined()
  await after.unmount()

  // With no run file left at all, the tab still names its own run's end.
  delete disk['run-STARK-20.json']
  await clock.advance(1000)
  const none = await $.ui.mount(PANE)
  expect(await none.find({ type: 'Text', text: 'The run STARK-10 ended' })).toBeDefined()
})

test("Orchestrator's tab never moves to a busier run once its own run file is gone; /orchestrator-board then shows one", async ($, on) => {
  const disk: Record<string, string> = {
    'run-STARK-10.json': JSON.stringify({ epic: 'STARK-10', session: 'orchestrator', tickets: ['STARK-1'] }),
    'run-STARK-20.json': JSON.stringify({ epic: 'STARK-20', session: 'other', tickets: ['STARK-21'] }),
    'STARK-1.json': ticket('STARK-1', 'closed'),
    'STARK-21.json': ticket('STARK-21', 'pr'),
  }
  // The other run is the busier one the whole time.
  const mtimes: Record<string, number> = {
    'run-STARK-10.json': T0 - 86_400_000,
    'run-STARK-20.json': T0 - 86_400_000,
    'STARK-1.json': T0 - 30 * MIN,
    'STARK-21.json': T0,
  }
  stage(on, disk, { session: 'orchestrator', root: '/r/.claude/worktrees/STARK-10', mtimes })
  const clock = mock.clock(on, { now: T0 })
  await $.session.start({ cwd: '/r/.claude/worktrees/STARK-10', surface: 'terminal', isInteractive: true })
  await clock.advance(1000)
  await clock.advance(1000)
  const pane = await $.ui.mount(PANE)
  expect(await pane.find({ type: 'Text', text: runShown('STARK-10') })).toBeDefined()
  await pane.unmount()

  delete disk['run-STARK-10.json']
  for (let i = 0; i < 5; i++) {
    mtimes['STARK-21.json'] = T0 + (i + 3) * 1000
    await clock.advance(1000)
  }
  const after = await $.ui.mount(PANE)
  expect(await after.find({ type: 'Text', text: 'The run STARK-10 ended' })).toBeDefined()
  expect(await after.find({ type: 'Text', text: /STARK-20|STARK-21/ })).toBeUndefined()
  await after.unmount()

  // The operator asks: now the tab shows the other run.
  await $.command.run(command('orchestrator-board'))
  const asked = await $.ui.mount(PANE)
  expect(await asked.find({ type: 'Text', text: runShown('STARK-20') })).toBeDefined()
})

test("a poll that cannot read Orchestrator's own run file keeps Orchestrator's board: no end, and no other run", async ($, on) => {
  const disk: Record<string, string> = {
    'run-STARK-10.json': JSON.stringify({ epic: 'STARK-10', session: 'orchestrator', tickets: ['STARK-1'] }),
    'run-STARK-20.json': JSON.stringify({ epic: 'STARK-20', session: 'other', tickets: ['STARK-21'] }),
    'STARK-1.json': ticket('STARK-1', 'pr'),
    'STARK-21.json': ticket('STARK-21', 'pr'),
  }
  const mtimes: Record<string, number> = { 'STARK-1.json': T0 - 30 * MIN, 'STARK-21.json': T0 }
  const seen = stage(on, disk, { session: 'orchestrator', root: '/r/.claude/worktrees/STARK-10', mtimes })
  const clock = mock.clock(on, { now: T0 })
  await $.session.start({ cwd: '/r/.claude/worktrees/STARK-10', surface: 'terminal', isInteractive: true })
  await clock.advance(1000)
  await clock.advance(1000)

  // The run file stays listed, but its read fails for one poll.
  seen.failReads.add('run-STARK-10.json')
  await clock.advance(1000)
  const missed = await $.ui.mount(PANE)
  expect(await missed.find({ type: 'Text', text: runShown('STARK-10') })).toBeDefined()
  expect(await missed.find({ type: 'Text', text: /ended/ })).toBeUndefined()
  await missed.unmount()
  const band = await $.ui.mount(BAND)
  expect(await band.find({ type: 'Text', text: /^Orchestrator · STARK-10 · / })).toBeDefined()
  await band.unmount()

  // In an Orchestrator tab that also ran /orchestrator-board, a missed read picks no other run to stay on.
  seen.failReads.clear()
  await $.command.run(command('orchestrator-board'))
  seen.failReads.add('run-STARK-10.json')
  await clock.advance(1000)
  seen.failReads.clear()
  await clock.advance(1000)
  const back = await $.ui.mount(PANE)
  expect(await back.find({ type: 'Text', text: runShown('STARK-10') })).toBeDefined()
  expect(await back.find({ type: 'Text', text: runShown('STARK-20') })).toBeUndefined()
})

test('/orchestrator-board in another session shows the most recently active run, and r shows the next', async ($, on) => {
  const disk: Record<string, string> = {
    'run-STARK-10.json': JSON.stringify({ epic: 'STARK-10', session: 'orchestrator-a', tickets: ['STARK-11'] }),
    'run-STARK-20.json': JSON.stringify({ epic: 'STARK-20', session: 'orchestrator-b', tickets: ['STARK-21'] }),
    'run-STARK-30.json': JSON.stringify({ epic: 'STARK-30', session: 'orchestrator-c', tickets: [] }),
    'STARK-11.json': ticket('STARK-11', 'pr'),
    'STARK-21.json': ticket('STARK-21', 'review'),
  }
  // STARK-20 changed last; STARK-10 ten minutes ago; STARK-30 two days ago, so it is not running.
  const mtimes = {
    'run-STARK-10.json': T0 - 3 * 86_400_000,
    'STARK-11.json': T0 - 10 * MIN,
    'run-STARK-20.json': T0 - 3 * 86_400_000,
    'STARK-21.json': T0,
    'run-STARK-30.json': T0 - 2 * 86_400_000,
  }
  const seen = stage(on, disk, { session: 'me', root: '/r', mtimes })
  // The ask goes into the session's state, so a reload of the mod keeps it.
  const wanted: unknown[] = []
  on('state.set', (_$, e, next) => {
    if (e.key === 'wanted') wanted.push(e.value)
    return next(e)
  })
  const clock = mock.clock(on, { now: T0 })
  await $.session.start({ cwd: '/r', surface: 'terminal', isInteractive: true })
  await clock.advance(1000)
  // Not Orchestrator's tab: the pane waits until it is asked for.
  expect(seen.opens).toEqual([])
  expect(wanted).toEqual([])

  await $.command.run(command('orchestrator-board'))
  expect(wanted).toEqual([true])
  expect(seen.opens).toEqual(['orchestrator-board'])
  const pane = await $.ui.mount(PANE)
  expect(await pane.find({ type: 'Text', text: runShown('STARK-20') })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: 'Also running: STARK-10.' })).toBeDefined()
  await pane.press({ key: 'switch' })
  expect(await pane.find({ type: 'Text', text: runShown('STARK-10') })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: 'Also running: STARK-20.' })).toBeDefined()
})

test('outside Orchestrator, the pane stays on its run while the other one gets busier, and a press writes to it', async ($, on) => {
  const disk: Record<string, string> = {
    'run-STARK-10.json': JSON.stringify({ epic: 'STARK-10', session: 'orchestrator-a', tickets: ['STARK-11'] }),
    'run-STARK-20.json': JSON.stringify({ epic: 'STARK-20', session: 'orchestrator-b', tickets: ['STARK-21'] }),
    'STARK-11.json': ticket('STARK-11', 'pr'),
    'STARK-21.json': ticket('STARK-21', 'review'),
  }
  const mtimes: Record<string, number> = {
    'run-STARK-10.json': T0 - 86_400_000,
    'run-STARK-20.json': T0 - 86_400_000,
    'STARK-11.json': T0 - 10 * MIN,
    'STARK-21.json': T0,
  }
  stage(on, disk, { session: 'me', root: '/r', mtimes })
  const clock = mock.clock(on, { now: T0 })
  await $.session.start({ cwd: '/r', surface: 'terminal', isInteractive: true })
  await $.command.run(command('orchestrator-board'))
  const pane = await $.ui.mount(PANE)
  expect(await pane.find({ type: 'Text', text: runShown('STARK-20') })).toBeDefined()

  // STARK-10's worker writes its heartbeat: that run is now the most active one.
  mtimes['STARK-11.json'] = T0 + 2000
  await clock.advance(3000)
  expect(await pane.find({ type: 'Text', text: runShown('STARK-20') })).toBeDefined()

  await pane.press({ key: 'tab-settings' })
  await pane.press({ key: 'set-follow-ups' })
  expect(JSON.parse(disk['run-STARK-20.settings.json'] ?? '{}').followUps).toBe(false)
  expect(disk['run-STARK-10.settings.json']).toBeUndefined()
})

test("a worker's tab writes its heartbeat, reads git, draws its row, and drops the heartbeat with its ticket file", async ($, on) => {
  const worktree = '/r/.claude/worktrees/STARK-1'
  const disk: Record<string, string> = { 'STARK-1.json': ticket('STARK-1', 'ticket', { worktree }) }
  const writes: Record<string, string> = {}
  const runs: string[][] = []
  mock.env(on, { HOME: '/h' })
  const clock = mock.clock(on, { now: T0 })
  on('session.start', (_$, e) => ({ cwd: e.cwd }))
  on('command.register', () => ({ value: { command: 'orchestrator-board' } }))
  on('session.root', () => ({ value: worktree }))
  on('session.id', () => ({ value: 's1' }))
  // The ticket pane opens by itself here, and stays unplaced: the band draws the row.
  on('ui.open', () => ({ value: { isPlaced: false as const, reason: 'the terminal is narrow' } }))
  on('ui.panes', () => ({ value: [] }))
  on('fs.list', () => ({
    value: Object.keys(disk).map(name => ({ name, kind: 'file' as const, size: 1, mtimeMs: 0, isLink: false })),
  }))
  on('fs.read', (_$, e) => {
    const text = disk[nameOf(e.path)]
    if (text === undefined) throw new Error(`ENOENT ${e.path}`)
    return { value: text }
  })
  on('fs.write', (_$, e) => {
    writes[e.path] = e.text
    return { value: undefined }
  })
  on('process.run', (_$, e) => {
    const argv = [...e.argv]
    runs.push(argv)
    const ok = (stdout: string) => ({ value: { exitCode: 0, stdout, stderr: '', isStdoutTruncated: false, isStderrTruncated: false } })
    if (argv[0] === 'mv') {
      disk[nameOf(argv[3] ?? '')] = writes[argv[2] ?? ''] ?? ''
      return ok('')
    }
    if (argv[0] === 'rm') {
      delete disk[nameOf(argv[2] ?? '')]
      return ok('')
    }
    if (argv[3] === 'merge-base') return ok('abc123\n')
    if (argv[3] === 'log') return ok(`${(T0 - 2 * MIN) / 1000}\n`)
    if (argv[3] === 'diff') return ok(' 2 files changed, 40 insertions(+), 3 deletions(-)\n')
    return { value: { exitCode: 1, stdout: '', stderr: '', isStdoutTruncated: false, isStderrTruncated: false } }
  })
  on('tool.call', (_$, e) => (e.tool === 'Bash' && e.command === 'false' ? { result: {}, isError: true } : { result: {} }))

  await $.session.start({ cwd: worktree, surface: 'terminal', isInteractive: true })
  await clock.advance(1000)
  await $.tool.call({ tool: 'Bash', command: 'false' })
  await $.tool.call({ tool: 'Bash', command: 'ls' })
  await clock.advance(5000)

  const written = JSON.parse(disk['STARK-1.beat.json'] ?? '{}')
  expect(written.session).toBe('s1')
  expect(written.recent).toEqual([true, false])
  expect(written.minutes).toEqual([{ at: Math.floor((T0 + 1000) / MIN), calls: 2, fails: 1 }])
  expect(runs).toContainEqual(['git', '-C', worktree, 'merge-base', 'HEAD', 'origin/HEAD'])
  expect(runs.filter(r => r[3] === 'merge-base')).toHaveLength(1)

  const band = await $.ui.mount(BAND)
  expect(await band.find({ type: 'Text', text: /STARK-1 +◉┄○┄○┄○┄○ ticket +10m .*moving · \+40 −3 +title STARK-1/ })).toBeDefined()

  delete disk['STARK-1.json']
  await clock.advance(1000)
  expect(runs).toContainEqual(['rm', '-f', `${DIR}/STARK-1.beat.json`])
  expect(disk['STARK-1.beat.json']).toBe(undefined)
})

test('a call that ends after a flush is flushed again, and a deny counts as a failure', async ($, on) => {
  const worktree = '/r/.claude/worktrees/STARK-1'
  const disk: Record<string, string> = { 'STARK-1.json': ticket('STARK-1', 'pr') }
  const writes: Record<string, string> = {}
  mock.env(on, { HOME: '/h' })
  const clock = mock.clock(on, { now: T0 })
  on('session.start', (_$, e) => ({ cwd: e.cwd }))
  on('command.register', () => ({ value: { command: 'orchestrator-board' } }))
  on('session.root', () => ({ value: worktree }))
  on('session.id', () => ({ value: 's1' }))
  on('fs.list', () => ({
    value: Object.keys(disk).map(name => ({ name, kind: 'file' as const, size: 1, mtimeMs: 0, isLink: false })),
  }))
  on('fs.read', (_$, e) => {
    const text = disk[nameOf(e.path)]
    if (text === undefined) throw new Error(`ENOENT ${e.path}`)
    return { value: text }
  })
  on('fs.write', (_$, e) => {
    writes[e.path] = e.text
    return { value: undefined }
  })
  on('process.run', (_$, e) => {
    const argv = [...e.argv]
    if (argv[0] === 'mv') disk[nameOf(argv[3] ?? '')] = writes[argv[2] ?? ''] ?? ''
    return { value: { exitCode: argv[0] === 'mv' ? 0 : 1, stdout: '', stderr: '', isStdoutTruncated: false, isStderrTruncated: false } }
  })
  let release = () => {}
  on('tool.call', async (_$, e) => {
    const command = e.tool === 'Bash' ? e.command : ''
    if (command === 'sleep') await new Promise<void>(resolve => (release = resolve))
    return command === 'denied' ? { deny: 'no' } : { result: {} }
  })

  await $.session.start({ cwd: worktree, surface: 'terminal', isInteractive: true })
  await clock.advance(1000)
  const pending = $.tool.call({ tool: 'Bash', command: 'sleep' })
  // The first poll wrote the keep-alive: the call's start waits out the 5 seconds after it.
  await clock.advance(1000)
  expect(JSON.parse(disk['STARK-1.beat.json'] ?? '{}').running).toBe(null)
  await clock.advance(4000)
  expect(JSON.parse(disk['STARK-1.beat.json'] ?? '{}').running?.tool).toBe('Bash')

  // No later call starts: the end alone must reach the file.
  release()
  await pending
  await clock.advance(5000)
  expect(JSON.parse(disk['STARK-1.beat.json'] ?? '{}').running).toBe(null)

  await $.tool.call({ tool: 'Bash', command: 'denied' }).catch(() => undefined)
  await clock.advance(5000)
  expect(JSON.parse(disk['STARK-1.beat.json'] ?? '{}').recent).toEqual([false, true])
})

test('a git read that hangs never holds the poll: the row draws without a diff size', async ($, on) => {
  const worktree = '/r/.claude/worktrees/STARK-1'
  const disk: Record<string, string> = { 'STARK-1.json': ticket('STARK-1', 'pr', { worktree }) }
  let gitReads = 0
  mock.env(on, { HOME: '/h' })
  const clock = mock.clock(on, { now: T0 })
  on('session.start', (_$, e) => ({ cwd: e.cwd }))
  on('command.register', () => ({ value: { command: 'orchestrator-board' } }))
  on('session.root', () => ({ value: worktree }))
  on('session.id', () => ({ value: 's1' }))
  on('ui.open', () => ({ value: { isPlaced: false as const, reason: 'the terminal is narrow' } }))
  on('ui.panes', () => ({ value: [] }))
  on('fs.list', () => ({
    value: Object.keys(disk).map(name => ({ name, kind: 'file' as const, size: 1, mtimeMs: 0, isLink: false })),
  }))
  on('fs.read', (_$, e) => {
    const text = disk[nameOf(e.path)]
    if (text === undefined) throw new Error(`ENOENT ${e.path}`)
    return { value: text }
  })
  on('process.run', () => {
    gitReads += 1
    return new Promise<never>(() => undefined)
  })

  await $.session.start({ cwd: worktree, surface: 'terminal', isInteractive: true })
  await clock.advance(3000)

  const band = await $.ui.mount(BAND)
  const row = await band.find({ type: 'Text', text: /^STARK-1 ●━◉┄○┄○┄○ pr +10m/ })
  expect(row).toBeDefined()
  expect(row?.text).not.toMatch(/\+\d+ −\d+/)
  // One read runs; no poll starts another while it hangs.
  expect(gitReads).toBe(1)
})

const WORKTREE = '/r/.claude/worktrees/STARK-1'

test("a worker's tab opens the ticket pane once, and its band row draws only while the pane is not placed", async ($, on) => {
  const disk: Record<string, string> = { 'STARK-1.json': ticket('STARK-1', 'pr') }
  const seen = stage(on, disk, { session: 'w', root: WORKTREE })
  const clock = mock.clock(on, { now: T0 })
  await $.session.start({ cwd: WORKTREE, surface: 'terminal', isInteractive: true })
  await clock.advance(1000)
  await clock.advance(1000)
  // The ticket pane, once, and never the Orchestrator pane.
  expect(seen.opens).toEqual(['factory-ticket-board'])

  const band = await $.ui.mount(BAND)
  expect(await band.find({ type: 'Text', text: /^STARK-1 +●━◉┄○┄○┄○ pr +10m/ })).toBeDefined()
  await band.unmount()

  seen.isPlaced = true
  const placed = await $.ui.mount(BAND)
  expect(await placed.find({ type: 'Text', text: 'engine' })).toBeDefined()
  expect(await placed.find({ type: 'Text', text: /STARK-1/ })).toBeUndefined()
})

test('the ticket pane draws the whole ticket: name, epic, track, activity and the next step', async ($, on) => {
  const disk: Record<string, string> = {
    'run-STARK-10.json': JSON.stringify({ epic: 'STARK-10', session: 'orchestrator', tickets: ['STARK-1', 'STARK-2'] }),
    'STARK-1.json': ticket('STARK-1', 'pr', { title: 'bragi: read the words file (slice 2 of 3)' }),
    'STARK-1.beat.json': JSON.stringify({
      session: 'w',
      lastActivity: new Date(T0 - MIN).toISOString(),
      running: null,
      minutes: [{ at: Math.floor(T0 / MIN) - 2, calls: 4, fails: 0 }],
      recent: [false, false],
    }),
  }
  textOnly(on)
  stage(on, disk, { session: 'w', root: WORKTREE })
  const clock = mock.clock(on, { now: T0 })
  await $.session.start({ cwd: WORKTREE, surface: 'terminal', isInteractive: true })
  await clock.advance(1000)

  const pane = await $.ui.mount(TICKET_PANE)
  // With no Svg, the pane opens on the desktop's card: the two questions, each over the same answers, in the same order.
  const texts = (await pane.findAll({ type: 'Text' })).map(t => String(t.text))
  const work = texts.indexOf('What are we working on?')
  expect(work).toBeGreaterThan(0)
  expect(texts.slice(work, work + 8)).toEqual([
    'What are we working on?',
    'Read the words file',
    // No log line, and the stats this tab's first poll began: the start is that poll.
    expect.stringMatching(/^STARK-1 in bragi · slice 2 of 3 · started \d\d:\d\d, 0m ago$/),
    // An epic ticketctl does not know keeps its id alone.
    'Part of STARK-10',
    'What is happening now?',
    'The PR is open. It has been at this step for 10m.',
    '🌿 Nothing needs you right now.',
    'Next step: review the PR.',
  ])
  await cardWraps(pane, 8)
  // The terminal's palette: each question bold and underlined, each main answer bold, the calm line green.
  for (const ask of ['What are we working on?', 'What is happening now?']) {
    expect((await pane.find({ type: 'Text', text: ask }))?.props).toMatchObject({ bold: true, underline: true })
  }
  expect((await pane.find({ type: 'Text', text: 'Read the words file' }))?.props.bold).toBe(true)
  expect((await pane.find({ type: 'Text', text: 'The PR is open. It has been at this step for 10m.' }))?.props.bold).toBe(true)
  expect((await pane.find({ type: 'Text', text: '🌿 Nothing needs you right now.' }))?.props.color).toBe('#95d5b2')
  // The card frames its answers, so no line under it says them again: no name line, no box worth a look, no Up next.
  expect(await pane.findAll({ type: 'Text', text: '🌿 Nothing needs you right now.' })).toHaveLength(1)
  expect(await pane.find({ type: 'Text', text: /^\[STARK-1\]|^bragi · |^👉 Up next$|^Review the PR\.$/ })).toBeUndefined()
  expect(await pane.find({ type: 'Text', text: ' PR OPEN  · 10m' })).toBeDefined()
  expect(await inkOf(pane, /^ PR OPEN $/)).toMatchObject({ backgroundColor: '#a5b4fc', color: '#262626', bold: true })
  expect(await pane.find({ type: 'Text', text: '4 tool calls in the last 15 minutes.' })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: '0 of the last 2 calls failed.' })).toBeDefined()
  // Each Activity value draws in its color, as the Orchestrator pane's opened row draws it.
  expect(await inkOf(pane, /^1m$/)).toMatchObject({ color: '#e9c46a', bold: true })
  expect(await inkOf(pane, /^4$/)).toMatchObject({ color: '#95d5b2', bold: true })
  expect(await inkOf(pane, /^0$/)).toMatchObject({ color: '#9ba1b8' })
  // Its last hour, as the Orchestrator pane draws an opened row: the stage change 10 minutes ago, then 4 calls 2 minutes ago.
  expect(await pane.find({ type: 'Text', text: 'Last hour  ·········◆·▁  now' })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: '◆ milestone' })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: '▃ tool calls per 5 min' })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: '· no calls' })).toBeDefined()
  // Counts and elapsed times only: nothing forecasts the time left.
  expect(await pane.find({ type: 'Text', text: /left|ETA|~\d/ })).toBeUndefined()

  // No emoji in Settings.
  await pane.press({ key: 'tab-settings' })
  expect(await pane.find({ type: 'Text', text: 'Settings for STARK-1' })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: 'by what the PR changes' })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: /left|ETA|~\d|\p{Extended_Pictographic}/u })).toBeUndefined()
})

test("the ticket pane names its epic's title from ticketctl and starts at its log's first line, on the Overview and in Stats", async ($, on) => {
  const iso = (minutesAgo: number) => new Date(T0 - minutesAgo * MIN).toISOString()
  const disk: Record<string, string> = {
    'run-STARK-10.json': JSON.stringify({ epic: 'STARK-10', session: 'orchestrator', tickets: ['STARK-1', 'STARK-2'] }),
    'STARK-1.json': ticket('STARK-1', 'pr', { title: 'bragi: read the words file' }),
    // The worker's first step 2h10m ago: the ticket's start. A later step does not move it.
    'STARK-1.log.jsonl': `${JSON.stringify({ at: iso(130), text: 'Read the ticket.' })}\n${JSON.stringify({ at: iso(5), text: 'Opened the PR.' })}\n`,
  }
  const seen = stage(on, disk, { session: 'w', root: WORKTREE })
  seen.ticketctl = { exitCode: 0, stdout: JSON.stringify({ item: { kind: 'epic', name: 'EPIC: bragi: read the words file aloud' } }) }
  const clock = mock.clock(on, { now: T0 })
  await $.session.start({ cwd: WORKTREE, surface: 'terminal', isInteractive: true })
  // The first poll asks ticketctl in the background; a later poll draws the answer.
  await clock.advance(1000)
  await clock.advance(1000)
  await clock.advance(1000)

  const pane = await $.ui.mount(TICKET_PANE)
  // ticketctl's title, less its `EPIC:` and `repo: ` leads, after the epic's id, as the card names it.
  expect(await pane.find({ type: 'Text', text: /^Part of STARK-10 · Read the words file aloud$/ })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: /^STARK-1 in bragi · started \d\d:\d\d, 2h10m ago$/ })).toBeDefined()
  // One ask, kept for the later polls.
  expect(seen.runs.filter(argv => argv[0] === 'ticketctl')).toEqual([['ticketctl', 'task', 'show', 'STARK-10', '--json']])

  await pane.press({ key: 'tab-stats' })
  expect(await pane.find({ type: 'Text', text: /The ticket started \d\d:\d\d, 2h10m ago\. Counted since \d\d:\d\d\.$/ })).toBeDefined()
})

test("the ticket pane names an epic that is a ticket of its own run by the epic's file, as the Orchestrator pane does", async ($, on) => {
  const disk: Record<string, string> = {
    'run-STARK-10.json': JSON.stringify({
      epic: 'STARK-10',
      session: 'orchestrator',
      tickets: ['STARK-10', 'STARK-1'],
      titles: { 'STARK-10': 'Speak the hints' },
    }),
    'STARK-10.json': ticket('STARK-10', 'review', { title: 'bragi: speak the hints aloud' }),
    'STARK-1.json': ticket('STARK-1', 'pr', { title: 'bragi: read the words file' }),
  }
  const seen = stage(on, disk, { session: 'w', root: WORKTREE })
  const clock = mock.clock(on, { now: T0 })
  await $.session.start({ cwd: WORKTREE, surface: 'terminal', isInteractive: true })
  await clock.advance(1000)

  const pane = await $.ui.mount(TICKET_PANE)
  expect(await pane.find({ type: 'Text', text: /^Part of STARK-10 · Speak the hints aloud$/ })).toBeDefined()
  // The epic's title is its file's: ticketctl is not asked.
  expect(seen.runs.filter(argv => argv[0] === 'ticketctl')).toEqual([])
})

test('the ticket pane says its ticket ended once its file is gone', async ($, on) => {
  const disk: Record<string, string> = { 'STARK-1.json': ticket('STARK-1', 'merged') }
  stage(on, disk, { session: 'w', root: WORKTREE })
  const clock = mock.clock(on, { now: T0 })
  await $.session.start({ cwd: WORKTREE, surface: 'terminal', isInteractive: true })
  await clock.advance(1000)

  // A Solo agent removes its ticket's file at stand-down.
  delete disk['STARK-1.json']
  await clock.advance(1000)
  const pane = await $.ui.mount(TICKET_PANE)
  expect(await pane.find({ type: 'Text', text: 'The ticket STARK-1 ended' })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: 'Its file is gone from ~/.cache/stark-factory.' })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: 'No ticket file yet' })).toBeUndefined()
})

test("after a reload, the ticket pane still names its ticket's end, which the session's state keeps", async ($, on) => {
  // A reload starts the module over, with its ticket's file already gone.
  stage(on, {}, { session: 'w', root: WORKTREE })
  // The session's state as the load before the reload left it: the ticket this tab found.
  // It answers until the mod writes the key, as a store does.
  let isKept = true
  on('state.get', (_$, e, next) => (e.key === 'ownTicket' && isKept ? { value: { value: 'STARK-1', version: 1 } } : next(e)))
  on('state.set', (_$, e, next) => {
    if (e.key === 'ownTicket') isKept = false
    return next(e)
  })
  const clock = mock.clock(on, { now: T0 })
  await $.session.start({ cwd: WORKTREE, surface: 'terminal', isInteractive: true })
  await clock.advance(1000)
  await clock.advance(1000)
  const pane = await $.ui.mount(TICKET_PANE)
  expect(await pane.find({ type: 'Text', text: 'The ticket STARK-1 ended' })).toBeDefined()
})

test("a tab whose ticket file never was, or that moved to another ticket's worktree, says no file yet", async ($, on) => {
  const disk: Record<string, string> = { 'STARK-1.json': ticket('STARK-1', 'merged') }
  const seen = stage(on, disk, { session: 'w', root: '/r/.claude/worktrees/STARK-2' })
  const clock = mock.clock(on, { now: T0 })
  await $.session.start({ cwd: seen.root, surface: 'terminal', isInteractive: true })
  await clock.advance(1000)
  const never = await $.ui.mount({ ...TICKET_PANE, props: { ...TICKET_PANE.props, title: 'STARK-2' } })
  expect(await never.find({ type: 'Text', text: 'No ticket file yet' })).toBeDefined()
  await never.unmount()

  // The session moves to STARK-1's worktree and finds its file, then back to STARK-2's.
  seen.root = WORKTREE
  await clock.advance(1000)
  seen.root = '/r/.claude/worktrees/STARK-2'
  await clock.advance(1000)
  const moved = await $.ui.mount({ ...TICKET_PANE, props: { ...TICKET_PANE.props, title: 'STARK-2' } })
  expect(await moved.find({ type: 'Text', text: 'No ticket file yet' })).toBeDefined()
  expect(await moved.find({ type: 'Text', text: /ended/ })).toBeUndefined()
})

test("a poll that lists the ticket file but cannot read it keeps the ticket pane, the band and the heartbeat", async ($, on) => {
  const disk: Record<string, string> = { 'STARK-1.json': ticket('STARK-1', 'pr', { title: 'bragi: read the words file' }) }
  const seen = stage(on, disk, { session: 'w', root: WORKTREE })
  const clock = mock.clock(on, { now: T0 })
  await $.session.start({ cwd: WORKTREE, surface: 'terminal', isInteractive: true })
  await clock.advance(1000)
  // The first poll's keep-alive wrote the heartbeat.
  expect(disk['STARK-1.beat.json']).toBeDefined()

  seen.failReads.add('STARK-1.json')
  await clock.advance(1000)
  await clock.advance(1000)
  expect(seen.runs).not.toContainEqual(['rm', '-f', `${DIR}/STARK-1.beat.json`])
  const pane = await $.ui.mount(TICKET_PANE)
  expect(await pane.find({ type: 'Text', text: /^Read the words file$/ })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: /ended|No ticket file yet/ })).toBeUndefined()
  await pane.unmount()
  const band = await $.ui.mount(BAND)
  expect(await band.find({ type: 'Text', text: /^STARK-1 / })).toBeDefined()
  await band.unmount()

  // Once the read works again, the file's end is the ticket's end.
  seen.failReads.clear()
  delete disk['STARK-1.json']
  await clock.advance(1000)
  expect(seen.runs).toContainEqual(['rm', '-f', `${DIR}/STARK-1.beat.json`])
})

test("a ticket settings press writes the ticket's settings file whole, and quick presses all count", async ($, on) => {
  const disk: Record<string, string> = { 'STARK-1.json': ticket('STARK-1', 'review') }
  const seen = stage(on, disk, { session: 'w', root: WORKTREE })
  const clock = mock.clock(on, { now: T0 })
  await $.session.start({ cwd: WORKTREE, surface: 'terminal', isInteractive: true })
  await clock.advance(1000)

  const pane = await $.ui.mount(TICKET_PANE)
  await pane.press({ key: 'tab-settings' })
  expect(disk['STARK-1.settings.json']).toBeUndefined()

  await Promise.all([pane.press({ key: 'set-merge' }), pane.press({ key: 'set-review' }), pane.press({ key: 'set-release' })])
  expect(seen.runs).toContainEqual(['mv', '-f', `${DIR}/STARK-1.settings.json.tmp`, `${DIR}/STARK-1.settings.json`])
  expect(JSON.parse(disk['STARK-1.settings.json'] ?? '{}')).toEqual({ mergeOnGreen: false, reviewDepth: 'deep', release: 'stop' })
  expect(await pane.find({ type: 'Text', text: 'deep' })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: 'stop before publish' })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: /The worker holds the merge/ })).toBeDefined()
  // A settings file is never read as the ticket's file: its stage stands.
  await clock.advance(1000)
  const band = await $.ui.mount(BAND)
  expect(await band.find({ type: 'Text', text: /^STARK-1 +●━●━◉┄○┄○ review/ })).toBeDefined()
  await band.unmount()

  const before = disk['STARK-1.settings.json']
  seen.isMvFailing = true
  await pane.press({ key: 'set-merge' })
  expect(disk['STARK-1.settings.json']).toBe(before)
  expect(seen.toasts).toEqual(['The settings were not saved.'])
})

test('a held ticket reads as worth a look in the ticket pane and on the Orchestrator pane', async ($, on) => {
  const disk: Record<string, string> = {
    'run-STARK-10.json': JSON.stringify({ epic: 'STARK-10', session: 'orchestrator', tickets: ['STARK-1'] }),
    'STARK-1.json': ticket('STARK-1', 'review', { hold: 'merge' }),
  }
  stage(on, disk, { session: 'w', root: WORKTREE })
  const clock = mock.clock(on, { now: T0 })
  await $.session.start({ cwd: WORKTREE, surface: 'terminal', isInteractive: true })
  await clock.advance(1000)

  const pane = await $.ui.mount(TICKET_PANE)
  // The card's answer names the hold, says the ticket is worth a look in amber, and gives the setting that clears it.
  const texts = (await pane.findAll({ type: 'Text' })).map(t => String(t.text))
  const now = texts.indexOf('What is happening now?')
  expect(texts.slice(now + 1, now + 5)).toEqual([
    'The PR is in review. Your settings hold the merge. It has been at this step for 10m.',
    'It is worth a look.',
    'Set Merge when checks pass to On in Settings, and the worker merges.',
    'Next step: wait for your merge OK.',
  ])
  expect((await pane.find({ type: 'Text', text: 'It is worth a look.' }))?.props.color).toBe('#e9c46a')
  expect(await pane.find({ type: 'Text', text: /^🙋 Worth a look$|^🌿 / })).toBeUndefined()
  expect(await pane.find({ type: 'Text', text: '✋  HELD  · merge · 10m' })).toBeDefined()
  expect(await inkOf(pane, /^ HELD $/)).toMatchObject({ backgroundColor: '#e9c46a', color: '#262626', bold: true })
  await pane.unmount()

  await $.command.run(command('orchestrator-board'))
  const orchestrator = await $.ui.mount(PANE)
  expect(await orchestrator.find({ type: 'Text', text: '1 ticket is worth a look.' })).toBeDefined()
  expect(await orchestrator.find({ type: 'Text', text: /^🙋 Worth a look$/ })).toBeDefined()
  expect(await orchestrator.find({ type: 'Text', text: 'held by its settings: merge' })).toBeDefined()
})

test('/factory-ticket-board opens the ticket pane in a worker tab', async ($, on) => {
  const disk: Record<string, string> = { 'STARK-1.json': ticket('STARK-1', 'pr') }
  const seen = stage(on, disk, { session: 'w', root: WORKTREE })
  seen.isPlaced = true
  const clock = mock.clock(on, { now: T0 })
  await $.session.start({ cwd: WORKTREE, surface: 'terminal', isInteractive: true })
  await clock.advance(1000)
  const result = await $.command.run(command('factory-ticket-board'))
  expect(result.text).toBe('The ticket pane for STARK-1 is open.')
  expect(seen.opens).toEqual(['factory-ticket-board', 'factory-ticket-board'])
})

test('/factory-ticket-board in a tab with no ticket opens nothing', async ($, on) => {
  const seen = stage(on, { 'STARK-1.json': ticket('STARK-1', 'pr') }, { session: 'me', root: '/r' })
  const clock = mock.clock(on, { now: T0 })
  await $.session.start({ cwd: '/r', surface: 'terminal', isInteractive: true })
  await clock.advance(1000)
  const result = await $.command.run(command('factory-ticket-board'))
  expect(result.text).toMatch(/^This tab has no ticket/)
  expect(seen.opens).toEqual([])
})

test("/factory-ticket-board in Orchestrator's tab opens nothing: its worktree is named for the epic, not a ticket it works", async ($, on) => {
  const disk: Record<string, string> = {
    'run-STARK-10.json': JSON.stringify({ epic: 'STARK-10', session: 'orchestrator', tickets: ['STARK-1'] }),
    'STARK-10.json': ticket('STARK-10', 'pr'),
  }
  const seen = stage(on, disk, { session: 'orchestrator', root: '/r/.claude/worktrees/STARK-10' })
  const clock = mock.clock(on, { now: T0 })
  await $.session.start({ cwd: '/r/.claude/worktrees/STARK-10', surface: 'terminal', isInteractive: true })
  await clock.advance(1000)
  const result = await $.command.run(command('factory-ticket-board'))
  expect(result.text).toMatch(/^This tab has no ticket/)
  expect(seen.opens).toEqual(['orchestrator-board'])
})

/** A prompt the person entered, as the engine raises it: a slash command's `command` with it. */
const typed = (text: string, cmd?: { name: string; args: string }) => ({
  text,
  wait: false,
  origin: { kind: 'composer' as const },
  ...(cmd === undefined ? {} : { command: cmd }),
})

/** A session over `disk` whose prompts the engine enters as sent, and whose opens the test sees in order. */
function promptStage(on: On, disk: Record<string, string>, root: string, session = 'w') {
  const seen = stage(on, disk, { session, root })
  // Stands for the engine beneath the mod: each prompt enters as sent.
  on('prompt.submit', (_$, e) => ({ text: e.text }))

  return seen
}

/** A worker's tab: a session in its ticket's worktree, polled once. */
async function workerTab($: Engine, on: On, disk: Record<string, string>) {
  const seen = promptStage(on, disk, WORKTREE)
  const clock = mock.clock(on, { now: T0 })
  await $.session.start({ cwd: WORKTREE, surface: 'terminal', isInteractive: true })
  await clock.advance(1000)

  return { seen, clock }
}

const EXECUTOR_LAUNCH = typed('/stark-factory:executor STARK-1 — leader peer claude:abc', {
  name: 'stark-factory:executor',
  args: 'STARK-1 — leader peer claude:abc',
})

test("an Executor's launch prompt opens the ticket pane from the prompt's hook, before its ticket's file exists", async ($, on) => {
  const { seen } = await workerTab($, on, {})
  // No ticket file yet: the poll opens nothing.
  expect(seen.opens).toEqual([])
  await $.prompt.submit(EXECUTOR_LAUNCH)
  expect(seen.opens).toEqual(['factory-ticket-board'])
  // The pane draws its wait for the file.
  const pane = await $.ui.mount(TICKET_PANE)
  expect(await pane.find({ type: 'Text', text: 'No ticket file yet' })).toBeDefined()
})

test('a launch prompt that a hook beneath drops opens no ticket pane', async ($, on) => {
  const seen = stage(on, {}, { session: 'w', root: WORKTREE })
  on('prompt.submit', () => ({ drop: 'refused by a guard' }))
  const clock = mock.clock(on, { now: T0 })
  await $.session.start({ cwd: WORKTREE, surface: 'terminal', isInteractive: true })
  await clock.advance(1000)
  await $.prompt.submit(EXECUTOR_LAUNCH)
  expect(seen.opens).toEqual([])
})

test("A Solo agent's launch prompt, a /goal, opens the ticket pane from the prompt's hook", async ($, on) => {
  const { seen } = await workerTab($, on, {})
  await $.prompt.submit(typed('/goal /solo-agent STARK-1', { name: 'goal', args: '/solo-agent STARK-1' }))
  expect(seen.opens).toEqual(['factory-ticket-board'])
})

test("a stark-ops Minion's tab, with no factory ticket file, gets no git read, no band row and no pane", async ($, on) => {
  // A stark-ops worker writes its files in ~/.cache/stark-progress: this folder holds only another ticket's file.
  const disk: Record<string, string> = { 'STARK-2.json': ticket('STARK-2', 'pr', { worktree: '/r/.claude/worktrees/STARK-2' }) }
  on('tool.call', () => ({ result: {} }))
  const { seen, clock } = await workerTab($, on, disk)
  await $.prompt.submit(typed('/stark-ops:minion STARK-1 — leader peer claude:abc', { name: 'stark-ops:minion', args: 'STARK-1 — leader peer claude:abc' }))
  await $.tool.call({ tool: 'Bash', command: 'ls' })
  // Two git periods pass: a tab that reads git reads it at least once here.
  await clock.advance(31_000)
  await clock.advance(31_000)

  expect(seen.runs.filter(r => r[0] === 'git')).toEqual([])
  expect(seen.opens).toEqual([])
  const band = await $.ui.mount(BAND)
  expect(await band.find({ type: 'Text', text: 'engine' })).toBeDefined()
  expect(await band.find({ type: 'Text', text: /STARK-1/ })).toBeUndefined()
  // No heartbeat and no stats file for the ticket.
  expect(Object.keys(disk)).toEqual(['STARK-2.json'])
})

test('a later prompt opens the ticket pane once the poll found the ticket file, and only while the pane is not placed', async ($, on) => {
  const disk: Record<string, string> = {}
  const { seen, clock } = await workerTab($, on, disk)
  // A plain prompt in a worktree named for a ticket, with no ticket file: no worker yet.
  await $.prompt.submit(typed('what is this repo?'))
  expect(seen.opens).toEqual([])

  disk['STARK-1.json'] = ticket('STARK-1', 'pr')
  await clock.advance(1000)
  // The poll's own open, which waits as on a narrow terminal; then the prompt's.
  expect(seen.opens).toEqual(['factory-ticket-board'])
  await $.prompt.submit(typed('status?'))
  expect(seen.opens).toEqual(['factory-ticket-board', 'factory-ticket-board'])

  // A placed pane is left as it is.
  seen.isPlaced = true
  await $.prompt.submit(typed('go on'))
  await $.prompt.submit(EXECUTOR_LAUNCH)
  expect(seen.opens).toEqual(['factory-ticket-board', 'factory-ticket-board'])
})

test("the person's close, kept in the session's state, holds against the prompts and the poll, until /factory-ticket-board", async ($, on) => {
  // The session's state says the person closed the ticket pane (the mod's `ui.close` hook writes it;
  // a test cannot raise a close), as after a reload too. It answers until the mod writes the key.
  let isClosed = true
  on('state.get', (_$, e, next) => (e.key === 'ticketClosed' && isClosed ? { value: { value: true, version: 1 } } : next(e)))
  on('state.set', (_$, e, next) => {
    if (e.key === 'ticketClosed') isClosed = false
    return next(e)
  })
  const { seen, clock } = await workerTab($, on, { 'STARK-1.json': ticket('STARK-1', 'pr') })
  await clock.advance(1000)
  await $.prompt.submit(typed('go on'))
  await $.prompt.submit(EXECUTOR_LAUNCH)
  expect(seen.opens).toEqual([])

  // /factory-ticket-board clears the close and opens the pane; a later prompt may open it again.
  await $.command.run(command('factory-ticket-board'))
  expect(isClosed).toBe(false)
  await $.prompt.submit(typed('go on'))
  expect(seen.opens).toEqual(['factory-ticket-board', 'factory-ticket-board'])
})

test("a prompt opens no ticket pane in Orchestrator's tab, whose worktree is named for the epic", async ($, on) => {
  const disk: Record<string, string> = {
    'run-STARK-10.json': JSON.stringify({ epic: 'STARK-10', session: 'orchestrator', tickets: ['STARK-1'] }),
    'STARK-10.json': ticket('STARK-10', 'pr'),
  }
  const seen = promptStage(on, disk, '/r/.claude/worktrees/STARK-10', 'orchestrator')
  const clock = mock.clock(on, { now: T0 })
  await $.session.start({ cwd: '/r/.claude/worktrees/STARK-10', surface: 'terminal', isInteractive: true })
  await clock.advance(1000)
  await $.prompt.submit(typed('/orchestrator start STARK-10', { name: 'orchestrator', args: 'start STARK-10' }))
  await $.prompt.submit(typed('go on'))
  await $.prompt.submit(EXECUTOR_LAUNCH)
  expect(seen.opens).toEqual(['orchestrator-board'])
})

test('a prompt opens no ticket pane in a worktree not named for a ticket, a launch prompt too', async ($, on) => {
  const seen = promptStage(on, { 'STARK-1.json': ticket('STARK-1', 'pr') }, '/r/.claude/worktrees/mods', 'me')
  const clock = mock.clock(on, { now: T0 })
  await $.session.start({ cwd: '/r/.claude/worktrees/mods', surface: 'terminal', isInteractive: true })
  await clock.advance(1000)
  await $.prompt.submit(EXECUTOR_LAUNCH)
  await $.prompt.submit(typed('go on'))
  expect(seen.opens).toEqual([])
})

/** A log file's text: one `{at, text}` a line, `minutesAgo` before T0. */
const logFile = (...steps: [number, string][]) =>
  steps.map(([minutesAgo, text]) => `${JSON.stringify({ at: new Date(T0 - minutesAgo * MIN).toISOString(), text })}\n`).join('')
/** T0 less `minutesAgo`, as the Log tab writes a local time. */
const clockAt = (minutesAgo: number) => {
  const d = new Date(T0 - minutesAgo * MIN)
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

test("the ticket pane's Log tab shows the ticket's steps newest first", async ($, on) => {
  const long = 'Taught the board to show a list of the big steps each helper did, in short and plain words, one a line.'
  const disk: Record<string, string> = {
    'STARK-1.json': ticket('STARK-1', 'pr'),
    'STARK-1.log.jsonl': `${logFile([30, 'Read the job: show what each helper did, in plain words.'], [12, long])}{"at": "2026-10`,
    // Another ticket's log is not this tab's to read.
    'STARK-2.log.jsonl': logFile([5, 'Not this ticket.']),
  }
  textOnly(on)
  const seen = stage(on, disk, { session: 'w', root: WORKTREE })
  const clock = mock.clock(on, { now: T0 })
  await $.session.start({ cwd: WORKTREE, surface: 'terminal', isInteractive: true })
  await clock.advance(1000)

  const pane = await $.ui.mount(TICKET_PANE)
  expect(await pane.find({ type: 'Text', text: /^Log$/ })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: '📜 What got done' })).toBeUndefined()
  await pane.press({ key: 'tab-log' })
  expect(await pane.find({ type: 'Text', text: '📜 What got done' })).toBeDefined()
  const texts = (await pane.findAll({ type: 'Text' })).map(t => t.text)
  const cutLong = `${long.split(' ').slice(0, 20).join(' ')}…`
  // Newest first, each after its local time; a line past 20 words is cut at the 20th.
  expect(texts.indexOf(cutLong)).toBeGreaterThan(-1)
  expect(texts.indexOf(cutLong)).toBeLessThan(texts.indexOf('Read the job: show what each helper did, in plain words.'))
  expect(texts[texts.indexOf(cutLong) - 1]).toBe(clockAt(12))
  expect(texts[texts.indexOf('Read the job: show what each helper did, in plain words.') - 1]).toBe(clockAt(30))
  // A half-written last line draws nothing, and the ticket pane names no one: every step is its worker's.
  expect(texts.filter(t => /^\d\d:\d\d$/.test(t))).toHaveLength(2)
  expect(texts).not.toContain('Not this ticket.')
  expect(texts).not.toContain('Orchestrator')
  expect(seen.reads).toContain(`${DIR}/STARK-1.log.jsonl`)
  expect(seen.reads).not.toContain(`${DIR}/STARK-2.log.jsonl`)
  // Counts and elapsed times only: nothing forecasts the time left.
  expect(await pane.find({ type: 'Text', text: /left|ETA|~\d/ })).toBeUndefined()
})

test("the ticket pane's Log tab says who writes the steps before the first one", async ($, on) => {
  stage(on, { 'STARK-1.json': ticket('STARK-1', 'ticket') }, { session: 'w', root: WORKTREE })
  const clock = mock.clock(on, { now: T0 })
  await $.session.start({ cwd: WORKTREE, surface: 'terminal', isInteractive: true })
  await clock.advance(1000)

  const pane = await $.ui.mount(TICKET_PANE)
  await pane.press({ key: 'tab-log' })
  expect(await pane.find({ type: 'Text', text: 'No step yet. The worker adds one line here at each big step.' })).toBeDefined()
})

test("the Orchestrator pane's Log tab merges Orchestrator's steps and each ticket's, newest first, each named for whose it is", async ($, on) => {
  const disk: Record<string, string> = {
    'run-STARK-10.json': JSON.stringify({ epic: 'STARK-10', session: 'orchestrator', tickets: ['STARK-1', 'STARK-2'] }),
    'run-STARK-10.log.jsonl': logFile([50, 'Started 2 jobs, with 2 helpers at once.'], [3, 'Checked the names job is really done.']),
    'STARK-1.json': ticket('STARK-1', 'closed', { title: 'bragi: say the names (slice 1 of 3)' }),
    'STARK-1.log.jsonl': logFile([45, 'Read the job.'], [8, 'The change is now in the main code.']),
    'STARK-2.json': ticket('STARK-2', 'pr', { title: 'bragi: read the words file (slice 2 of 3)' }),
    'STARK-2.log.jsonl': logFile([20, 'Made the change and asked for a check.']),
    // Another run's log is not this pane's to read.
    'run-STARK-20.log.jsonl': logFile([1, 'Another run.']),
  }
  const seen = stage(on, disk, { session: 'orchestrator', root: '/r/.claude/worktrees/STARK-10' })
  const clock = mock.clock(on, { now: T0 })
  await $.session.start({ cwd: '/r/.claude/worktrees/STARK-10', surface: 'terminal', isInteractive: true })
  await clock.advance(1000)

  const pane = await $.ui.mount(PANE)
  await pane.press({ key: 'tab-log' })
  const texts = (await pane.findAll({ type: 'Text' })).map(t => t.text)
  const order = [
    'Checked the names job is really done.',
    'The change is now in the main code.',
    'Made the change and asked for a check.',
    'Read the job.',
    'Started 2 jobs, with 2 helpers at once.',
  ].map(words => texts.indexOf(words))
  expect(order.every(i => i >= 0)).toBe(true)
  expect([...order].sort((a, b) => a - b)).toEqual(order)
  // Each step names whose it is over its words, after its local time.
  const at = (words: string) => texts.indexOf(words)
  expect([texts[at('Checked the names job is really done.') - 2], texts[at('Checked the names job is really done.') - 1]]).toEqual([
    clockAt(3),
    'Orchestrator',
  ])
  expect((await pane.find({ type: 'Text', text: clockAt(3) }))?.props.tabular).toBe(true)
  expect(texts[at('The change is now in the main code.') - 1]).toBe('Say the names')
  expect(texts[at('Made the change and asked for a check.') - 1]).toBe('Read the words file')
  expect(texts[at('Read the job.') - 1]).toBe('Say the names')
  // A ticket's step names it as its row does: `[id] name`, the id in its own color.
  expect(texts).toContain('[STARK-1] Say the names')
  expect((await pane.find({ type: 'Text', text: /^\[STARK-2\]$/ }))?.props.color).toBe('#c9b3f5')
  expect(texts).not.toContain('Another run.')
  expect(seen.reads).not.toContain(`${DIR}/run-STARK-20.log.jsonl`)
})

test("only Orchestrator's own steps take Orchestrator's color, even when a ticket's name reads Orchestrator", async ($, on) => {
  const disk: Record<string, string> = {
    'run-STARK-10.json': JSON.stringify({ epic: 'STARK-10', session: 'orchestrator', tickets: ['STARK-1'] }),
    'run-STARK-10.log.jsonl': logFile([5, 'Started 1 job.']),
    'STARK-1.json': ticket('STARK-1', 'pr', { title: 'orchestrator' }),
    'STARK-1.log.jsonl': logFile([2, 'Read the job.']),
  }
  stage(on, disk, { session: 'orchestrator', root: '/r/.claude/worktrees/STARK-10' })
  const clock = mock.clock(on, { now: T0 })
  await $.session.start({ cwd: '/r/.claude/worktrees/STARK-10', surface: 'terminal', isInteractive: true })
  await clock.advance(1000)

  const pane = await $.ui.mount(PANE)
  await pane.press({ key: 'tab-log' })
  const names = (await pane.findAll({ type: 'Text', text: /^Orchestrator$/ })).map(t => t.props.color)
  // Newest first: the ticket's step, then Orchestrator's own.
  expect(names).toEqual(['#b8bdd0', '#8ecae6'])
})

test('the Orchestrator pane counts the steps it leaves out, and names the files that hold them', async ($, on) => {
  const steps = Array.from({ length: 52 }, (_, i): [number, string] => [60 - i, `Step ${i + 1}.`])
  const disk: Record<string, string> = {
    'run-STARK-10.json': JSON.stringify({ epic: 'STARK-10', session: 'orchestrator', tickets: ['STARK-1'] }),
    'run-STARK-10.log.jsonl': logFile(...steps),
  }
  stage(on, disk, { session: 'orchestrator', root: '/r/.claude/worktrees/STARK-10' })
  const clock = mock.clock(on, { now: T0 })
  await $.session.start({ cwd: '/r/.claude/worktrees/STARK-10', surface: 'terminal', isInteractive: true })
  await clock.advance(1000)

  const pane = await $.ui.mount(PANE)
  await pane.press({ key: 'tab-log' })
  expect(await pane.find({ type: 'Text', text: /^Step 52\.$/ })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: /^Step 3\.$/ })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: /^Step 2\.$/ })).toBeUndefined()
  expect(
    await pane.find({
      type: 'Text',
      text: "2 older steps are not shown. Every step is in ~/.cache/stark-factory/run-STARK-10.log.jsonl and each ticket's .log.jsonl.",
    }),
  ).toBeDefined()
})

test("a run's log counts as its activity: /orchestrator-board shows the run whose log changed last", async ($, on) => {
  const disk: Record<string, string> = {
    'run-STARK-10.json': JSON.stringify({ epic: 'STARK-10', session: 'orchestrator-a', tickets: ['STARK-1'] }),
    'run-STARK-20.json': JSON.stringify({ epic: 'STARK-20', session: 'orchestrator-b', tickets: ['STARK-2'] }),
    'run-STARK-20.log.jsonl': logFile([1, 'Started 1 job.']),
  }
  const mtimes = { 'run-STARK-10.json': T0 - 10 * MIN, 'run-STARK-20.json': T0 - 20 * MIN, 'run-STARK-20.log.jsonl': T0 - MIN }
  stage(on, disk, { session: 'other', root: '/r', mtimes })
  const clock = mock.clock(on, { now: T0 })
  await $.session.start({ cwd: '/r', surface: 'terminal', isInteractive: true })
  await clock.advance(1000)
  await $.command.run(command('orchestrator-board'))

  const pane = await $.ui.mount(PANE)
  expect(await pane.find({ type: 'Text', text: runShown('STARK-20') })).toBeDefined()
})

test('a poll reads a log again only once it grew, and then shows the new step', async ($, on) => {
  const disk: Record<string, string> = {
    'STARK-1.json': ticket('STARK-1', 'pr'),
    'STARK-1.log.jsonl': logFile([30, 'Read the job.']),
  }
  const seen = stage(on, disk, { session: 'w', root: WORKTREE })
  const clock = mock.clock(on, { now: T0 })
  await $.session.start({ cwd: WORKTREE, surface: 'terminal', isInteractive: true })
  await clock.advance(1000)
  await clock.advance(1000)
  const logReads = () => seen.reads.filter(p => p === `${DIR}/STARK-1.log.jsonl`).length
  expect(logReads()).toBe(1)

  disk['STARK-1.log.jsonl'] += logFile([1, 'Made the change.'])
  await clock.advance(1000)
  expect(logReads()).toBe(2)
  const pane = await $.ui.mount(TICKET_PANE)
  await pane.press({ key: 'tab-log' })
  expect(await pane.find({ type: 'Text', text: 'Made the change.' })).toBeDefined()
})

test('the Orchestrator pane draws its Overview as SVG on the desktop surface, and a press there writes the run settings', async ($, on) => {
  const iso = (minutesAgo: number) => new Date(T0 - minutesAgo * MIN).toISOString()
  const disk: Record<string, string> = {
    'run-STARK-10.json': JSON.stringify({ epic: 'STARK-10', session: 'orchestrator', tickets: ['STARK-1', 'STARK-2', 'STARK-3'] }),
    'STARK-1.json': ticket('STARK-1', 'pr', { title: 'bragi: read the words file (slice 2 of 3)' }),
    // Its worker's tab is open, and it made calls 3 minutes ago.
    'STARK-1.beat.json': JSON.stringify({
      updated: iso(1),
      lastActivity: iso(1),
      running: null,
      minutes: [{ at: Math.floor((T0 - 3 * MIN) / MIN), calls: 5, fails: 1 }],
      recent: [],
      surface: SURFACE,
    }),
    'STARK-3.json': ticket('STARK-3', 'closed', { title: 'bragi: speak the hints' }),
  }
  const seen = stage(on, disk, { session: 'orchestrator', root: '/r/.claude/worktrees/STARK-10' })
  // Done tickets last, so the list draws its groups.
  mock.store(on, { doneLast: true })
  const clock = mock.clock(on, { now: T0 })
  await $.session.start({ cwd: '/r/.claude/worktrees/STARK-10', surface: 'desktop', isInteractive: true })
  await clock.advance(1000)

  const pane = await $.ui.mount({ ...PANE, surface: 'desktop' })
  // The pane opens on its two questions, each with a short answer: the run has no title, so its id says what it works on.
  const texts = (await pane.findAll({ type: 'Text' })).map(t => String(t.text))
  const after = (words: string) => texts[texts.indexOf(words) + 1]
  expect(after('What are we working on?')).toBe(' ● this run ')
  expect(texts[texts.indexOf('What are we working on?') + 2]).toBe('STARK-10')
  expect(texts[texts.indexOf('What are we working on?') + 3]).toBe('3 tickets in bragi · started 14:00, 0m ago')
  expect(after('What is happening now?')).toBe('1 of 3 tickets is shipped. 1 is in progress. 1 is not started.')
  expect((await pane.find({ type: 'Text', text: '1 of 3 tickets is shipped. 1 is in progress. 1 is not started.' }))?.props.bold).toBe(true)
  // No ticket is worth a look, and no log has a step yet.
  expect(await pane.find({ type: 'Text', text: /worth a look\.$/ })).toBeUndefined()
  expect(await pane.find({ type: 'Text', text: /^Last step/ })).toBeUndefined()
  expect(await pane.find({ type: 'Text', text: /draws in the terminal/ })).toBeUndefined()
  // The app's own theme, light or dark: theme keys, never the terminal's dark-only hex palette.
  expect((await pane.find({ type: 'Text', text: ' ● this run ' }))?.props).toMatchObject({ bold: true, backgroundColor: 'success', color: 'inverseText' })
  // The engine keeps no key on an Svg: each picture is found by its words, which every surface keeps.
  const pictures = async () => (await pane.findAll({ type: 'Svg' })).map(s => ({ alt: String(s.props.alt), source: String(s.props.source) }))
  // The run's counts and its bar are one picture, whose words say every count; the terminal's text bar is gone.
  // The run has no start yet, so no chart of the tickets done over it.
  const [run, pill, row, key, ...more] = await pictures()
  expect(run?.alt).toBe('1 done, 1 in progress, 1 not started. not started 1, ticket 0, PR 1, review 0, merge 0, done 1.')
  expect(run?.source).toContain('@media (prefers-color-scheme: dark)')
  expect(await pane.find({ type: 'Text', text: /^ █/ })).toBeUndefined()
  // A ticket in progress: its state a pill in its metro line's ink, then the line and its last hour in one picture.
  expect(pill?.alt).toBe('PR OPEN')
  expect(pill?.source).toContain('class="f-pr"')
  expect(row?.alt).toBe('Metro line: at PR. 5 calls in the last hour, 1 failed, 1 milestone.')
  // The key of the strips is a picture too, so its marks take the strips' inks; a done ticket draws no picture.
  expect(key?.alt).toBe('Last hour: calls a minute, failed, milestone, one long call.')
  expect(more).toEqual([])
  // An open tab's id is a framed native button, since a native button draws no Text color; the hint names it.
  expect((await pane.find({ type: 'Button', key: 'tab-STARK-1' }))?.props.plain).toBeUndefined()
  expect(await pane.find({ type: 'Text', text: "Select a name to see more, or an id's button to go to its tab." })).toBeDefined()
  await pane.press({ key: 'tab-STARK-1' })
  expect(focusRuns(seen)).toEqual([CMUX_FOCUS])
  // A ticket not started or done is one line: its id in the app's accent, its name dim, its state in words.
  expect((await pane.find({ type: 'Text', text: /^\[STARK-2\]$/ }))?.props.color).toBe('suggestion')
  expect((await pane.find({ type: 'Text', text: /^\[STARK-3\]$/ }))?.props.color).toBe('suggestion')
  expect((await pane.find({ type: 'Text', text: 'Speak the hints' }))?.props.color).toBe('inactive')
  // The groups keep the terminal's names.
  for (const name of ['In progress', 'To do', 'Done']) expect(await pane.find({ type: 'Text', text: name })).toBeDefined()
  // An opened row draws its line alone, and its hour as a chart with its axis below its words.
  await pane.press({ key: 'row-STARK-1' })
  expect((await pictures()).map(p => p.alt)).toEqual([
    run?.alt,
    'PR OPEN',
    'Metro line: at PR.',
    'Last hour, calls a minute: 5 calls in the last hour, 1 failed, 1 milestone.',
    'Last hour: calls a minute, failed, milestone, one long call.',
  ])
  expect(await pane.find({ type: 'Text', text: /^In this step since/ })).toBeDefined()
  await pane.press({ key: 'tab-settings' })
  // A setting's value draws in a frame: a Button that is not plain.
  expect((await pane.find({ type: 'Button', key: 'set-decide' }))?.props.plain).toBeUndefined()
  await pane.press({ key: 'set-decide' })
  expect(JSON.parse(disk['run-STARK-10.settings.json'] ?? '{}')).toMatchObject({ decideForMe: false })

  // The Pictures choice holds on the desktop too: Off, the Overview draws the text graphs.
  expect(await pane.find({ type: 'Text', text: 'The pane draws its graphs as pictures.' })).toBeDefined()
  await pane.press({ key: 'set-pictures' })
  expect(await pane.find({ type: 'Text', text: 'The pane draws its graphs as text.' })).toBeDefined()
  await pane.press({ key: 'tab-overview' })
  expect(await pane.findAll({ type: 'Svg' })).toEqual([])
  // The text Overview opens on the same card: the same answers, in the same order.
  const textTexts = (await pane.findAll({ type: 'Text' })).map(t => String(t.text))
  const textWork = textTexts.indexOf('What are we working on?')
  expect(textTexts.slice(textWork, textWork + 6)).toEqual(texts.slice(texts.indexOf('What are we working on?'), texts.indexOf('What are we working on?') + 6))
  expect(textTexts[textWork + 4]).toBe('What is happening now?')
  expect(await pane.find({ type: 'Text', text: / done · \d+ in progress · / })).toBeUndefined()
  expect((await pane.find({ type: 'Text', text: /^ +ticket PR +review/ }))?.props.mono).toBe(true)
})

test('the ticket pane draws its Overview as SVG on the desktop surface, under two questions and their answers', async ($, on) => {
  const disk: Record<string, string> = {
    'run-STARK-10.json': JSON.stringify({ epic: 'STARK-10', session: 'orchestrator', tickets: ['STARK-1'] }),
    'STARK-1.json': ticket('STARK-1', 'pr', { title: 'bragi: read the words file (slice 2 of 3)' }),
    'STARK-1.beat.json': JSON.stringify({
      session: 'w',
      lastActivity: new Date(T0 - MIN).toISOString(),
      running: null,
      minutes: [{ at: Math.floor(T0 / MIN) - 2, calls: 4, fails: 1 }],
      recent: [false, true],
    }),
    'STARK-1.log.jsonl': logFile([30, 'Read the job.'], [5, 'Opened the PR.']),
  }
  stage(on, disk, { session: 'w', root: WORKTREE })
  const clock = mock.clock(on, { now: T0 })
  await $.session.start({ cwd: WORKTREE, surface: 'desktop', isInteractive: true })
  await clock.advance(1000)

  const desk = { ...TICKET_PANE, surface: 'desktop' } as const
  const pane = await $.ui.mount(desk)
  // The pane opens on its two questions, each with a short answer: the ticket's name, then its id, repo, slice, start and epic.
  const textsOf = async (p: typeof pane) => (await p.findAll({ type: 'Text' })).map(t => String(t.text))
  const texts = await textsOf(pane)
  const work = texts.indexOf('What are we working on?')
  expect(texts.slice(work + 1, work + 4)).toEqual([
    'Read the words file',
    `STARK-1 in bragi · slice 2 of 3 · started ${clockAt(30)}, 30m ago`,
    'Part of STARK-10',
  ])
  expect((await pane.find({ type: 'Text', text: 'Read the words file' }))?.props.bold).toBe(true)
  // Where the ticket is, whether it needs the person, the next step of the spine and the newest step of its log.
  const status = texts.indexOf('What is happening now?')
  expect(texts.slice(status + 1, status + 5)).toEqual([
    'The PR is open. It has been at this step for 10m.',
    '🌿 Nothing needs you right now.',
    'Next step: review the PR.',
    `Last step, ${clockAt(5)}: Opened the PR.`,
  ])
  expect((await pane.find({ type: 'Text', text: 'The PR is open. It has been at this step for 10m.' }))?.props.bold).toBe(true)
  // The app's own theme, light or dark: theme keys, never the terminal's dark-only hex palette.
  expect((await pane.find({ type: 'Text', text: '🌿 Nothing needs you right now.' }))?.props.color).toBe('success')
  expect((await pane.find({ type: 'Text', text: /^STARK-1 in bragi/ }))?.props.color).toBe('inactive')
  // The engine keeps no key on an Svg: each picture is found by its words, which every surface keeps.
  const picturesOf = async (p: typeof pane) => (await p.findAll({ type: 'Svg' })).map(s => ({ alt: String(s.props.alt), source: String(s.props.source) }))
  // The state as a pill in its metro line's ink, the line alone, then the last hour as a chart and the key of its marks.
  const [pill, row, chart, key, ...more] = await picturesOf(pane)
  expect(pill?.alt).toBe('PR OPEN')
  expect(pill?.source).toContain('class="f-pr"')
  expect(row?.alt).toBe('Metro line: at PR.')
  expect(chart?.alt).toBe('Last hour, calls a minute: 4 calls in the last hour, 1 failed, 1 milestone.')
  expect(key?.alt).toBe('Last hour: calls a minute, failed, milestone, one long call.')
  expect(more).toEqual([])
  // Each picture of a card is drawn as wide as the card holds: the pane's 80 columns less the card's five.
  for (const p of [row, chart, key]) {
    expect(p?.source).toContain(`<svg xmlns="http://www.w3.org/2000/svg" width="${Math.round(75 * 8.8)}" `)
    expect(p?.source).toContain('@media (prefers-color-scheme: dark)')
  }
  // The pill's time stands beside it, and the cards have plain names: no emoji header, and no text graph.
  expect(await pane.find({ type: 'Text', text: '10m' })).toBeDefined()
  for (const name of ['Where it is', 'Activity']) expect((await pane.find({ type: 'Text', text: name }))?.props.bold).toBe(true)
  expect(await pane.find({ type: 'Text', text: '4 tool calls in the last 15 minutes.' })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: /^ +ticket PR +review/ })).toBeUndefined()
  expect(await pane.find({ type: 'Text', text: /^Last hour {2}/ })).toBeUndefined()
  expect(await pane.find({ type: 'Text', text: /draws in the terminal/ })).toBeUndefined()
  // Counts and elapsed times only: nothing forecasts the time left.
  expect(await pane.find({ type: 'Text', text: /left|ETA|~\d/ })).toBeUndefined()
  await pane.unmount()

  // A hold: the answer names it, says the ticket is worth a look, and gives the setting that clears it.
  disk['STARK-1.json'] = ticket('STARK-1', 'review', { title: 'bragi: read the words file (slice 2 of 3)', hold: 'merge' })
  await clock.advance(1000)
  const held = await $.ui.mount(desk)
  const heldTexts = await textsOf(held)
  const heldStatus = heldTexts.indexOf('What is happening now?')
  expect(heldTexts.slice(heldStatus + 1, heldStatus + 5)).toEqual([
    'The PR is in review. Your settings hold the merge. It has been at this step for 10m.',
    'It is worth a look.',
    'Set Merge when checks pass to On in Settings, and the worker merges.',
    'Next step: wait for your merge OK.',
  ])
  expect((await held.find({ type: 'Text', text: 'It is worth a look.' }))?.props.color).toBe('warning')
  // Its pill takes the amber ink, with its flag before it and its hold and time after.
  const [heldPill, heldRow] = await picturesOf(held)
  expect(heldPill?.alt).toBe('HELD')
  expect(heldPill?.source).toContain('class="t-amber"')
  expect(heldRow?.alt).toBe('Metro line: at review.')
  expect(await held.find({ type: 'Text', text: '✋' })).toBeDefined()
  expect(await held.find({ type: 'Text', text: 'merge · 10m' })).toBeDefined()

  // The Pictures choice holds on the desktop too: Off, the Overview draws the text graphs, in the app's theme keys,
  // under the same card of two questions.
  await held.press({ key: 'tab-settings' })
  await held.press({ key: 'set-pictures' })
  await held.press({ key: 'tab-overview' })
  expect(await held.findAll({ type: 'Svg' })).toEqual([])
  const textTexts = await textsOf(held)
  const textWork = textTexts.indexOf('What are we working on?')
  expect(textTexts.slice(textWork + 1, textWork + 3)).toEqual(['Read the words file', expect.stringMatching(/^STARK-1 in bragi · slice 2 of 3 · started /)])
  const textNow = textTexts.indexOf('What is happening now?')
  expect(textTexts.slice(textNow + 1, textNow + 5)).toEqual(heldTexts.slice(heldStatus + 1, heldStatus + 5))
  expect(await held.find({ type: 'Text', text: '✋  HELD  · merge · 10m' })).toBeDefined()
  expect(await inkOf(held, /^ HELD $/)).toMatchObject({ backgroundColor: 'warning', color: 'inverseText' })
  expect((await held.find({ type: 'Text', text: /^STARK-1 in bragi · slice 2 of 3 · started / }))?.props.color).toBe('inactive')
  expect((await held.find({ type: 'Text', text: 'It is worth a look.' }))?.props.color).toBe('warning')
  expect((await held.find({ type: 'Text', text: /^ +ticket PR +review/ }))?.props.mono).toBe(true)
  expect(await held.find({ type: 'Text', text: /^Last hour {2}.+ {2}now$/ })).toBeDefined()
  expect(await held.find({ type: 'Text', text: /^🙋 Worth a look$|^\[STARK-1\]/ })).toBeUndefined()
})

/** The four counts a model request reports, and the model that answered. */
const usageOf = (model: string, input: number, output: number, cacheRead: number, cacheWrite: number) => ({
  input_tokens: input,
  output_tokens: output,
  cache_read_input_tokens: cacheRead,
  cache_creation_input_tokens: cacheWrite,
  model,
})

/**
 * The engine's own answers beneath the mod for the events the stats count:
 * each model request answers with the usage the test queued, each prompt and
 * skill enters as sent, and a Bash `false` fails.
 */
function engineAnswers(on: On, usages: ReturnType<typeof usageOf>[]) {
  on('turn.step', async function* (_$, e) {
    return { turnId: e.turnId, index: e.index, answer: '', toolUses: [], stopReason: 'end_turn' as const, usage: usages.shift() ?? null }
  })
  on('prompt.submit', (_$, e) => ({ text: e.text }))
  on('command.run', () => ({ text: '' }))
  on('tool.call', (_$, e) => (e.tool === 'Bash' && e.command === 'false' ? { result: {}, isError: true } : { result: {} }))
}

/** One model request, read to its end as the engine reads it. */
async function request(stream: AsyncGenerator<unknown, unknown> & { result: Promise<unknown> }) {
  for await (const _ of stream) {
    // The request streams its chunks; the stats read only its end.
  }
  await stream.result
}

/** A stats file a worker or Orchestrator wrote, as the mod writes it. */
const statsText = (session: string, fields: Record<string, unknown>) =>
  JSON.stringify({
    session,
    since: new Date(T0 - 60 * MIN).toISOString(),
    updated: new Date(T0 - MIN).toISOString(),
    model: null,
    effort: null,
    requests: 0,
    tokens: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
    models: {},
    prompts: { operator: 0, peer: 0, other: 0 },
    sent: 0,
    launches: 0,
    reviews: 0,
    tools: {},
    git: null,
    ...fields,
  })

test("a worker's tab counts its requests, prompts, calls and reviews, writes its stats file, and drops it with its ticket file", async ($, on) => {
  const disk: Record<string, string> = { 'STARK-1.json': ticket('STARK-1', 'review', { pr: 'https://github.com/o/r/pull/9' }) }
  const seen = stage(on, disk, { session: 'w', root: WORKTREE })
  const clock = mock.clock(on, { now: T0 })
  engineAnswers(on, [usageOf('claude-opus-5-5', 1200, 3400, 56_000, 7800), usageOf('claude-haiku-5-5', 10, 20, 30, 40)])
  await $.session.start({ cwd: WORKTREE, surface: 'terminal', isInteractive: true })

  await request($.turn.step({ turnId: 't1', index: 0, model: 'claude-opus-5-5', effort: 'xhigh', messageCount: 1 }))
  // A subagent's request adds its tokens, and leaves the main loop's model and effort.
  await request($.turn.step({ turnId: 't2', index: 0, model: 'claude-haiku-5-5', messageCount: 1, agentId: 'a1' }))
  await $.prompt.submit({ text: 'go on', wait: false, origin: { kind: 'composer' } })
  await $.prompt.submit({ text: 'unblocked', wait: false, origin: { kind: 'peer' } })
  await $.prompt.submit({ text: 'a task ended', wait: false, isMeta: true, origin: { kind: 'task-notification' } })
  await $.tool.call({ tool: 'Bash', command: "muxctl msg send --to orchestrator --kind note -- 'done'" })
  await $.tool.call({ tool: 'Bash', command: 'false' })
  await $.tool.call({ tool: 'Read', file_path: '/r/a.ts' })
  // A review round typed, and one the model runs with the Skill tool; another skill or command is none.
  await $.command.run(command('code-review'))
  await $.command.run(command('simplify'))
  await $.tool.call({ tool: 'Skill', skill: 'code-review', args: 'xhigh --fix' })
  await $.tool.call({ tool: 'Skill', skill: 'simplify' })
  await clock.advance(1000)

  const written = JSON.parse(disk['STARK-1.stats.json'] ?? '{}')
  expect(written).toMatchObject({
    session: 'w',
    model: 'claude-opus-5-5',
    effort: 'xhigh',
    requests: 2,
    tokens: { input: 1210, output: 3420, cacheRead: 56_030, cacheWrite: 7840 },
    prompts: { operator: 1, peer: 1, other: 1 },
    sent: 1,
    launches: 0,
    reviews: 2,
    tools: { Bash: { calls: 2, fails: 1 }, Read: { calls: 1, fails: 0 }, Skill: { calls: 2, fails: 0 } },
  })
  expect(written.models['claude-haiku-5-5']).toEqual({ input: 10, output: 20, cacheRead: 30, cacheWrite: 40, requests: 1 })

  const pane = await $.ui.mount(TICKET_PANE)
  expect(await pane.find({ type: 'Text', text: /^Stats$/ })).toBeDefined()
  await pane.press({ key: 'tab-stats' })
  expect(await pane.find({ type: 'Text', text: '📊 Stats for STARK-1' })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: /Counted since \d\d:\d\d\.$/ })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: /^ {2}input +1,210$/ })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: /^ {2}cache read +56k$/ })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: /^ {2}PRs opened +1$/ })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: /^ {2}PRs merged +0$/ })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: /^ {2}prompts from you +1$/ })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: /^ {2}Bash +2 calls · 1 failed$/ })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: 'claude-opus-5-5 · xhigh' })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: '  claude-haiku-5-5: 1 request, 20 output tokens' })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: /^ {2}Read +1 call$/ })).toBeDefined()
  // Git cannot read this worktree here: no change reads 0, with no sign.
  expect(await pane.find({ type: 'Text', text: /^ {2}lines added +0$/ })).toBeDefined()
  // One column: no head row, no Orchestrator.
  expect(await pane.find({ type: 'Text', text: /Whole run/ })).toBeUndefined()

  delete disk['STARK-1.json']
  await clock.advance(1000)
  expect(seen.runs).toContainEqual(['rm', '-f', `${DIR}/STARK-1.stats.json`])
})

test('a relaunch on the same ticket adds its counts to the ones the stats file held, and reads that file once', async ($, on) => {
  const kept = statsText('old', {
    model: 'claude-opus-5-5',
    effort: 'high',
    requests: 5,
    tokens: { input: 500, output: 600, cacheRead: 700, cacheWrite: 800 },
    tools: { Bash: { calls: 4, fails: 1 } },
    git: { added: 12, removed: 3, commits: 2 },
  })
  const disk: Record<string, string> = { 'STARK-1.json': ticket('STARK-1', 'pr'), 'STARK-1.stats.json': kept }
  const seen = stage(on, disk, { session: 'w', root: WORKTREE })
  const clock = mock.clock(on, { now: T0 })
  engineAnswers(on, [usageOf('claude-opus-5-5', 1, 2, 3, 4)])
  await $.session.start({ cwd: WORKTREE, surface: 'terminal', isInteractive: true })
  await request($.turn.step({ turnId: 't1', index: 0, model: 'claude-opus-5-5', effort: 'medium', messageCount: 1 }))
  await $.tool.call({ tool: 'Bash', command: 'ls' })
  await clock.advance(1000)
  await clock.advance(1000)
  await clock.advance(5000)

  const written = JSON.parse(disk['STARK-1.stats.json'] ?? '{}')
  expect(written).toMatchObject({
    session: 'w',
    since: new Date(T0 - 60 * MIN).toISOString(),
    effort: 'medium',
    requests: 6,
    tokens: { input: 501, output: 602, cacheRead: 703, cacheWrite: 804 },
    tools: { Bash: { calls: 5, fails: 1 } },
    // Git cannot read this worktree here: the lines the file kept stand.
    git: { added: 12, removed: 3, commits: 2 },
  })
  expect(seen.reads.filter(path => path.endsWith('STARK-1.stats.json'))).toHaveLength(1)
})

test("Orchestrator's tab writes its own stats file, and the Orchestrator pane's Stats tab adds each ticket's to Orchestrator's", async ($, on) => {
  const disk: Record<string, string> = {
    'run-STARK-10.json': JSON.stringify({ epic: 'STARK-10', session: 'orchestrator', tickets: ['STARK-1', 'STARK-2', 'STARK-3'] }),
    'STARK-1.json': ticket('STARK-1', 'closed', { pr: 'https://github.com/o/r/pull/1' }),
    'STARK-1.stats.json': statsText('w1', {
      model: 'claude-opus-5-5',
      effort: 'xhigh',
      requests: 40,
      tokens: { input: 9000, output: 30_000, cacheRead: 2_000_000, cacheWrite: 90_000 },
      models: { 'claude-opus-5-5': { input: 9000, output: 30_000, cacheRead: 2_000_000, cacheWrite: 90_000, requests: 40 } },
      prompts: { operator: 0, peer: 2, other: 1 },
      sent: 3,
      reviews: 1,
      tools: { Bash: { calls: 30, fails: 2 }, Edit: { calls: 12, fails: 0 } },
      git: { added: 234, removed: 20, commits: 3 },
    }),
    // A Codex worker: a ticket file, and no stats file.
    'STARK-2.json': ticket('STARK-2', 'pr', { pr: 'https://github.com/o/r/pull/2' }),
  }
  const seen = stage(on, disk, { session: 'orchestrator', root: '/r/.claude/worktrees/STARK-10' })
  const clock = mock.clock(on, { now: T0 })
  engineAnswers(on, [usageOf('claude-opus-5-5', 1000, 2000, 300_000, 4000)])
  await $.session.start({ cwd: '/r/.claude/worktrees/STARK-10', surface: 'terminal', isInteractive: true })
  await request($.turn.step({ turnId: 't1', index: 0, model: 'claude-opus-5-5', effort: 'high', messageCount: 1 }))
  await $.prompt.submit({ text: '/orchestrator start STARK-10', wait: false, origin: { kind: 'composer' } })
  await $.tool.call({ tool: 'Bash', command: 'valkyrie executor STARK-1 --json' })
  await $.tool.call({ tool: 'Bash', command: 'valkyrie executor STARK-2 --agent codex --json' })
  await clock.advance(1000)

  expect(JSON.parse(disk['run-STARK-10.stats.json'] ?? '{}')).toMatchObject({
    session: 'orchestrator',
    requests: 1,
    launches: 2,
    prompts: { operator: 1, peer: 0, other: 0 },
    git: null,
  })

  const pane = await $.ui.mount(PANE)
  await pane.press({ key: 'tab-stats' })
  expect(await pane.find({ type: 'Text', text: '📊 Stats for STARK-10' })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: /^ +Orchestrator +Whole run$/ })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: /^ {2}input +1,000 +10k$/ })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: /^ {2}cache read +300k +2\.3M$/ })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: /^ {2}lines added +— +\+234$/ })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: /^ {2}PRs opened +— +2$/ })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: /^ {2}PRs merged +— +1$/ })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: /^ {2}workers launched +2 +2$/ })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: /^ {2}from other sessions +0 +2$/ })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: 'Most used tools, whole run' })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: /^ {2}Bash +32 calls · 2 failed$/ })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: 'claude-opus-5-5 · high' })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: 'claude-opus-5-5 · xhigh' })).toBeDefined()
  // STARK-2 started on Codex and wrote no stats; STARK-3 has not started, so it has nothing to count.
  expect(
    await pane.find({ type: 'Text', text: 'One ticket has no stats: a Codex worker, a session without the mod, or no worker in this run.' }),
  ).toBeDefined()
  expect(await pane.find({ type: 'Text', text: '[STARK-2]' })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: '[STARK-3]' })).toBeUndefined()

  // Orchestrator deletes its run file at the end: its stats file goes with it.
  delete disk['run-STARK-10.json']
  await clock.advance(1000)
  expect(seen.runs).toContainEqual(['rm', '-f', `${DIR}/run-STARK-10.stats.json`])
})

test('/orchestrator-board in another session reads the stats files and writes none of its own', async ($, on) => {
  const disk: Record<string, string> = {
    'run-ORCHESTRATOR-5.json': JSON.stringify({ epic: 'ORCHESTRATOR-5', session: 'orchestrator', tickets: ['STARK-1'] }),
    'STARK-1.json': ticket('STARK-1', 'pr'),
  }
  const seen = stage(on, disk, { session: 'other', root: '/r' })
  const clock = mock.clock(on, { now: T0 })
  engineAnswers(on, [usageOf('claude-opus-5-5', 1, 2, 3, 4)])
  await $.session.start({ cwd: '/r', surface: 'terminal', isInteractive: true })
  await request($.turn.step({ turnId: 't1', index: 0, model: 'claude-opus-5-5', effort: 'high', messageCount: 1 }))
  await $.command.run(command('orchestrator-board'))
  await clock.advance(1000)

  const pane = await $.ui.mount(PANE)
  await pane.press({ key: 'tab-stats' })
  expect(
    await pane.find({ type: 'Text', text: "No stats yet. The mod counts in Orchestrator's tab and in each worker's tab, once each has the mod." }),
  ).toBeDefined()
  expect(await pane.find({ type: 'Text', text: '[STARK-1]' })).toBeDefined()
  // This session is neither Orchestrator's nor a worker's: it writes no stats file.
  expect(seen.runs.filter(argv => argv[0] === 'mv')).toEqual([])
  expect(Object.keys(disk).filter(name => name.endsWith('.stats.json'))).toEqual([])
})

test('after a reload, a /orchestrator-board tab keeps showing its run, drawn from the files as they are now', async ($, on) => {
  const old: Record<string, string> = {
    'run-ORCHESTRATOR-5.json': JSON.stringify({ epic: 'ORCHESTRATOR-5', session: 'orchestrator', tickets: ['STARK-1'] }),
    'STARK-1.json': ticket('STARK-1', 'pr'),
    'STARK-1.stats.json': statsText('w1', { requests: 1, tokens: { input: 7, output: 0, cacheRead: 0, cacheWrite: 0 } }),
  }
  // What the load before the reload drew, still in the session's state.
  const stale = buildBoard('other', '', T0 - MIN, old, new Map(), {})
  const disk: Record<string, string> = {
    ...old,
    'STARK-1.stats.json': statsText('w1', { requests: 9, tokens: { input: 4321, output: 0, cacheRead: 0, cacheWrite: 0 } }),
  }
  stage(on, disk, { session: 'other', root: '/r' })
  // The session's state as the load before the reload left it: its /orchestrator-board ask and the board it drew.
  const seeded = new Set<string>()
  on('state.get', (_$, e, next) => {
    if (seeded.has(e.key)) return next(e)
    if (e.key === 'wanted') {
      seeded.add(e.key)
      return { value: { value: true, version: 1 } }
    }
    if (e.key !== 'board') return next(e)
    seeded.add(e.key)
    return { value: { value: { shape: 'board-8', value: stale }, version: 1 } }
  })
  const clock = mock.clock(on, { now: T0 })
  // No /orchestrator-board in this load: the reload started the module over.
  await $.session.start({ cwd: '/r', surface: 'terminal', isInteractive: true })
  await clock.advance(1000)

  const pane = await $.ui.mount(PANE)
  await pane.press({ key: 'tab-stats' })
  expect(await pane.find({ type: 'Text', text: /^ {2}input +0 +4,321$/ })).toBeDefined()
})

test('the Stats tab draws on the desktop surface too', async ($, on) => {
  const disk: Record<string, string> = { 'STARK-1.json': ticket('STARK-1', 'pr') }
  stage(on, disk, { session: 'w', root: WORKTREE })
  const clock = mock.clock(on, { now: T0 })
  engineAnswers(on, [usageOf('claude-opus-5-5', 1, 2, 3, 4)])
  await $.session.start({ cwd: WORKTREE, surface: 'desktop', isInteractive: true })
  await request($.turn.step({ turnId: 't1', index: 0, model: 'claude-opus-5-5', effort: 'high', messageCount: 1 }))
  await clock.advance(1000)

  const pane = await $.ui.mount({ ...TICKET_PANE, surface: 'desktop' })
  await pane.press({ key: 'tab-stats' })
  const row = await pane.find({ type: 'Text', text: /^ {2}output +2$/ })
  // The columns line up in the desktop's fixed-width face.
  expect(row?.props.mono).toBe(true)
})

test("a PR number GitHub does not know keeps the repo's other PRs and names the error", async ($, on) => {
  const seen = stage(on, { ...GH_RUN }, { session: 'orchestrator', root: '/r/.claude/worktrees/STARK-10' })
  // `gh` exits 1 on a GraphQL error, yet prints the PRs it found.
  const { p446 } = ANSWER.data.repository
  seen.gh = {
    exitCode: 1,
    stdout: JSON.stringify({ data: { repository: { p446, p447: null } }, errors: [{ type: 'NOT_FOUND', path: ['repository', 'p447'] }] }),
    stderr: 'gh: Could not resolve to a PullRequest with the number of 447.',
  }
  seen.isPlaced = true
  const clock = mock.clock(on, { now: Date.parse('2026-11-01T14:43:30Z') })
  await $.session.start({ cwd: '/r/.claude/worktrees/STARK-10', surface: 'terminal', isInteractive: true })
  await clock.advance(1000)
  const pane = await $.ui.mount(PANE)
  await pane.press({ key: 'tab-github' })
  await clock.advance(1000)
  await clock.advance(1000)

  expect(await pane.find({ type: 'Text', text: /^PR #446  MERGED / })).toBeDefined()
  expect(
    await pane.find({
      type: 'Text',
      text: /^21StarkCom\/bifrost: GitHub answered at \d\d:\d\d with an error: gh: Could not resolve to a PullRequest with the number of 447\.$/,
    }),
  ).toBeDefined()
  expect(await pane.find({ type: 'Text', text: 'Waiting for GitHub:' })).toBeDefined()
})

const SUPERVISOR_PANE = { ...PANE, requestId: 'supervisor-board', props: { ...PANE.props, title: 'Supervisor' } } as const

test("Supervisor's tab opens its board: one row per epic, a blocked ticket worth a look, and settings it writes whole", async ($, on) => {
  const disk: Record<string, string> = {
    'supervisor-SUPERVISOR-1.json': JSON.stringify({
      session: 'sg',
      epics: ['STARK-1', 'STARK-2'],
      orchestrators: {
        'STARK-1': { launch: 'STARK-1', session: 'aaaaaaaa-1', state: 'reported' },
        'STARK-2': { launch: 'STARK-2', session: 'bbbbbbbb-2', state: 'live' },
      },
      settings: { maxWorkers: 4, parallel: 1, executorAgent: 'claude', followUps: true, decideForMe: true },
    }),
    'run-STARK-1.json': JSON.stringify({ epic: 'STARK-1', session: 'aaaaaaaa-1', tickets: ['STARK-11', 'STARK-12', 'STARK-13'] }),
    'run-STARK-2.json': JSON.stringify({ epic: 'STARK-2', session: 'bbbbbbbb-2', tickets: ['STARK-21', 'STARK-22'] }),
    'STARK-11.json': ticket('STARK-11', 'closed'),
    'STARK-12.json': ticket('STARK-12', 'closed'),
    'STARK-13.json': ticket('STARK-13', 'closed'),
    'STARK-21.json': ticket('STARK-21', 'closed'),
    'STARK-22.json': ticket('STARK-22', 'blocked'),
    'STARK-22.log.jsonl': `${JSON.stringify({ at: new Date(T0).toISOString(), text: 'Stopped: waits on a change in idun.' })}\n`,
  }
  textOnly(on)
  const seen = stage(on, disk, { session: 'sg', root: '/r' })
  const clock = mock.clock(on, { now: T0 })
  await $.session.start({ cwd: '/r', surface: 'terminal', isInteractive: true })
  await clock.advance(1000)
  await clock.advance(1000)
  expect(seen.opens).toEqual(['supervisor-board'])

  const pane = await $.ui.mount(SUPERVISOR_PANE)
  // With no Svg, the Overview opens on the desktop's card: the two questions, each over the same answers, in the same order.
  const texts = (await pane.findAll({ type: 'Text' })).map(t => String(t.text))
  const work = texts.indexOf('What are we working on?')
  expect(work).toBeGreaterThan(0)
  expect(texts.slice(work, work + 7)).toEqual([
    'What are we working on?',
    ' ● this run ',
    '2 epics in the run SUPERVISOR-1',
    expect.stringMatching(/^5 tickets · started \d\d:\d\d, 0m ago$/),
    'What is happening now?',
    '1 of 2 epics is done. 1 is blocked.',
    '1 blocked ticket is worth a look.',
  ])
  await cardWraps(pane, 7)
  expect((await pane.find({ type: 'Text', text: 'What is happening now?' }))?.props).toMatchObject({ bold: true, underline: true })
  expect((await pane.find({ type: 'Text', text: '2 epics in the run SUPERVISOR-1' }))?.props.bold).toBe(true)
  expect((await pane.find({ type: 'Text', text: '1 of 2 epics is done. 1 is blocked.' }))?.props.bold).toBe(true)
  expect((await pane.find({ type: 'Text', text: '1 blocked ticket is worth a look.' }))?.props.color).toBe('#e9c46a')
  // The card says the run's name and its counts, so no line under it says them again.
  expect(await pane.find({ type: 'Text', text: /^Supervisor · |epics done · / })).toBeUndefined()
  // The groups in order, Blocked before Done; each epic under its group's line.
  const lines = (await pane.findAll({ type: 'Text', text: /^ (Blocked|In work|Waiting|Done)$/ })).map(t => t.text)
  expect(lines).toEqual([' Blocked', ' Done'])
  expect(await pane.find({ type: 'Text', text: /^[█▏▎▍▌▋▊▉]+─+ {2}1 of 2 done · 1 blocked · Orchestrator  live $/ })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: '[STARK-1]' })).toBeDefined()
  // No Orchestrator session id, and no state emoji.
  expect(await pane.find({ type: 'Text', text: /bbbbbbbb|aaaaaaaa|⛔|✅/ })).toBeUndefined()
  expect(await pane.find({ type: 'Text', text: 'STARK-22 (STARK-2) is blocked: Stopped: waits on a change in idun.' })).toBeDefined()

  await pane.press({ key: 'tab-settings' })
  expect(await pane.find({ type: 'Text', text: 'Supervisor runs up to 1 Orchestrator at once.' })).toBeDefined()
  await pane.press({ key: 'set-parallel-more' })
  await pane.press({ key: 'set-decide' })
  expect(JSON.parse(disk['supervisor-SUPERVISOR-1.settings.json'] ?? '{}')).toEqual({
    maxWorkers: 4,
    parallel: 2,
    followUps: true,
    decideForMe: false,
  })
  expect(await pane.find({ type: 'Text', text: 'Supervisor runs up to 2 Orchestrators at once.' })).toBeDefined()
  await pane.unmount()

  // The supervisor file stays listed, but its read fails for one poll: the board stays.
  seen.failReads.add('supervisor-SUPERVISOR-1.json')
  await clock.advance(1000)
  const missed = await $.ui.mount(SUPERVISOR_PANE)
  await missed.press({ key: 'tab-overview' })
  expect(await missed.find({ type: 'Text', text: 'No Supervisor run' })).toBeUndefined()
  expect(await missed.find({ type: 'Text', text: '1 of 2 epics is done. 1 is blocked.' })).toBeDefined()
})

test('a tab whose session is no Supervisor opens no Supervisor board', async ($, on) => {
  const disk: Record<string, string> = {
    'supervisor-SUPERVISOR-1.json': JSON.stringify({ session: 'sg', epics: ['STARK-1'], orchestrators: {} }),
  }
  const seen = stage(on, disk, { session: 'other', root: '/r' })
  const clock = mock.clock(on, { now: T0 })
  await $.session.start({ cwd: '/r', surface: 'terminal', isInteractive: true })
  await clock.advance(1000)
  expect(seen.opens).toEqual([])
  const ran = await $.command.run(command('supervisor-board'))
  expect(JSON.stringify(ran)).toMatch(/no Supervisor run/)
})

/** A Supervisor run of two epics: STARK-1 ended, STARK-2 live with a PR in review. */
const supervisorDisk = (): Record<string, string> => ({
  'supervisor-SUPERVISOR-1.json': JSON.stringify({
    session: 'sg',
    epics: ['STARK-1', 'STARK-2'],
    orchestrators: {
      'STARK-1': { launch: 'STARK-1', session: 'aaaaaaaa-1', state: 'live' },
      'STARK-2': { launch: 'STARK-2', session: 'bbbbbbbb-2', state: 'live' },
    },
  }),
  'run-STARK-1.json': JSON.stringify({ epic: 'STARK-1', session: 'aaaaaaaa-1', tickets: ['STARK-11'] }),
  'run-STARK-1.stats.json': JSON.stringify({ session: 'aaaaaaaa-1', since: new Date(T0).toISOString(), busyMs: 600_000, openMs: 600_000, tools: { Bash: { calls: 7, fails: 0 } } }),
  'run-STARK-2.json': JSON.stringify({ epic: 'STARK-2', session: 'bbbbbbbb-2', tickets: ['STARK-21'] }),
  'STARK-11.json': ticket('STARK-11', 'closed', { pr: 'https://github.com/21StarkCom/bifrost/pull/446' }),
  'STARK-11.stats.json': JSON.stringify({ session: 'w', since: new Date(T0).toISOString(), busyMs: 1_800_000, tools: { Edit: { calls: 9, fails: 1 } }, git: { added: 681, removed: 120, commits: 3 } }),
  'STARK-21.json': ticket('STARK-21', 'review', { pr: 'https://github.com/21StarkCom/bifrost/pull/447' }),
})

test("Supervisor's tab writes its own stats, and Mega stats adds Supervisor's, the Orchestrators' and the workers' counts", async ($, on) => {
  const disk = supervisorDisk()
  stage(on, disk, { session: 'sg', root: '/r' })
  const clock = mock.clock(on, { now: T0 })
  await $.session.start({ cwd: '/r', surface: 'terminal', isInteractive: true })
  await clock.advance(1000)
  await clock.advance(6000)
  expect(JSON.parse(disk['supervisor-SUPERVISOR-1.stats.json'] ?? '{}')).toMatchObject({ session: 'sg' })

  const pane = await $.ui.mount(SUPERVISOR_PANE)
  expect(await pane.find({ type: 'Text', text: 'Mega stats' })).toBeDefined()
  await pane.press({ key: 'tab-stats' })
  expect(await pane.find({ type: 'Text', text: '📊 Mega stats for SUPERVISOR-1' })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: /^ +Supervisor +Orchestrators +Workers +Whole run$/ })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: 'By epic' })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: /^ +done +working +output +calls +lines +PRs merged$/ })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: /^ +1\/1 +40m +0 +16 +\+681 −120 +1\/1$/ })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: 'Orchestrator STARK-1' })).toBeDefined()
})

test("a narrow pane's By epic table drops calls, then output, and leaves out an epic with no Orchestrator yet", async ($, on) => {
  const disk = supervisorDisk()
  const run = JSON.parse(disk['supervisor-SUPERVISOR-1.json'] ?? '{}') as { epics: string[]; orchestrators: Record<string, unknown> }
  run.epics.push('STARK-3', 'STARK-4', 'STARK-5')
  run.orchestrators['STARK-3'] = { launch: null, session: null, state: 'queued' }
  // STARK-4's Orchestrator just started: its stats file, no run file yet. STARK-5's ended before this tab kept anything.
  run.orchestrators['STARK-4'] = { launch: 'STARK-4', session: 'dddddddd-4', state: 'live' }
  run.orchestrators['STARK-5'] = { launch: 'STARK-5', session: 'eeeeeeee-5', state: 'ended' }
  disk['supervisor-SUPERVISOR-1.json'] = JSON.stringify(run)
  disk['run-STARK-4.stats.json'] = JSON.stringify({ session: 'dddddddd-4', since: new Date(T0).toISOString(), busyMs: 300_000, openMs: 300_000, tools: { Bash: { calls: 4, fails: 0 } } })
  textOnly(on)
  stage(on, disk, { session: 'sg', root: '/r' })
  const clock = mock.clock(on, { now: T0 })
  await $.session.start({ cwd: '/r', surface: 'terminal', isInteractive: true })
  await clock.advance(1000)

  const wide = await $.ui.mount(SUPERVISOR_PANE)
  await wide.press({ key: 'tab-stats' })
  expect(await wide.find({ type: 'Text', text: /^ +done +working +output +calls +lines +PRs merged$/ })).toBeDefined()
  expect(await wide.find({ type: 'Text', text: /^ +STARK-3 / })).toBeUndefined()
  // Orchestrator counts with no ticket list: `—` done, the counts it has. Nothing known: `—` in each column, never a 0.
  expect(await wide.find({ type: 'Text', text: /^ +— +5m +0 +4 +0 +0\/0$/ })).toBeDefined()
  expect(await wide.find({ type: 'Text', text: /^ +— +— +— +— +— +—$/ })).toBeDefined()
  await wide.unmount()

  const narrow = await $.ui.mount({ ...SUPERVISOR_PANE, props: { ...SUPERVISOR_PANE.props, bodyColumns: 40 } })
  expect(await narrow.find({ type: 'Text', text: /^ +done +working +lines +PRs merged$/ })).toBeDefined()
  await narrow.press({ key: 'tab-overview' })
  expect(await narrow.find({ type: 'Text', text: /^ Waiting$/ })).toBeDefined()
  expect(await narrow.find({ type: 'Text', text: '2 of 5 epics are done. 2 are in work. 1 is waiting.' })).toBeDefined()
  expect(await narrow.find({ type: 'Text', text: 'no ticket list yet · Orchestrator  live ' })).toBeDefined()
})

test("Supervisor's GitHub tab asks only while placed and shown, and draws each epic's PRs and the newest activity", async ($, on) => {
  const seen = stage(on, supervisorDisk(), { session: 'sg', root: '/r' })
  seen.gh = { exitCode: 0, stdout: JSON.stringify(ANSWER), stderr: '' }
  const NOW = Date.parse('2026-11-01T14:43:30Z')
  const clock = mock.clock(on, { now: NOW })
  const asks = () => seen.runs.filter(argv => argv[0] === 'gh')
  await $.session.start({ cwd: '/r', surface: 'terminal', isInteractive: true })
  await clock.advance(1000)
  const pane = await $.ui.mount(SUPERVISOR_PANE)
  seen.isPlaced = true
  await clock.advance(1000)
  expect(asks()).toEqual([])
  seen.isPlaced = false
  await pane.press({ key: 'tab-github' })
  await clock.advance(5000)
  expect(asks()).toEqual([])

  seen.isPlaced = true
  await clock.advance(1000)
  expect(asks()).toHaveLength(1)
  expect((asks()[0]?.[4] ?? '').match(/p\d+: pullRequest/g)).toEqual(['p446: pullRequest', 'p447: pullRequest'])
  await clock.advance(1000)
  expect(await pane.find({ type: 'Text', text: '🐙 GitHub activity' })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: '2 PRs: 1 merged · 0 open · 1 draft · 0 closed' })).toBeDefined()
  // A count of 0 is left out, and a line that fits keeps its size on it.
  expect(await pane.find({ type: 'Text', text: /^ +STARK-1 +1 PR: 1 merged +\+681 −120$/ })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: '🌿 No open PR has a failing check.' })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: '⚡ Latest activity' })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: /\[STARK-21\] +● ci #\d+ started$/ })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: /^PR #446  MERGED / })).toBeDefined()

  await pane.press({ key: 'tab-overview' })
  await clock.advance(120_000)
  expect(asks()).toHaveLength(1)
})

test("a GitHub By epic line wider than the pane puts its size on a second line, under its counts", async ($, on) => {
  const seen = stage(on, supervisorDisk(), { session: 'sg', root: '/r' })
  // #447 grows to 275,000,000 lines: its epic's line no longer fits 40 columns.
  seen.gh = { exitCode: 0, stdout: JSON.stringify(ANSWER).replace('"additions":275,', '"additions":275000000,'), stderr: '' }
  const clock = mock.clock(on, { now: Date.parse('2026-11-01T14:43:30Z') })
  await $.session.start({ cwd: '/r', surface: 'terminal', isInteractive: true })
  await clock.advance(1000)
  const pane = await $.ui.mount({ ...SUPERVISOR_PANE, props: { ...SUPERVISOR_PANE.props, bodyColumns: 40 } })
  await pane.press({ key: 'tab-github' })
  seen.isPlaced = true
  await clock.advance(1000)
  await clock.advance(1000)
  expect(await pane.find({ type: 'Text', text: /^ +STARK-2 +1 PR: 1 draft$/ })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: /^ {11}\+275,000,000 −26$/ })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: /^ +STARK-1 +1 PR: 1 merged +\+681 −120$/ })).toBeDefined()
})

test("an ended Orchestrator's epic keeps its count, and the pane keeps the last board once Supervisor deletes its run file", async ($, on) => {
  const disk = supervisorDisk()
  const step = (min: number, text: string) => `${JSON.stringify({ at: new Date(T0 - min * MIN).toISOString(), text })}\n`
  disk['supervisor-SUPERVISOR-1.log.jsonl'] = step(30, 'Started the Orchestrator for the export work.')
  disk['run-STARK-1.log.jsonl'] = step(20, 'Checked the export command is really done.')
  textOnly(on)
  stage(on, disk, { session: 'sg', root: '/r' })
  const clock = mock.clock(on, { now: T0 })
  await $.session.start({ cwd: '/r', surface: 'terminal', isInteractive: true })
  await clock.advance(1000)

  // STARK-1's Orchestrator ends: it deletes its run file and its log, and its tab's mod its stats file.
  delete disk['run-STARK-1.json']
  delete disk['run-STARK-1.log.jsonl']
  delete disk['run-STARK-1.stats.json']
  disk['supervisor-SUPERVISOR-1.json'] = (disk['supervisor-SUPERVISOR-1.json'] ?? '').replace('"state":"live"', '"state":"ended"')
  await clock.advance(1000)
  const pane = await $.ui.mount(SUPERVISOR_PANE)
  expect(await pane.find({ type: 'Text', text: '1 of 2 epics is done. 1 is in work.' })).toBeDefined()
  await pane.press({ key: 'tab-stats' })
  expect(await pane.find({ type: 'Text', text: 'Orchestrator STARK-1' })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: /^ +STARK-1 +1\/1 / })).toBeDefined()
  // The Log tab: Supervisor's own step, and the ended Orchestrator's step the tab kept, newest first.
  await pane.press({ key: 'tab-log' })
  const steps = (await pane.findAll({ type: 'Text', text: /\.$/ })).map(t => t.text)
  expect(steps.indexOf('Checked the export command is really done.')).toBeLessThan(steps.indexOf('Started the Orchestrator for the export work.'))
  expect(steps).toContain('Started the Orchestrator for the export work.')
  expect(await pane.find({ type: 'Text', text: '[STARK-1]' })).toBeDefined()
  await pane.unmount()

  // Supervisor ends: it deletes its run file. The board stays, marked ended.
  delete disk['supervisor-SUPERVISOR-1.json']
  await clock.advance(1000)
  await clock.advance(1000)
  const after = await $.ui.mount(SUPERVISOR_PANE)
  await after.press({ key: 'tab-overview' })
  expect(await after.find({ type: 'Text', text: /^The run ended at \d\d:\d\d\. The pane keeps its last counts; it reads no more\.$/ })).toBeDefined()
  expect(await after.find({ type: 'Text', text: '1 of 2 epics is done. 1 is in work.' })).toBeDefined()
  // The text card says the run ended, and how long it ran, as the desktop's does.
  expect(await after.find({ type: 'Text', text: ' ● this run ' })).toBeUndefined()
  expect((await after.find({ type: 'Text', text: /^ ended $/ }))?.props).toMatchObject({ bold: true, backgroundColor: '#e9c46a', color: '#262626' })
  expect(await after.find({ type: 'Text', text: /^2 tickets · started \d\d:\d\d, ran 30m$/ })).toBeDefined()
  await after.press({ key: 'tab-log' })
  expect(await after.find({ type: 'Text', text: 'Started the Orchestrator for the export work.' })).toBeDefined()
  await after.press({ key: 'tab-settings' })
  expect(await after.find({ type: 'Text', text: /^The run ended, and Supervisor removed its settings file/ })).toBeDefined()
  const ran = await $.command.run(command('supervisor-board'))
  expect(JSON.stringify(ran)).not.toMatch(/no Supervisor run/)
})

test('the Supervisor pane draws its Overview as SVG on the desktop surface: two answers, the epics as a ring, the run so far, and a metro line for an epic in work', async ($, on) => {
  const iso = (minutesAgo: number) => new Date(T0 - minutesAgo * MIN).toISOString()
  const step = (minutesAgo: number, text: string) => `${JSON.stringify({ at: iso(minutesAgo), text })}\n`
  const disk: Record<string, string> = {
    'supervisor-SUPERVISOR-1.json': JSON.stringify({
      session: 'sg',
      epics: ['STARK-1', 'STARK-2', 'STARK-3'],
      orchestrators: {
        'STARK-1': { launch: 'STARK-1', session: 'aaaaaaaa-1', state: 'reported' },
        'STARK-2': { launch: 'STARK-2', session: 'bbbbbbbb-2', state: 'live' },
        'STARK-3': { launch: null, session: null, state: 'queued' },
      },
    }),
    'supervisor-SUPERVISOR-1.log.jsonl': step(90, 'Started the run.'),
    'run-STARK-1.json': JSON.stringify({ epic: 'STARK-1', session: 'aaaaaaaa-1', tickets: ['STARK-11'] }),
    'run-STARK-1.log.jsonl': step(80, 'Read the list.'),
    'run-STARK-2.json': JSON.stringify({ epic: 'STARK-2', session: 'bbbbbbbb-2', tickets: ['STARK-21', 'STARK-22', 'STARK-23'] }),
    'run-STARK-2.log.jsonl': step(40, 'Read the list.') + step(4, 'One job stopped. It needs a key.'),
    'STARK-11.json': ticket('STARK-11', 'closed', { updated: iso(50) }),
    'STARK-21.json': ticket('STARK-21', 'closed', { updated: iso(20) }),
    // STARK-23 has no file yet.
    'STARK-22.json': ticket('STARK-22', 'blocked', { updated: iso(4) }),
    'STARK-22.log.jsonl': step(4, 'Stopped: waits on a key.'),
  }
  const seen = stage(on, disk, { session: 'sg', root: '/r' })
  seen.ticketctl = { exitCode: 0, stdout: JSON.stringify({ item: { kind: 'epic', name: 'EPIC: bragi: Export the reading list' } }) }
  mock.store(on, {})
  const clock = mock.clock(on, { now: T0 })
  await $.session.start({ cwd: '/r', surface: 'desktop', isInteractive: true })
  await clock.advance(1000)
  await clock.advance(1000)

  const pane = await $.ui.mount({ ...SUPERVISOR_PANE, surface: 'desktop' })
  // The pane opens on its two questions, each with a short answer in sentences.
  const texts = (await pane.findAll({ type: 'Text' })).map(t => String(t.text))
  const after = (words: string, n = 1) => texts[texts.indexOf(words) + n]
  expect(after('What are we working on?')).toBe(' ● this run ')
  expect(after('What are we working on?', 2)).toBe('3 epics in the run SUPERVISOR-1')
  // The queued epic has no ticket list yet, so the count of tickets is the run's so far.
  expect(after('What are we working on?', 3)).toMatch(/^4 tickets so far · started \d\d:\d\d, 1h30m ago$/)
  expect(after('What is happening now?')).toBe('1 of 3 epics is done. 1 is blocked. 1 is waiting.')
  expect((await pane.find({ type: 'Text', text: '1 of 3 epics is done. 1 is blocked. 1 is waiting.' }))?.props.bold).toBe(true)
  expect((await pane.find({ type: 'Text', text: '1 blocked ticket is worth a look.' }))?.props.color).toBe('warning')
  // The newest step of the logs, named for its epic.
  expect(await pane.find({ type: 'Text', text: /^Last step, \d\d:\d\d: Export the reading list: One job stopped\. It needs a key\.$/ })).toBeDefined()
  expect((await pane.find({ type: 'Text', text: ' ● this run ' }))?.props).toMatchObject({ bold: true, backgroundColor: 'success', color: 'inverseText' })

  // The engine keeps no key on an Svg: each picture is found by its words, in the pane's order.
  const pictures = async () => (await pane.findAll({ type: 'Svg' })).map(s => ({ alt: String(s.props.alt), source: String(s.props.source) }))
  const [ring, lanes, blockedPill, line, stops, waitingPill, donePill, ...more] = await pictures()
  expect(ring?.alt).toBe('1 of 3 epics done, 0 in work, 1 blocked, 1 waiting. 2 of 4 tickets done.')
  expect(ring?.source).toContain('@media (prefers-color-scheme: dark)')
  // The run so far: a lane for each started epic, with the run's totals in its words.
  expect(await pane.find({ type: 'Text', text: 'The run so far' })).toBeDefined()
  expect(lanes?.alt).toMatch(/^The run so far, since \d\d:\d\d: 2 epics started, 2 tickets closed, 1 blocked\.$/)
  expect(lanes?.source).toContain('>STARK-2</text>')
  expect(lanes?.source).not.toContain('>STARK-3</text>')
  // Each group stands under its state's pill, Blocked first; the pill takes its lines' ink.
  expect([blockedPill?.alt, waitingPill?.alt, donePill?.alt]).toEqual(['BLOCKED', 'WAITING', 'DONE'])
  expect(blockedPill?.source).toContain('class="f-blocked"')
  // The blocked epic's metro line: a stop for each ticket, then the key of the stops. An epic that waits or is done draws none.
  expect(line?.alt).toBe('Metro line: 1 of 3 tickets done, 1 blocked, 1 not started.')
  expect(line?.source).toContain('class="s-blocked" stroke-width="5"')
  expect(stops?.alt).toBe('Each stop is a ticket: done, in work, blocked, not started.')
  expect(more).toEqual([])
  // Each picture is drawn as wide as its card holds: 75 of the pane's 80 columns.
  expect(ring?.source).toContain('width="660" height="136"')
  expect(line?.source).toContain('width="660" height="26"')
  // No Image off the terminal, and no text bar or text group line.
  expect(await pane.findAll({ type: 'Image' })).toEqual([])
  expect(await pane.find({ type: 'Text', text: /^[█▏▎▍▌▋▊▉]+─/ })).toBeUndefined()
  expect(await pane.find({ type: 'Text', text: /^ (Blocked|In work|Waiting|Done)$/ })).toBeUndefined()

  // Each epic's id and title stay text: the id in the app's accent, an open epic's title bold, a quiet one's dim.
  for (const id of ['STARK-1', 'STARK-2', 'STARK-3']) expect((await pane.find({ type: 'Text', text: new RegExp(`^\\[${id}\\]$`) }))?.props.color).toBe('suggestion')
  const titles = await pane.findAll({ type: 'Text', text: /^Export the reading list$/ })
  expect(titles.map(t => [t.props.bold, t.props.color])).toEqual([[true, undefined], [false, 'inactive'], [false, 'inactive']])
  // The epic's count in words beside its name, its blocked count in the app's error color.
  expect(await pane.find({ type: 'Text', text: '1 of 3 done · 1 blocked · Orchestrator  live ' })).toBeDefined()
  expect((await pane.find({ type: 'Text', text: /^ · 1 blocked$/ }))?.props).toMatchObject({ bold: true, color: 'error' })
  expect((await pane.find({ type: 'Text', text: /^ 1 of 1 done $/ }))?.props).toMatchObject({ bold: true, backgroundColor: 'success', color: 'inverseText' })
  expect((await pane.find({ type: 'Text', text: /^ waiting $/ }))?.props).toMatchObject({ bold: true, backgroundColor: 'inactive', color: 'inverseText' })
  // The blocked ticket worth a look, with what it waits on.
  expect((await pane.find({ type: 'Text', text: '🙋 1 blocked ticket is worth a look' }))?.props.color).toBe('warning')
  expect(await pane.find({ type: 'Text', text: '[STARK-22] in STARK-2' })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: 'Stopped: waits on a key.' })).toBeDefined()
  // No Orchestrator session id, and no forecast.
  expect(await pane.find({ type: 'Text', text: /bbbbbbbb|aaaaaaaa|left|remaining|ETA/ })).toBeUndefined()

  // The Pictures choice holds on the desktop too: Off, the Overview draws its text.
  await pane.press({ key: 'tab-settings' })
  expect(await pane.find({ type: 'Text', text: 'The pane draws its graphs as pictures.' })).toBeDefined()
  await pane.press({ key: 'set-pictures' })
  expect(await pane.find({ type: 'Text', text: 'The pane draws its graphs as text.' })).toBeDefined()
  await pane.press({ key: 'tab-overview' })
  expect(await pane.findAll({ type: 'Svg' })).toEqual([])
  // The text Overview opens on the same card: the same answers, in the same order.
  const textTexts = (await pane.findAll({ type: 'Text' })).map(t => String(t.text))
  const textWork = textTexts.indexOf('What are we working on?')
  expect(textTexts.slice(textWork, textWork + 8)).toEqual(texts.slice(texts.indexOf('What are we working on?'), texts.indexOf('What are we working on?') + 8))
  expect(await pane.find({ type: 'Text', text: /epics done · / })).toBeUndefined()
  await pane.press({ key: 'tab-settings' })
  await pane.press({ key: 'set-pictures' })
  await pane.unmount()

  // Supervisor ends: the card says so, and the run so far ends at the run's end, never at `now`.
  delete disk['supervisor-SUPERVISOR-1.json']
  await clock.advance(1000)
  await clock.advance(1000)
  const ended = await $.ui.mount({ ...SUPERVISOR_PANE, surface: 'desktop' })
  await ended.press({ key: 'tab-overview' })
  expect(await ended.find({ type: 'Text', text: ' ● this run ' })).toBeUndefined()
  expect((await ended.find({ type: 'Text', text: /^ ended $/ }))?.props).toMatchObject({ bold: true, backgroundColor: 'warning', color: 'inverseText' })
  // Its clock stands at its end: the card says how long the run ran, never an `ago` counted to its end.
  expect(await ended.find({ type: 'Text', text: /^4 tickets so far · started \d\d:\d\d, ran 1h30m$/ })).toBeDefined()
  expect(await ended.find({ type: 'Text', text: / ago$/ })).toBeUndefined()
  const last = (await ended.findAll({ type: 'Svg' })).find(s => String(s.props.alt).startsWith('The run so far'))
  expect(String(last?.props.source)).toMatch(/text-anchor="end" class="f-label">\d\d:\d\d<\/text>/)
  expect(String(last?.props.source)).not.toContain('>now</text>')
})

// Pictures: the panes' graphs as the terminal's Images (pictures.ts), On unless the store says Off.

const pictureRun = (): Record<string, string> => {
  const iso = (minutesAgo: number) => new Date(T0 - minutesAgo * MIN).toISOString()

  return {
    'run-STARK-10.json': JSON.stringify({ epic: 'STARK-10', session: 'orchestrator', tickets: ['STARK-1', 'STARK-2', 'STARK-3'] }),
    'run-STARK-10.log.jsonl': `${JSON.stringify({ at: iso(130), text: 'Started 3 jobs.' })}\n${JSON.stringify({ at: iso(5), text: 'Checked a job.' })}\n`,
    'run-STARK-10.stats.json': JSON.stringify({
      session: 'orchestrator',
      since: iso(130),
      updated: iso(1),
      tokens: { input: 1000, output: 2000, cacheRead: 300_000, cacheWrite: 4000 },
      busyMs: 10 * MIN,
    }),
    'STARK-1.json': ticket('STARK-1', 'closed', { updated: iso(40) }),
    'STARK-2.json': ticket('STARK-2', 'review'),
    'STARK-2.beat.json': JSON.stringify({
      lastActivity: iso(1),
      running: null,
      minutes: [{ at: Math.floor(T0 / MIN) - 2, calls: 4, fails: 1 }],
      recent: [],
    }),
    'STARK-2.log.jsonl': `${JSON.stringify({ at: iso(100), text: 'Read the job.' })}\n`,
    'STARK-2.stats.json': JSON.stringify({
      session: 'w',
      since: iso(100),
      updated: iso(1),
      tokens: { input: 500, output: 6000, cacheRead: 100_000, cacheWrite: 1000 },
      busyMs: 50 * MIN,
    }),
  }
}

test('with Pictures on, the Orchestrator pane draws its graphs as pictures in a terminal, and the Settings row turns them to text', async ($, on) => {
  const seen = stage(on, pictureRun(), { session: 'orchestrator', root: '/r/.claude/worktrees/STARK-10' })
  seen.isPlaced = true
  const store: Record<string, unknown> = {}
  on('store.get', (_$, e) => ({ value: store[e.key] }))
  on('store.set', (_$, e) => {
    store[e.key] = e.value
    return { value: undefined }
  })
  const blits: string[] = []
  on('ui.blit', (_$, e) => {
    blits.push(`${e.requestId} ${e.key}`)
    return { value: {} }
  })
  const clock = mock.clock(on, { now: T0 })
  await $.session.start({ cwd: '/r/.claude/worktrees/STARK-10', surface: 'terminal', isInteractive: true })
  await clock.advance(1000)

  const pane = await $.ui.mount(PANE)
  // The pictures stand under the card of two questions, each over the desktop card's answers, in the same order.
  const texts = (await pane.findAll({ type: 'Text' })).map(t => String(t.text))
  const work = texts.indexOf('What are we working on?')
  expect(work).toBeGreaterThan(0)
  expect(texts.slice(work, work + 7)).toEqual([
    'What are we working on?',
    ' ● this run ',
    'STARK-10',
    expect.stringMatching(/^3 tickets · started \d\d:\d\d, 2h10m ago$/),
    'What is happening now?',
    '1 of 3 tickets is shipped. 1 is in progress. 1 is not started.',
    expect.stringMatching(/^Last step, \d\d:\d\d: .*Checked a job\.$/),
  ])
  // The tickets at each step are one bar, whose words say each count; the text graph is gone.
  expect((await pane.find({ type: 'Image', key: 'steps' }))?.props).toMatchObject({
    rows: 1,
    columns: 60,
    alt: 'not started 1 · ticket 0 · PR 0 · review 1 · merge 0 · done 1',
  })
  expect(await pane.find({ type: 'Text', text: /^not started  1 █/ })).toBeUndefined()
  expect(await pane.find({ type: 'Text', text: /^not started 1$/ })).toBeDefined()
  // The run has a start, so the tickets done draw over its time.
  expect((await pane.find({ type: 'Image', key: 'burn' }))?.props).toMatchObject({ rows: 5 })
  expect(await pane.find({ type: 'Text', text: '📈 Tickets done over the run' })).toBeDefined()
  // Each ticket's line is a picture whose words are the text line; its name stays a text button.
  expect((await pane.find({ type: 'Image', key: 'tkSTARK-2' }))?.props).toMatchObject({ rows: 1, alt: '●━━━━━━●━━━━━━◉┄┄┄┄┄┄○┄┄┄┄┄┄○' })
  expect((await pane.find({ type: 'Image', key: 'tkSTARK-3' }))?.props).toMatchObject({ alt: '○┄┄┄┄┄┄○┄┄┄┄┄┄○┄┄┄┄┄┄○┄┄┄┄┄┄○' })
  expect(await pane.find({ type: 'Text', text: /^●━━━━━━/ })).toBeUndefined()
  // A worker in progress with calls in its hour shows them under its line; a done ticket shows none.
  expect((await pane.find({ type: 'Image', key: 'hrSTARK-2' }))?.props).toMatchObject({ rows: 2, columns: 58 })
  expect(await pane.find({ type: 'Image', key: 'hrSTARK-1' })).toBeUndefined()
  expect(await pane.find({ type: 'Text', text: 'calls a minute' })).toBeDefined()
  // Every picture is a PNG file: base64 of its 8 first bytes.
  for (const image of await pane.findAll({ type: 'Image' })) expect(String((image.props.source as { png: string }).png)).toMatch(/^iVBORw0KGgo/)
  // An opened row draws its hour as a chart with an axis, in place of the strip.
  await pane.press({ key: 'row-STARK-2' })
  expect(await pane.find({ type: 'Image', key: 'hrSTARK-2' })).toBeUndefined()
  expect((await pane.find({ type: 'Image', key: 'hcSTARK-2' }))?.props).toMatchObject({ rows: 5 })
  expect(await pane.find({ type: 'Text', text: /^Last hour  / })).toBeUndefined()

  // The Log tab: the steps over the run, Orchestrator's and the tickets'.
  await pane.press({ key: 'tab-log' })
  const steps = await pane.find({ type: 'Image', key: 'log' })
  expect(steps?.props).toMatchObject({ rows: 1, columns: 60 })
  expect(String(steps?.props.alt)).toMatch(/^3 steps since \d\d:\d\d\.$/)
  expect(await pane.find({ type: 'Text', text: "Orchestrator's steps" })).toBeDefined()

  // The Stats tab: the run's clock, its token board and its share bars. No blit before the tab shows.
  expect(blits).toEqual([])
  await pane.press({ key: 'tab-stats' })
  const runClock = await pane.find({ type: 'Image', key: 'clock' })
  expect(runClock?.props).toMatchObject({ rows: 3, columns: 24 })
  expect(String(runClock?.props.alt)).toMatch(/^02:10:0\d$/)
  expect((await pane.find({ type: 'Image', key: 'board' }))?.props).toMatchObject({
    alt: 'IN 1,500 · OUT 8,000 · CACHE READ 400,000 · CACHE WRITE 5,000',
  })
  expect((await pane.find({ type: 'Image', key: 'shOutput tokens' }))?.props).toMatchObject({ rows: 1, alt: 'Orchestrator 25% · STARK-2 75%' })
  expect(await pane.find({ type: 'Image', key: 'shWorking time' })).toBeDefined()
  // While the placed pane shows the tab, each poll swaps the clock's picture, with no redraw.
  await clock.advance(1000)
  expect(blits).toContain('orchestrator-board clock')

  // No other surface has an Image: the desktop app keeps the text.
  const desk = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect(await desk.findAll({ type: 'Image' })).toEqual([])
  await desk.unmount()

  // The Settings row turns the pictures Off, in the store; the pane then draws its graphs as text.
  await pane.press({ key: 'tab-settings' })
  expect(await pane.find({ type: 'Text', text: /^In a terminal, the pane draws its graphs as pictures/ })).toBeDefined()
  await pane.press({ key: 'set-pictures' })
  expect(store.pictures).toBe(false)
  expect(await pane.find({ type: 'Text', text: 'The pane draws its graphs as text.' })).toBeDefined()
  await pane.press({ key: 'tab-overview' })
  expect(await pane.findAll({ type: 'Image' })).toEqual([])
  expect(await pane.find({ type: 'Text', text: /^not started  1 █/ })).toBeDefined()
  const before = blits.length
  await pane.press({ key: 'tab-stats' })
  await clock.advance(1000)
  expect(blits.length).toBe(before)
})

test('a store that kept Pictures Off starts a session with text', async ($, on) => {
  stage(on, pictureRun(), { session: 'orchestrator', root: '/r/.claude/worktrees/STARK-10' })
  textOnly(on)
  const clock = mock.clock(on, { now: T0 })
  await $.session.start({ cwd: '/r/.claude/worktrees/STARK-10', surface: 'terminal', isInteractive: true })
  await clock.advance(1000)
  const pane = await $.ui.mount(PANE)
  expect(await pane.findAll({ type: 'Image' })).toEqual([])
  await pane.unmount()
})

/** The engine's answer (2.1.332) to a blit while tmux's allow-passthrough is off: its words, and the code to key on. */
const TMUX_HELD = {
  deny: 'the Image draws its alt here: images inside tmux need tmux 3.3 or later with allow-passthrough and focus-events on',
  fix: 'tmux-passthrough' as const,
}

test('inside tmux that holds the pictures back, the panes draw text graphs, and Settings names the fix', async ($, on) => {
  const seen = stage(on, pictureRun(), { session: 'orchestrator', root: '/r/.claude/worktrees/STARK-10', env: { TMUX: '/tmp/tmux-1/default,7,0' } })
  seen.isPlaced = true
  const store: Record<string, unknown> = {}
  on('store.get', (_$, e) => ({ value: store[e.key] }))
  on('store.set', (_$, e) => {
    store[e.key] = e.value
    return { value: undefined }
  })
  const blits: string[] = []
  on('ui.blit', (_$, e) => {
    blits.push(`${e.requestId} ${e.key}`)
    return { value: TMUX_HELD }
  })
  const clock = mock.clock(on, { now: T0 })
  await $.session.start({ cwd: '/r/.claude/worktrees/STARK-10', surface: 'terminal', isInteractive: true })
  await clock.advance(1000)

  // Inside tmux the pane starts as text, before any answer: no empty box with a picture's words in it.
  const pane = await $.ui.mount(PANE)
  const keys = async () => (await pane.findAll({ type: 'Image' })).map(i => i.props.key)
  expect(await keys()).toEqual(['probe'])
  expect((await pane.find({ type: 'Image', key: 'probe' }))?.props).toMatchObject({ columns: 1, rows: 1, alt: ' ' })
  expect(await pane.find({ type: 'Text', text: /^not started  1 █/ })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: '📈 Tickets done over the run' })).toBeUndefined()

  // The probe asks at each poll until it has an answer; tmux's answer keeps the text, and the clock gets no blit.
  await clock.advance(1000)
  expect(blits).toEqual(['orchestrator-board probe'])
  await pane.press({ key: 'tab-stats' })
  expect(await keys()).toEqual(['probe'])
  await clock.advance(1000)
  expect(blits).toEqual(['orchestrator-board probe'])

  // The Settings row keeps the choice On and names the engine's steps; nothing is stored.
  await pane.press({ key: 'tab-settings' })
  expect(
    await pane.find({
      type: 'Text',
      text: /^tmux holds back the pictures, so the pane draws its graphs as text\. To show them, run tmux set -g allow-passthrough on and tmux set -g focus-events on\. Then detach and attach tmux, and start Claude Code again\.$/,
    }),
  ).toBeDefined()
  expect(store.pictures).toBeUndefined()

  // The engine reads tmux once, at session start, so one answer holds: the probe asks no more.
  await clock.advance(60_000)
  expect(blits).toEqual(['orchestrator-board probe'])
  await pane.unmount()
})

test('inside tmux that lets the pictures through, the panes start as text and draw pictures after the first answer', async ($, on) => {
  const seen = stage(on, pictureRun(), { session: 'orchestrator', root: '/r/.claude/worktrees/STARK-10', env: { TMUX: '/tmp/tmux-1/default,7,0' } })
  seen.isPlaced = true
  on('ui.blit', () => ({ value: {} }))
  const clock = mock.clock(on, { now: T0 })
  await $.session.start({ cwd: '/r/.claude/worktrees/STARK-10', surface: 'terminal', isInteractive: true })
  await clock.advance(1000)
  const pane = await $.ui.mount(PANE)
  const keys = async () => (await pane.findAll({ type: 'Image' })).map(i => i.props.key)
  expect(await keys()).toEqual(['probe'])
  await clock.advance(1000)
  expect(await keys()).toContain('steps')
  expect(await keys()).toContain('burn')
  expect(await pane.find({ type: 'Text', text: /^not started  1 █/ })).toBeUndefined()
  await pane.press({ key: 'tab-settings' })
  expect(await pane.find({ type: 'Text', text: /^In a terminal, the pane draws its graphs as pictures/ })).toBeDefined()
  await pane.unmount()
})

test("a terminal that draws each picture's words gets the text graphs after the first answer, in each pane", async ($, on) => {
  const seen = stage(on, pictureRun(), { session: 'orchestrator', root: '/r/.claude/worktrees/STARK-10' })
  seen.isPlaced = true
  on('ui.blit', () => ({ value: { deny: 'the Image draws its alt here: the terminal draws neither kitty placeholder images (no answer) nor iTerm2 inline images (no answer)' } }))
  const clock = mock.clock(on, { now: T0 })
  await $.session.start({ cwd: '/r/.claude/worktrees/STARK-10', surface: 'terminal', isInteractive: true })
  await clock.advance(1000)

  // Outside tmux the pane starts with pictures; the first answer turns them to text.
  const pane = await $.ui.mount(PANE)
  expect(await pane.find({ type: 'Image', key: 'steps' })).toBeDefined()
  await clock.advance(1000)
  expect((await pane.findAll({ type: 'Image' })).map(i => i.props.key)).toEqual(['probe'])
  expect(await pane.find({ type: 'Text', text: /^not started  1 █/ })).toBeDefined()
  await pane.press({ key: 'tab-settings' })
  expect(await pane.find({ type: 'Text', text: /^This terminal shows no pictures, so the pane draws its graphs as text\./ })).toBeDefined()
  await pane.unmount()
})

test('a refusal that says nothing of the terminal (the pane is not drawn yet) leaves the pictures, and the probe asks again at the next poll', async ($, on) => {
  const seen = stage(on, pictureRun(), { session: 'orchestrator', root: '/r/.claude/worktrees/STARK-10' })
  seen.isPlaced = true
  const blits: string[] = []
  on('ui.blit', (_$, e) => {
    blits.push(e.key)
    return { value: { deny: 'the terminal has not yet said whether it reads files on this machine; asked now, blit again' } }
  })
  const clock = mock.clock(on, { now: T0 })
  await $.session.start({ cwd: '/r/.claude/worktrees/STARK-10', surface: 'terminal', isInteractive: true })
  await clock.advance(1000)
  const pane = await $.ui.mount(PANE)
  await clock.advance(1000)
  await clock.advance(1000)
  expect(blits).toEqual(['probe', 'probe'])
  expect(await pane.find({ type: 'Image', key: 'steps' })).toBeDefined()
  await pane.unmount()
})

test("an hour's axis names its half only when that is a whole count, and its words stand under its ends and middle", async ($, on) => {
  const disk = pictureRun()
  // 12 calls in a minute: the scale is 15, whose half is 7.5.
  disk['STARK-2.beat.json'] = JSON.stringify({
    lastActivity: new Date(T0 - MIN).toISOString(),
    running: null,
    minutes: [{ at: Math.floor(T0 / MIN) - 2, calls: 12, fails: 1 }],
    recent: [],
  })
  const seen = stage(on, disk, { session: 'orchestrator', root: '/r/.claude/worktrees/STARK-10' })
  seen.isPlaced = true
  const clock = mock.clock(on, { now: T0 })
  await $.session.start({ cwd: '/r/.claude/worktrees/STARK-10', surface: 'terminal', isInteractive: true })
  await clock.advance(1000)
  const pane = await $.ui.mount(PANE)
  await pane.press({ key: 'row-STARK-2' })
  // The axis is as wide as the scale's digits, which the picture's width and the words under it count on.
  expect((await pane.find({ type: 'Image', key: 'hcSTARK-2' }))?.props).toMatchObject({ rows: 5, columns: 60 - 2 - 2 - 1 })
  expect(await pane.find({ type: 'Text', text: '15' })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: ' 0' })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: /7\.5/ })).toBeUndefined()
  expect(await pane.find({ type: 'Text', text: '60m ago' })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: '    now' })).toBeDefined()
  await pane.unmount()
})

test("the desktop app's Stats tab draws its clock, its token board and its share bars as SVG, and no poll sends it a picture", async ($, on) => {
  const seen = stage(on, pictureRun(), { session: 'orchestrator', root: '/r/.claude/worktrees/STARK-10' })
  seen.isPlaced = true
  const blits: string[] = []
  on('ui.blit', (_$, e) => {
    blits.push(`${e.requestId} ${e.key}`)
    return { value: { deny: 'not mounted' } }
  })
  const clock = mock.clock(on, { now: T0 })
  await $.session.start({ cwd: '/r/.claude/worktrees/STARK-10', surface: 'desktop', isInteractive: true })
  await clock.advance(1000)
  const pane = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await pane.press({ key: 'tab-stats' })
  expect(await pane.findAll({ type: 'Image' })).toEqual([])
  const pictures = async () => (await pane.findAll({ type: 'Svg' })).map(s => ({ alt: String(s.props.alt), source: String(s.props.source) }))
  const [time, board, output, working, ...more] = await pictures()
  // The clock since the run's oldest log line, 130 minutes ago; it counts by itself, so no blit moves it.
  expect(await pane.find({ type: 'Text', text: '⏱ Run time' })).toBeDefined()
  expect(time?.alt).toMatch(/^02:10:0\d$/)
  expect(time?.source).toContain('@keyframes t10a{')
  expect(time?.source).toContain('step-end')
  // The whole run's tokens, Orchestrator's and the ticket's, on the departures board.
  expect(board?.alt).toBe('TOKENS: IN 1,500 · OUT 8,000 · CACHE READ 400,000 · CACHE WRITE 5,000')
  // A share bar for each count, its key in the picture: Orchestrator's part in gray, then the ticket's.
  expect(await pane.find({ type: 'Text', text: 'Output tokens, by session' })).toBeDefined()
  expect(output?.alt).toBe('Orchestrator 25% · [STARK-2] 75%')
  expect(output?.source).toContain('class="f-todo"')
  expect(output?.source).toContain('<tspan dx="5" class="f-label">[STARK-2] 75%</tspan>')
  expect(working?.alt).toBe('Orchestrator 17% · [STARK-2] 83%')
  expect(more).toEqual([])
  // The terminal's text key of a share bar is not drawn beside the picture's.
  expect(await pane.find({ type: 'Text', text: '■ ' })).toBeUndefined()
  await clock.advance(2000)
  expect(blits).toEqual([])

  // Pictures Off: the table alone, as before.
  await pane.press({ key: 'tab-settings' })
  await pane.press({ key: 'set-pictures' })
  await pane.press({ key: 'tab-stats' })
  expect(await pane.findAll({ type: 'Svg' })).toEqual([])
  expect(await pane.find({ type: 'Text', text: '⏱ Run time' })).toBeUndefined()
  await pane.unmount()
})

test("the desktop app's GitHub tab draws each PR's state as a tag and its life as a time line, in SVG", async ($, on) => {
  const seen = stage(on, { ...GH_RUN }, { session: 'orchestrator', root: '/r/.claude/worktrees/STARK-10' })
  seen.gh = { exitCode: 0, stdout: JSON.stringify(ANSWER), stderr: '' }
  seen.isPlaced = true
  // The fixture's time: #447's `ci` run started at 14:41:18 and still runs.
  const clock = mock.clock(on, { now: Date.parse('2026-11-01T14:43:30Z') })
  await $.session.start({ cwd: '/r/.claude/worktrees/STARK-10', surface: 'desktop', isInteractive: true })
  await clock.advance(1000)
  const pane = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await pane.press({ key: 'tab-github' })
  await clock.advance(1000)
  await clock.advance(1000)

  const pictures = (await pane.findAll({ type: 'Svg' })).map(s => ({ alt: String(s.props.alt), source: String(s.props.source) }))
  // For each PR: its state's tag, then its time line.
  expect(pictures.map(p => p.alt)).toEqual(['MERGED', '3 commits, 4 runs.', 'DRAFT', '1 commit, 2 runs.'])
  // The tag and the line of a merged PR take one ink; a draft's tag takes the label's gray, which carries words.
  expect(pictures[0]?.source).toContain('class="t-merged"')
  expect(pictures[1]?.source).toContain('class="s-merged" stroke-width="3"')
  expect(pictures[2]?.source).toContain('class="t-label"')
  // The words of the PR's first line stand beside the tag: its number, its times and its size.
  expect(await pane.find({ type: 'Text', text: 'PR #446' })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: /^opened \d\d:\d\d · merged \d\d:\d\d · open 15m · \+681 −120$/ })).toBeDefined()
  expect(await pane.findAll({ type: 'Image' })).toEqual([])
  await pane.unmount()
})

test('with Pictures on, the ticket pane draws its line, its hour, its clock and its token board as pictures', async ($, on) => {
  const iso = (minutesAgo: number) => new Date(T0 - minutesAgo * MIN).toISOString()
  const disk: Record<string, string> = {
    'STARK-1.json': ticket('STARK-1', 'pr', { title: 'bragi: read the words file (slice 2 of 3)' }),
    'STARK-1.beat.json': JSON.stringify({
      session: 'w',
      lastActivity: iso(1),
      running: null,
      minutes: [{ at: Math.floor(T0 / MIN) - 2, calls: 4, fails: 0 }],
      recent: [false, false],
    }),
    'STARK-1.log.jsonl': `${JSON.stringify({ at: iso(90), text: 'Read the job.' })}\n${JSON.stringify({ at: iso(10), text: 'Opened the change.' })}\n`,
    'STARK-1.stats.json': JSON.stringify({
      session: 'w',
      since: iso(90),
      updated: iso(1),
      tokens: { input: 500, output: 6000, cacheRead: 100_000, cacheWrite: 1000 },
    }),
  }
  const seen = stage(on, disk, { session: 'w', root: WORKTREE })
  seen.isPlaced = true
  const store: Record<string, unknown> = {}
  on('store.get', (_$, e) => ({ value: store[e.key] }))
  on('store.set', (_$, e) => {
    store[e.key] = e.value
    return { value: undefined }
  })
  const blits: string[] = []
  on('ui.blit', (_$, e) => {
    blits.push(`${e.requestId} ${e.key}`)
    return { value: {} }
  })
  const clock = mock.clock(on, { now: T0 })
  await $.session.start({ cwd: WORKTREE, surface: 'terminal', isInteractive: true })
  await clock.advance(1000)

  const pane = await $.ui.mount(TICKET_PANE)
  // Its line as the Orchestrator pane draws a row's, and its hour as a chart with an axis under Activity.
  expect((await pane.find({ type: 'Image', key: 'track' }))?.props).toMatchObject({ rows: 1, alt: '●━━━━━━◉┄┄┄┄┄┄○┄┄┄┄┄┄○┄┄┄┄┄┄○' })
  expect((await pane.find({ type: 'Image', key: 'hcSTARK-1' }))?.props).toMatchObject({ rows: 5 })
  expect(await pane.find({ type: 'Text', text: /^Last hour  / })).toBeUndefined()
  expect(await pane.find({ type: 'Text', text: 'calls a minute' })).toBeDefined()

  // The Log tab's strip has one line, and no key: every step is the worker's.
  await pane.press({ key: 'tab-log' })
  expect((await pane.find({ type: 'Image', key: 'log' }))?.props).toMatchObject({ rows: 1 })
  expect(await pane.find({ type: 'Text', text: "Orchestrator's steps" })).toBeUndefined()

  // The Stats tab: the clock since the ticket started, and the ticket's own token board.
  await pane.press({ key: 'tab-stats' })
  expect(await pane.find({ type: 'Text', text: '⏱ Ticket time' })).toBeDefined()
  expect(String((await pane.find({ type: 'Image', key: 'clock' }))?.props.alt)).toMatch(/^01:30:0\d$/)
  expect((await pane.find({ type: 'Image', key: 'board' }))?.props).toMatchObject({
    alt: 'IN 500 · OUT 6,000 · CACHE READ 100,000 · CACHE WRITE 1,000',
  })
  await clock.advance(1000)
  expect(blits).toContain('factory-ticket-board clock')

  // The same choice as the Orchestrator pane's, under This pane; Off draws the text.
  await pane.press({ key: 'tab-settings' })
  expect(await pane.find({ type: 'Text', text: 'This pane' })).toBeDefined()
  await pane.press({ key: 'set-pictures' })
  expect(store.pictures).toBe(false)
  await pane.press({ key: 'tab-overview' })
  expect(await pane.findAll({ type: 'Image' })).toEqual([])
  expect(await pane.find({ type: 'Text', text: /^Last hour  / })).toBeDefined()
})

test('with Pictures on, the Supervisor pane draws its map, the run so far, its clock and its boards as pictures', async ($, on) => {
  const iso = (minutesAgo: number) => new Date(T0 - minutesAgo * MIN).toISOString()
  const step = (minutesAgo: number, text: string) => `${JSON.stringify({ at: iso(minutesAgo), text })}\n`
  const disk: Record<string, string> = {
    'supervisor-SUPERVISOR-1.json': JSON.stringify({
      session: 'sg',
      epics: ['STARK-1', 'STARK-2', 'STARK-3'],
      orchestrators: {
        'STARK-1': { launch: 'STARK-1', session: 'aaaaaaaa-1', state: 'reported' },
        'STARK-2': { launch: 'STARK-2', session: 'bbbbbbbb-2', state: 'live' },
        'STARK-3': { launch: null, session: null, state: 'queued' },
      },
    }),
    'supervisor-SUPERVISOR-1.log.jsonl': step(90, 'Started the run.'),
    'run-STARK-1.json': JSON.stringify({ epic: 'STARK-1', session: 'aaaaaaaa-1', tickets: ['STARK-11'] }),
    'run-STARK-1.log.jsonl': step(80, 'Read the list.'),
    'run-STARK-1.stats.json': JSON.stringify({
      session: 'aaaaaaaa-1',
      since: iso(80),
      tokens: { input: 100, output: 2000, cacheRead: 30_000, cacheWrite: 400 },
      busyMs: 600_000,
    }),
    'run-STARK-2.json': JSON.stringify({ epic: 'STARK-2', session: 'bbbbbbbb-2', tickets: ['STARK-21', 'STARK-22', 'STARK-23'] }),
    'run-STARK-2.log.jsonl': step(40, 'Read the list.'),
    'STARK-11.json': ticket('STARK-11', 'closed', { updated: iso(50) }),
    'STARK-21.json': ticket('STARK-21', 'closed', { updated: iso(20) }),
    'STARK-21.stats.json': JSON.stringify({ session: 'w', since: iso(35), tokens: { input: 50, output: 3000, cacheRead: 0, cacheWrite: 0 }, busyMs: 300_000 }),
    // STARK-23 has no file yet.
    'STARK-22.json': ticket('STARK-22', 'review'),
  }
  const seen = stage(on, disk, { session: 'sg', root: '/r' })
  seen.isPlaced = true
  const store: Record<string, unknown> = {}
  on('store.get', (_$, e) => ({ value: store[e.key] }))
  on('store.set', (_$, e) => {
    store[e.key] = e.value
    return { value: undefined }
  })
  const blits: string[] = []
  on('ui.blit', (_$, e) => {
    blits.push(`${e.requestId} ${e.key}`)
    return { value: {} }
  })
  const clock = mock.clock(on, { now: T0 })
  await $.session.start({ cwd: '/r', surface: 'terminal', isInteractive: true })
  await clock.advance(1000)
  await clock.advance(1000)

  const pane = await $.ui.mount(SUPERVISOR_PANE)
  // The map opens under the card of two questions, each over the desktop card's answers, in the same order.
  const texts = (await pane.findAll({ type: 'Text' })).map(t => String(t.text))
  const work = texts.indexOf('What are we working on?')
  expect(work).toBeGreaterThan(0)
  expect(texts.slice(work, work + 7)).toEqual([
    'What are we working on?',
    ' ● this run ',
    '3 epics in the run SUPERVISOR-1',
    expect.stringMatching(/^4 tickets so far · started \d\d:\d\d, 1h30m ago$/),
    'What is happening now?',
    '1 of 3 epics is done. 1 is in work. 1 is waiting.',
    expect.stringMatching(/^Last step, \d\d:\d\d: STARK-2: Read the list\.$/),
  ])
  // The map keeps the run's name beside Supervisor's station, under the card.
  expect(texts.indexOf('Supervisor · SUPERVISOR-1')).toBeGreaterThan(work + 6)
  // The counts name each state by its color, over one bar of the epics.
  expect(await pane.find({ type: 'Text', text: '1 of 3 epics done' })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: '1 in work' })).toBeDefined()
  expect((await pane.find({ type: 'Image', key: 'epics' }))?.props).toMatchObject({ rows: 1, columns: 58, alt: ' ' })
  // The trunk: three lines in 4 cells, a picture for each of the 16 rows beside it. The rows are the name, the
  // counts and the bar; then In work (3 for its line, 2 for its epic), Waiting (3, 1) and Done (3, 1).
  const images = await pane.findAll({ type: 'Image' })
  for (let row = 0; row < 16; row++) {
    expect((await pane.find({ type: 'Image', key: `fan-${row}` }))?.props).toMatchObject({ columns: 4, rows: 1, alt: ' ' })
  }
  expect(await pane.find({ type: 'Image', key: 'fan-16' })).toBeUndefined()
  // The epic in work has its own line under its name: a stop for each ticket, the closed one first. The others have none.
  expect((await pane.find({ type: 'Image', key: 'ln-STARK-2' }))?.props).toMatchObject({ rows: 1, columns: 28, alt: '●◉○' })
  expect(await pane.find({ type: 'Image', key: 'ln-STARK-1' })).toBeUndefined()
  expect(await pane.find({ type: 'Image', key: 'ln-STARK-3' })).toBeUndefined()
  expect(await pane.find({ type: 'Text', text: /^[█▏▎▍▌▋▊▉]+─/ })).toBeUndefined()
  expect(await pane.find({ type: 'Text', text: '  1 of 3 done' })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: 'Each stop is a ticket:' })).toBeDefined()
  // The run so far: a lane for each started epic, the first to start at the top, each beside its id.
  expect(await pane.find({ type: 'Text', text: '📅 The run so far' })).toBeDefined()
  expect((await pane.find({ type: 'Image', key: 'lane-STARK-1' }))?.props).toMatchObject({ rows: 1, columns: 50, alt: '1 ticket closed.' })
  expect((await pane.find({ type: 'Image', key: 'lane-STARK-2' }))?.props).toMatchObject({ rows: 1, columns: 50 })
  expect(await pane.find({ type: 'Image', key: 'lane-STARK-3' })).toBeUndefined()
  for (const image of images) expect(String((image.props.source as { png: string }).png)).toMatch(/^iVBORw0KGgo/)

  // The Log tab: the steps over the run, Supervisor's and the Orchestrators'.
  await pane.press({ key: 'tab-log' })
  expect((await pane.find({ type: 'Image', key: 'log' }))?.props).toMatchObject({ rows: 1 })
  expect(await pane.find({ type: 'Text', text: "Supervisor's steps" })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: "the Orchestrators' steps" })).toBeDefined()

  // Mega stats: the run's clock, its token board, the epics as a departures board, and each epic's share.
  expect(blits).toEqual([])
  await pane.press({ key: 'tab-stats' })
  expect(await pane.find({ type: 'Text', text: '⏱ Run time' })).toBeDefined()
  expect(String((await pane.find({ type: 'Image', key: 'clock' }))?.props.alt)).toMatch(/^01:30:0\d$/)
  expect((await pane.find({ type: 'Image', key: 'board' }))?.props).toMatchObject({
    alt: 'IN 150 · OUT 5,000 · CACHE READ 30,000 · CACHE WRITE 400',
  })
  expect((await pane.find({ type: 'Image', key: 'epics-board' }))?.props).toMatchObject({
    alt: 'STARK-1 1/1 DONE · STARK-2 1/3 IN WORK · STARK-3 WAITING',
  })
  expect(await pane.find({ type: 'Text', text: 'Output tokens, by epic' })).toBeDefined()
  expect((await pane.find({ type: 'Image', key: 'shOutput tokens' }))?.props).toMatchObject({ rows: 1, alt: 'STARK-2 60% · STARK-1 40%' })
  expect((await pane.find({ type: 'Image', key: 'shWorking time' }))?.props).toMatchObject({ alt: 'STARK-1 67% · STARK-2 33%' })
  // The table of counts stays text, under the boards.
  expect(await pane.find({ type: 'Text', text: 'By epic' })).toBeDefined()
  // While the placed pane shows the tab, each poll swaps the clock's picture, with no redraw.
  await clock.advance(1000)
  expect(blits).toContain('supervisor-board clock')

  // No other surface has an Image: the desktop app keeps the text.
  const desk = await $.ui.mount({ ...SUPERVISOR_PANE, surface: 'desktop' })
  expect(await desk.findAll({ type: 'Image' })).toEqual([])
  await desk.unmount()

  // The same choice as the other panes', under This pane; Off draws the text, and no poll sends a picture.
  await pane.press({ key: 'tab-settings' })
  expect(await pane.find({ type: 'Text', text: 'This pane' })).toBeDefined()
  await pane.press({ key: 'set-pictures' })
  expect(store.pictures).toBe(false)
  await pane.press({ key: 'tab-overview' })
  expect(await pane.findAll({ type: 'Image' })).toEqual([])
  expect(await pane.find({ type: 'Text', text: /^[█▏▎▍▌▋▊▉]+─+ {2}1 of 3 done · Orchestrator  live $/ })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: '1 of 3 epics is done. 1 is in work. 1 is waiting.' })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: /^Supervisor · |epics done · / })).toBeUndefined()
  const before = blits.length
  await pane.press({ key: 'tab-stats' })
  await clock.advance(1000)
  expect(blits.length).toBe(before)
})

/** A Supervisor run of three epics, one in work, one done and one waiting, each named LONG by ticketctl. */
const longEpicsDisk = (): Record<string, string> => ({
  'supervisor-SUPERVISOR-1.json': JSON.stringify({
    session: 'sg',
    epics: ['STARK-1', 'STARK-2', 'STARK-3'],
    orchestrators: {
      'STARK-1': { launch: 'STARK-1', session: 'aaaaaaaa-1', state: 'reported' },
      'STARK-2': { launch: 'STARK-2', session: 'bbbbbbbb-2', state: 'live' },
      'STARK-3': { launch: null, session: null, state: 'queued' },
    },
  }),
  'run-STARK-1.json': JSON.stringify({ epic: 'STARK-1', session: 'aaaaaaaa-1', tickets: ['STARK-11'] }),
  'run-STARK-2.json': JSON.stringify({ epic: 'STARK-2', session: 'bbbbbbbb-2', tickets: ['STARK-21', 'STARK-22'] }),
  'STARK-11.json': ticket('STARK-11', 'closed'),
  'STARK-21.json': ticket('STARK-21', 'closed'),
  'STARK-22.json': ticket('STARK-22', 'review'),
})

test('a long epic title shows whole in a narrow Supervisor pane: its rows go on under its first letter, with no …', async ($, on) => {
  textOnly(on)
  const seen = stage(on, longEpicsDisk(), { session: 'sg', root: '/r' })
  seen.ticketctl = { exitCode: 0, stdout: JSON.stringify({ item: { name: LONG } }) }
  const clock = mock.clock(on, { now: T0 })
  await $.session.start({ cwd: '/r', surface: 'terminal', isInteractive: true })
  await clock.advance(1000)
  await clock.advance(1000)

  const pane = await $.ui.mount({ ...SUPERVISOR_PANE, props: { ...SUPERVISOR_PANE.props, bodyColumns: 64 } })
  // Each epic's id is padded to `[STARK-1]`, so each title, and each row after its first, starts 10 cells in.
  for (const id of ['STARK-1', 'STARK-2', 'STARK-3']) {
    const label = await pane.find({ type: 'Text', text: new RegExp(`^\\[${id}\\] Reads`) })
    wrapsWhole(label?.text, `[${id}] `, 64, 10)
  }
  expect(await pane.find({ type: 'Text', text: /…/ })).toBeUndefined()
})

test("with Pictures on, a long epic title's rows each count in the map, so each line still meets its own row", async ($, on) => {
  const seen = stage(on, longEpicsDisk(), { session: 'sg', root: '/r' })
  seen.isPlaced = true
  seen.ticketctl = { exitCode: 0, stdout: JSON.stringify({ item: { name: LONG } }) }
  on('store.get', () => ({ value: undefined }))
  on('ui.blit', () => ({ value: {} }))
  const clock = mock.clock(on, { now: T0 })
  await $.session.start({ cwd: '/r', surface: 'terminal', isInteractive: true })
  await clock.advance(1000)
  await clock.advance(1000)

  const pane = await $.ui.mount({ ...SUPERVISOR_PANE, props: { ...SUPERVISOR_PANE.props, bodyColumns: 64 } })
  // Three lines take 4 cells of trunk, so the words have 60: each title row is no wider, and never wraps.
  const label = await pane.find({ type: 'Text', text: /^\[STARK-2\] Reads/ })
  expect(label?.props.wrap).toBe('truncate-end')
  wrapsWhole(label?.text, '[STARK-2] ', 60, 10)
  const titleRows = String(label?.text).split('\n').length
  // The rows beside the trunk: the run's name, counts and bar; each group's line (3 rows); each epic's title rows; and the line of the epic in work.
  const rows = 3 + 3 * 3 + 3 * titleRows + 1
  expect(await pane.find({ type: 'Image', key: `fan-${rows - 1}` })).toBeDefined()
  expect(await pane.find({ type: 'Image', key: `fan-${rows}` })).toBeUndefined()
  expect(await pane.find({ type: 'Text', text: /…/ })).toBeUndefined()
})

test('with Pictures on, a pane too narrow for 8 cells of title beside the trunk draws the text Overview, which cuts no title', async ($, on) => {
  // A pane is never narrower than 40 columns, so only a long id leaves a title too little room beside the trunk.
  const id = 'LONGPROJECTKEYX-1234567890'
  const disk = {
    'supervisor-SUPERVISOR-1.json': JSON.stringify({ session: 'sg', epics: [id], orchestrators: { [id]: { launch: null, session: null, state: 'queued' } } }),
  }
  const seen = stage(on, disk, { session: 'sg', root: '/r' })
  seen.isPlaced = true
  seen.ticketctl = { exitCode: 0, stdout: JSON.stringify({ item: { name: LONG } }) }
  on('store.get', () => ({ value: undefined }))
  on('ui.blit', () => ({ value: {} }))
  const clock = mock.clock(on, { now: T0 })
  await $.session.start({ cwd: '/r', surface: 'terminal', isInteractive: true })
  await clock.advance(1000)
  await clock.advance(1000)

  // 40 columns: the trunk and `[<id>] ` leave the title fewer than 8 cells, so the map would cut its rows.
  const pane = await $.ui.mount({ ...SUPERVISOR_PANE, props: { ...SUPERVISOR_PANE.props, bodyColumns: 40 } })
  expect(await pane.find({ type: 'Image', key: 'fan-0' })).toBeUndefined()
  const label = await pane.find({ type: 'Text', text: new RegExp(`^\\[${id}\\] Reads`) })
  expect(label?.props.wrap).toBeUndefined()
  expect(String(label?.text).split('\n').join(' ').replace(/\s+/g, ' ')).toBe(`[${id}] ${LONG}`)
})

test("an ended Supervisor run keeps its pictures, with its clock at the run's end, and no poll moves it", async ($, on) => {
  const iso = (minutesAgo: number) => new Date(T0 - minutesAgo * MIN).toISOString()
  const disk = supervisorDisk()
  disk['supervisor-SUPERVISOR-1.log.jsonl'] =
    `${JSON.stringify({ at: iso(30), text: 'Started the run.' })}\n${JSON.stringify({ at: iso(10), text: 'Started the Orchestrator for the export work.' })}\n`
  const seen = stage(on, disk, { session: 'sg', root: '/r' })
  seen.isPlaced = true
  const blits: string[] = []
  on('ui.blit', (_$, e) => {
    blits.push(`${e.requestId} ${e.key}`)
    return { value: {} }
  })
  const clock = mock.clock(on, { now: T0 })
  await $.session.start({ cwd: '/r', surface: 'terminal', isInteractive: true })
  await clock.advance(1000)
  await clock.advance(1000)
  const pane = await $.ui.mount(SUPERVISOR_PANE)
  await pane.press({ key: 'tab-stats' })
  await clock.advance(1000)
  expect(blits).toContain('supervisor-board clock')

  // Supervisor deletes its run file: the board stays, and its clock stands at the run's end.
  delete disk['supervisor-SUPERVISOR-1.json']
  await clock.advance(1000)
  const ended = blits.length
  const stood = String((await pane.find({ type: 'Image', key: 'clock' }))?.props.alt)
  expect(stood).toMatch(/^00:30:0\d$/)
  await clock.advance(60_000)
  expect(blits.length).toBe(ended)
  // A redraw a minute later still shows the run's end.
  await pane.press({ key: 'tab-log' })
  // The steps' picture stops at the run's end too: the word under its right end is that time, not `now`.
  expect(await pane.find({ type: 'Image', key: 'log' })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: 'now' })).toBeUndefined()
  await pane.press({ key: 'tab-stats' })
  expect(String((await pane.find({ type: 'Image', key: 'clock' }))?.props.alt)).toBe(stood)
  await pane.press({ key: 'tab-overview' })
  expect(await pane.find({ type: 'Image', key: 'fan-0' })).toBeDefined()
  // The Pictures choice stays on the Settings tab of an ended run.
  await pane.press({ key: 'tab-settings' })
  expect(await pane.find({ type: 'Text', text: 'Pictures' })).toBeDefined()
})
