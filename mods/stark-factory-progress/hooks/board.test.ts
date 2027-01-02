import { expect, test } from 'claude-code/testing'

import { buildBoard, clockOf, nameOf, runsOf, settingsOf, startOf, stepCounts, summaryOf, tabOf } from './board'
import { isRunName } from './view'

const T0 = Date.parse('2026-10-29T12:00:00Z')
const MIN = 60_000
const iso = (minutesAgo: number) => new Date(T0 - minutesAgo * MIN).toISOString()
const ticket = (id: string, stage: string, minutesAgo = 10, extra: Record<string, unknown> = {}) =>
  JSON.stringify({ id, title: `demo: work on ${id}`, stage, pr: null, updated: iso(minutesAgo), ...extra })

test('a settings file is never a run file', () => {
  expect(isRunName('run-STARK-10.json')).toBe(true)
  expect(isRunName('run-STARK-10.settings.json')).toBe(false)
  const files = {
    'run-STARK-10.json': JSON.stringify({ epic: 'STARK-10', session: 's', tickets: ['STARK-1'] }),
    'run-STARK-10.settings.json': JSON.stringify({ maxWorkers: 2 }),
  }
  // The settings file is the newest, and still no run.
  const mtimes = new Map([['run-STARK-10.json', T0 - MIN], ['run-STARK-10.settings.json', T0]])
  expect(runsOf(files, mtimes).map(r => r.launchId)).toEqual(['STARK-10'])
})

test('the most recently active run comes first, by its ticket files and heartbeats', () => {
  const files = {
    'run-ORCHESTRATOR-1.json': JSON.stringify({ epic: 'STARK-1', session: 'a', tickets: ['STARK-2'] }),
    'run-STARK-5.json': JSON.stringify({ epic: 'STARK-5', session: 'b', tickets: ['STARK-6', 'STARK-6'] }),
  }
  const mtimes = new Map([
    ['run-ORCHESTRATOR-1.json', T0],
    ['run-STARK-5.json', T0 - 60 * MIN],
    ['STARK-6.beat.json', T0 + MIN],
  ])
  const runs = runsOf(files, mtimes)
  expect(runs.map(r => [r.launchId, r.epic])).toEqual([['STARK-5', 'STARK-5'], ['ORCHESTRATOR-1', 'STARK-1']])
  expect(runs[0]?.tickets).toEqual(['STARK-6'])
})

test("settings take the file's value, else the launch's, else the default; a wrong type reads as absent", () => {
  const [run] = runsOf(
    { 'run-X.json': JSON.stringify({ epic: 'X', session: 's', tickets: [], maxWorkers: 5, executorAgent: 'codex' }) },
    new Map(),
  )
  if (run === undefined) throw new Error('no run')
  expect(settingsOf(run, undefined)).toEqual({ decideForMe: true, maxWorkers: 5, followUps: true, executorAgent: 'codex' })
  expect(settingsOf(run, '{ not json')).toEqual(settingsOf(run, undefined))
  expect(settingsOf(run, JSON.stringify({ decideForMe: false, maxWorkers: 2, followUps: 'yes', executorAgent: 'gpt' }))).toEqual({
    decideForMe: false,
    maxWorkers: 2,
    followUps: true,
    executorAgent: 'codex',
  })
  // Each flag's false in the file wins over its default.
  expect(settingsOf(run, JSON.stringify({ followUps: false }))).toMatchObject({ decideForMe: true, followUps: false })
  // Out of range reads as absent too.
  expect(settingsOf(run, JSON.stringify({ maxWorkers: 9 })).maxWorkers).toBe(5)
  // A launch above the pane's range keeps its N; it is not read as the default.
  const [wide] = runsOf({ 'run-W.json': JSON.stringify({ epic: 'W', session: 's', tickets: [], maxWorkers: 10 }) }, new Map())
  if (wide === undefined) throw new Error('no run')
  expect(settingsOf(wide, undefined).maxWorkers).toBe(10)
  const [v1] = runsOf({ 'run-Y.json': JSON.stringify({ epic: 'Y', session: 's', tickets: [] }) }, new Map())
  if (v1 === undefined) throw new Error('no run')
  expect(settingsOf(v1, undefined)).toEqual({ decideForMe: true, maxWorkers: 3, followUps: true, executorAgent: 'claude' })
})

test('an Agy launch keeps its Executor type after a settings edit', () => {
  const [run] = runsOf({ 'run-X.json': JSON.stringify({ epic: 'X', session: 's', tickets: [], executorAgent: 'agy' }) }, new Map())
  if (run === undefined) throw new Error('no run')
  const settings = settingsOf(run, undefined)
  expect(settings.executorAgent).toBe('agy')
  expect(settingsOf(run, JSON.stringify({ ...settings, maxWorkers: 1 }))).toMatchObject({ executorAgent: 'agy', maxWorkers: 1 })
})

test("a ticket's name comes from its file, else the run file's titles, else it has none", () => {
  const files: Record<string, string> = {
    'run-STARK-10.json': JSON.stringify({
      epic: 'STARK-10',
      session: 'orchestrator',
      tickets: ['STARK-1', 'STARK-2', 'STARK-3', 'STARK-4', 'STARK-5'],
      titles: {
        'STARK-1': 'demo: the launch title',
        'STARK-2': 'bragi: speak the hints (slice 2 of 3)',
        'STARK-4': 42,
        'STARK-9': 'not in this run',
      },
    }),
    // The worker's title wins over the one Orchestrator wrote at launch.
    'STARK-1.json': ticket('STARK-1', 'pr'),
    // A file that names no title, and no title in the run file.
    'STARK-3.json': JSON.stringify({ id: 'STARK-3', stage: 'pr', pr: null, updated: iso(10) }),
  }
  const [run] = runsOf(files, new Map())
  expect(run?.titles).toEqual({ 'STARK-1': 'demo: the launch title', 'STARK-2': 'bragi: speak the hints (slice 2 of 3)' })
  const board = buildBoard('orchestrator', '', T0, files, new Map(), {})
  if (board === null) throw new Error('no board')
  const by = (id: string) => board.rows.find(r => r.id === id)
  expect(by('STARK-1')).toMatchObject({ name: 'Work on STARK-1', repo: 'demo' })
  // A ticket with no file yet takes its name, repo and slice from the run file; its detail keeps the whole title.
  expect(by('STARK-2')).toMatchObject({ name: 'Speak the hints', repo: 'bragi', slice: 'slice 2 of 3', tone: 'none' })
  expect(by('STARK-2')?.detail).toEqual(['bragi: speak the hints (slice 2 of 3)', 'Its worker has not started yet.'])
  expect(board.repos).toEqual(['demo', 'bragi'])
  // No title anywhere, or one of the wrong type: no name, so the pane shows the id alone.
  expect(by('STARK-3')?.name).toBe('')
  expect(by('STARK-3')?.detail[0]).toMatch(/^In this step since/)
  expect(by('STARK-4')).toMatchObject({ name: '', detail: ['Its worker has not started yet.'] })
  expect(by('STARK-5')?.name).toBe('')
})

test('a ticket id that names a built-in object key reads no title from the run file', () => {
  const files = { 'run-X.json': JSON.stringify({ epic: 'X', session: 'orchestrator', tickets: ['toString', 'constructor'], titles: {} }) }
  const board = buildBoard('orchestrator', '', T0, files, new Map(), {})
  expect(board?.rows.map(r => r.name)).toEqual(['', ''])
})

test("a run starts at its log's oldest line, else when Orchestrator's stats began, else never", () => {
  const line = (min: number) => JSON.stringify({ at: new Date(T0 - min * MIN).toISOString(), text: 'a step' })
  const orchestrator = JSON.stringify({ session: 'g', since: new Date(T0 - 30 * MIN).toISOString() })
  // Lines are not in time order: the oldest wins, and a line that does not parse is skipped.
  expect(startOf(`${line(5)}\n{ half\n${line(90)}\n`, orchestrator)).toBe(T0 - 90 * MIN)
  expect(startOf(undefined, orchestrator)).toBe(T0 - 30 * MIN)
  expect(startOf('{ half', undefined)).toBe(null)
})

test("an epic's title drops its `EPIC:` lead too", () => {
  expect(nameOf('EPIC: goldfinger: agents list, open and use a menu bar icon').name).toBe('Agents list, open and use a menu bar icon')
  expect(nameOf('epic: demo (slice 1 of 2)')).toEqual({ name: 'Demo', repo: null, slice: 'slice 1 of 2' })
  expect(nameOf('EPIC: [bug] demo: say the names')).toEqual({ name: 'Say the names', repo: 'demo', slice: null })
})

test('a name drops the repo lead and the slice tail', () => {
  expect(nameOf('bragi: speech-to-text hints from the words file (slice 4 of 7)')).toEqual({
    name: 'Speech-to-text hints from the words file',
    repo: 'bragi',
    slice: 'slice 4 of 7',
  })
  expect(nameOf('Add the export command')).toEqual({ name: 'Add the export command', repo: null, slice: null })
  // A kind tag before the repo lead goes too; the row's detail keeps the whole title.
  expect(nameOf('[bug] bragi: Google ends 1 in 9 Hebrew streams')).toEqual({
    name: 'Google ends 1 in 9 Hebrew streams',
    repo: 'bragi',
    slice: null,
  })
})

test('each verdict reads calmly, and the ones worth a look say why', () => {
  const files: Record<string, string> = {
    'run-STARK-10.json': JSON.stringify({
      epic: 'STARK-10',
      session: 'orchestrator',
      tickets: ['STARK-1', 'STARK-2', 'STARK-3', 'STARK-4', 'STARK-5', 'STARK-6', 'STARK-7'],
    }),
    'STARK-1.json': ticket('STARK-1', 'closed'),
    'STARK-2.json': ticket('STARK-2', 'review'),
    'STARK-3.json': ticket('STARK-3', 'pr', 120),
    'STARK-4.json': ticket('STARK-4', 'blocked', 41, { pr: 'https://github.com/acme/demo/pull/4' }),
    'STARK-5.json': ticket('STARK-5', 'pr'),
    'STARK-5.beat.json': JSON.stringify({ lastActivity: iso(20), running: null, minutes: [], recent: [] }),
    'STARK-6.json': ticket('STARK-6', 'pr'),
    'STARK-6.beat.json': JSON.stringify({
      lastActivity: iso(1),
      running: null,
      minutes: [],
      recent: [true, true, true, true, true, true, false, false, false, false],
    }),
  }
  const board = buildBoard('orchestrator', '', T0, files, new Map(), {})
  if (board === null) throw new Error('no board')
  const by = (id: string) => board.rows.find(r => r.id === id)
  expect(by('STARK-1')).toMatchObject({ tone: 'done', state: 'shipped', status: '', at: 5, attention: null })
  expect(by('STARK-2')).toMatchObject({ tone: 'move', state: 'review', status: '10m', at: 2, attention: null })
  // Stalled is slow that is worth a look.
  expect(by('STARK-3')).toMatchObject({ tone: 'warn', state: 'slow', status: '2h00m', attention: 'no stage change or commit for 2h00m' })
  // A blocked ticket with a PR stopped at the PR station.
  expect(by('STARK-4')).toMatchObject({ tone: 'warn', state: 'blocked', status: '41m', at: 1, attention: 'blocked for 41m' })
  expect(by('STARK-5')).toMatchObject({ tone: 'idle', state: 'quiet', status: '20m', attention: 'no tool call for 20m' })
  // A ticket whose calls fail keeps its step's state; the box says why it is worth a look.
  expect(by('STARK-6')).toMatchObject({ tone: 'warn', state: 'pr', attention: '6 of the last 10 calls failed' })
  expect(by('STARK-7')).toMatchObject({ tone: 'none', state: 'todo', status: '', at: -1 })
  expect([board.done, board.inProgress, board.notStarted]).toEqual([1, 5, 1])
  expect(board.isOwn).toBe(true)
  expect(board.rows.map(r => `${r.state} ${r.status} ${r.attention ?? ''}`).join(' ')).not.toMatch(/left|ETA|~\d/)
})

test('a held ticket is worth a look, even while its worker is quiet', () => {
  const files: Record<string, string> = {
    'run-STARK-10.json': JSON.stringify({ epic: 'STARK-10', session: 'orchestrator', tickets: ['STARK-1', 'STARK-2'] }),
    'STARK-1.json': ticket('STARK-1', 'review', 120, { hold: 'merge' }),
    'STARK-1.beat.json': JSON.stringify({ lastActivity: iso(40), running: null, minutes: [], recent: [] }),
    'STARK-2.json': ticket('STARK-2', 'merged', 3, { hold: 'release' }),
  }
  const board = buildBoard('orchestrator', '', T0, files, new Map(), {})
  if (board === null) throw new Error('no board')
  expect(board.rows[0]).toMatchObject({
    tone: 'warn',
    state: 'held',
    status: 'merge · 2h00m',
    at: 2,
    attention: 'held by its settings: merge',
  })
  expect(board.rows[1]).toMatchObject({ at: 3, attention: 'held by its settings: release' })
})

test('each step has its own state, and slow, a long call and no call each read apart', () => {
  const beat = (lastMin: number, running: { tool: string; since: string } | null, updatedMin = 0) =>
    JSON.stringify({ updated: iso(updatedMin), lastActivity: iso(lastMin), running, minutes: [], recent: [] })
  const files: Record<string, string> = {
    'run-STARK-10.json': JSON.stringify({
      epic: 'STARK-10',
      session: 'orchestrator',
      tickets: ['STARK-1', 'STARK-2', 'STARK-3', 'STARK-4', 'STARK-5', 'STARK-6', 'STARK-7'],
    }),
    // Its session died in a call 25 min ago: the heartbeat stopped, so the call never ends. Terminated, not a long call.
    'STARK-7.json': ticket('STARK-7', 'review', 30),
    'STARK-7.beat.json': beat(25, { tool: 'Bash', since: iso(25) }, 25),
    'STARK-1.json': ticket('STARK-1', 'ticket', 30),
    'STARK-2.json': ticket('STARK-2', 'pr', 0),
    'STARK-3.json': ticket('STARK-3', 'merged', 5),
    // 50 min with no stage change or commit: slow, and not yet worth a look.
    'STARK-4.json': ticket('STARK-4', 'pr', 50),
    'STARK-4.beat.json': beat(1, null),
    // One Bash call has run 25 min, with no other: a long call, not a quiet worker.
    'STARK-5.json': ticket('STARK-5', 'review', 30),
    'STARK-5.beat.json': beat(25, { tool: 'Bash', since: iso(25) }),
    'STARK-6.json': ticket('STARK-6', 'review', 30),
    'STARK-6.beat.json': beat(25, null),
  }
  const board = buildBoard('orchestrator', '', T0, files, new Map(), {})
  if (board === null) throw new Error('no board')
  const by = (id: string) => board.rows.find(r => r.id === id)
  expect(by('STARK-1')).toMatchObject({ state: 'starting', status: '30m', tone: 'move' })
  expect(by('STARK-2')).toMatchObject({ state: 'pr', status: '0m' })
  expect(by('STARK-3')).toMatchObject({ state: 'merged', status: '5m' })
  expect(by('STARK-4')).toMatchObject({ state: 'slow', status: '50m', tone: 'warn', attention: null })
  expect(by('STARK-5')).toMatchObject({ state: 'running', status: '25m', tone: 'idle', attention: 'one Bash call has run for 25m' })
  expect(by('STARK-6')).toMatchObject({ state: 'quiet', status: '25m', tone: 'idle', attention: 'no tool call for 25m' })
  expect(by('STARK-7')).toMatchObject({ state: 'terminated', status: '25m', tone: 'idle', at: 2, attention: null })
})

test("a ticket whose worker's session ended reads terminated at its station, held or not, and goes back once a session writes again", () => {
  const beat = (updatedMin: number, running: { tool: string; since: string } | null = null) =>
    JSON.stringify({ updated: iso(updatedMin), lastActivity: iso(updatedMin), running, minutes: [], recent: [] })
  const files: Record<string, string> = {
    'run-STARK-10.json': JSON.stringify({
      epic: 'STARK-10',
      session: 'orchestrator',
      tickets: ['STARK-1', 'STARK-2', 'STARK-3', 'STARK-4', 'STARK-5', 'STARK-6', 'STARK-7', 'STARK-8', 'STARK-9'],
    }),
    // Stood down on the operator's word with its merge held, 28 min ago, inside its last call.
    'STARK-1.json': ticket('STARK-1', 'review', 40, { hold: 'merge', pr: 'https://github.com/acme/demo/pull/1' }),
    'STARK-1.beat.json': beat(28, { tool: 'Bash', since: iso(28) }),
    // Its session ended 4 min after a stage change: no step state, though its last milestone is new.
    'STARK-2.json': ticket('STARK-2', 'pr', 8),
    'STARK-2.beat.json': beat(4),
    // A heartbeat just under 3 min old: the tab lives.
    'STARK-3.json': ticket('STARK-3', 'pr', 8),
    'STARK-3.beat.json': beat(2.9),
    // A blocked or a closed ticket keeps its state when its session ends.
    'STARK-4.json': ticket('STARK-4', 'blocked', 30),
    'STARK-4.beat.json': beat(20),
    'STARK-5.json': ticket('STARK-5', 'closed', 30),
    'STARK-5.beat.json': beat(20),
    // No heartbeat (a Codex worker), or one with no time, tells no end.
    'STARK-6.json': ticket('STARK-6', 'pr', 8),
    'STARK-7.json': ticket('STARK-7', 'pr', 8),
    'STARK-7.beat.json': JSON.stringify({ lastActivity: iso(1), running: null, minutes: [], recent: [] }),
    // Merged into the run's branch on a `ship deferred`: its worker stood down by design, inside its last call.
    'STARK-8.json': ticket('STARK-8', 'merged', 30, { ship: 'deferred', pr: 'https://github.com/acme/demo/pull/8' }),
    'STARK-8.beat.json': beat(20, { tool: 'Bash', since: iso(20) }),
    // An older file at `merged` with no `ship` field reads as it did: its ended session is terminated.
    'STARK-9.json': ticket('STARK-9', 'merged', 30),
    'STARK-9.beat.json': beat(20),
  }
  const board = buildBoard('orchestrator', '', T0, files, new Map(), {})
  if (board === null) throw new Error('no board')
  const by = (id: string) => board.rows.find(r => r.id === id)
  expect(by('STARK-1')).toMatchObject({ state: 'terminated', status: '28m', tone: 'idle', at: 2, attention: null, tab: null })
  expect(by('STARK-2')).toMatchObject({ state: 'terminated', status: '4m', at: 1, attention: null })
  expect(by('STARK-3')).toMatchObject({ state: 'pr', tone: 'move' })
  expect(by('STARK-4')).toMatchObject({ state: 'blocked' })
  expect(by('STARK-5')).toMatchObject({ state: 'shipped', tone: 'done', status: '' })
  expect(by('STARK-8')).toMatchObject({ state: 'done', tone: 'done', status: 'waits on the ship', at: 5, attention: null })
  expect(by('STARK-9')).toMatchObject({ state: 'terminated', at: 3 })
  expect(by('STARK-6')).toMatchObject({ state: 'pr' })
  expect(by('STARK-7')).toMatchObject({ state: 'pr' })
  // Its detail says when the session ended; its last call never ends, so no line says it runs, and its hour draws no long call.
  expect(by('STARK-1')?.detail).toContain(`Its worker's session ended at ${clockOf(T0 - 28 * MIN)}.`)
  expect(by('STARK-1')?.detail.some(line => line.startsWith('Running'))).toBe(false)
  expect(by('STARK-1')?.cells.some(c => c.kind === 'running')).toBe(false)
  expect(by('STARK-1')?.hour?.runningFrom).toBeNull()
  expect(by('STARK-4')?.detail.some(line => line.startsWith("Its worker's session ended"))).toBe(false)
  expect(by('STARK-5')?.detail.some(line => line.startsWith("Its worker's session ended"))).toBe(false)
  expect(by('STARK-8')?.detail.some(line => line.startsWith("Its worker's session ended") || line.startsWith('Running'))).toBe(false)
  // Terminated tickets are not in progress; they still count at their station in the graph.
  expect([board.done, board.shipped, board.inProgress, board.terminated, board.notStarted]).toEqual([2, 1, 4, 3, 0])
  expect(stepCounts(board.rows).map(s => s.count)).toEqual([0, 1, 4, 1, 1, 2])

  // A relaunch writes a fresh heartbeat: the ticket reads its live state again.
  const relaunched = buildBoard('orchestrator', '', T0, { ...files, 'STARK-1.beat.json': beat(0) }, new Map(), {})
  expect(relaunched?.rows[0]).toMatchObject({ state: 'held', status: 'merge · 40m' })
  expect(relaunched?.terminated).toBe(2)
})

test("a ticket's tab is open while its heartbeat is under 3 minutes old and names a valid surface", () => {
  const SURFACE = '0A1B2C3D-4E5F-4A6B-8C7D-9E0F1A2B3C4D'
  const beat = (updatedMin: number, surface: unknown) =>
    JSON.stringify({ updated: iso(updatedMin), lastActivity: iso(1), running: null, minutes: [], recent: [], surface })
  const files: Record<string, string> = {
    'run-STARK-10.json': JSON.stringify({
      epic: 'STARK-10',
      session: 'orchestrator',
      tickets: ['STARK-1', 'STARK-2', 'STARK-3', 'STARK-4', 'STARK-5'],
    }),
    'STARK-1.json': ticket('STARK-1', 'pr'),
    'STARK-1.beat.json': beat(2, SURFACE),
    // A heartbeat 3 min old: the tab closed, or its session ended.
    'STARK-2.json': ticket('STARK-2', 'pr'),
    'STARK-2.beat.json': beat(3, SURFACE),
    // A missing surface, including a heartbeat from before the field, names no tab.
    'STARK-3.json': ticket('STARK-3', 'pr'),
    'STARK-3.beat.json': beat(0, null),
    'STARK-4.json': ticket('STARK-4', 'pr'),
    'STARK-4.beat.json': JSON.stringify({ updated: iso(0), lastActivity: iso(1), running: null, minutes: [], recent: [] }),
    // A value that is no surface id never reaches muxctl: it could read as a flag.
    'STARK-5.json': ticket('STARK-5', 'pr'),
    'STARK-5.beat.json': beat(0, '--help'),
  }
  const board = buildBoard('orchestrator', '', T0, files, new Map(), {})
  expect(board?.rows.map(r => r.tab)).toEqual([{ app: 'cmux', surface: SURFACE }, null, null, null, null])
})

test('only a known app or a legacy heartbeat can open a tab', () => {
  const surface = '0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d'
  const beat = { updated: iso(1), surface }
  expect(tabOf({ ...beat, app: 'podium' }, T0)).toEqual({ app: 'podium', surface })
  expect(tabOf({ ...beat, app: 'cmux' }, T0)).toEqual({ app: 'cmux', surface })
  for (const app of ['cli', 'tmux', '', null, 1]) expect(tabOf({ ...beat, app }, T0)).toBeNull()
  expect(tabOf({ ...beat, app: 'podium', surface: '--help' }, T0)).toBeNull()
  expect(tabOf({ ...beat, app: 'podium', updated: iso(3) }, T0)).toBeNull()
})

test("a closed ticket's call still marked running is stale: no long call in its hour, no Running line", () => {
  const files = (stage: string) => ({
    'run-STARK-10.json': JSON.stringify({ epic: 'STARK-10', session: 's', tickets: ['STARK-1'] }),
    'STARK-1.json': ticket('STARK-1', stage, 30),
    'STARK-1.beat.json': JSON.stringify({ lastActivity: iso(25), running: { tool: 'Bash', since: iso(25) }, minutes: [], recent: [] }),
  })
  const closed = buildBoard('s', '', T0, files('closed'), new Map(), {})?.rows[0]
  expect(closed?.cells.some(c => c.kind === 'running')).toBe(false)
  expect(closed?.detail.some(line => line.startsWith('Running'))).toBe(false)
  expect(closed?.detail).toContain('Last tool call 25m ago.')
  // The same heartbeat on an open ticket is a real long call.
  const open = buildBoard('s', '', T0, files('review'), new Map(), {})?.rows[0]
  expect(open?.cells.some(c => c.kind === 'running')).toBe(true)
  expect(open?.detail).toContain('Running Bash for 25m.')
})

test('the graph counts each ticket at its step, and the ones worth a look there', () => {
  const steps = stepCounts([
    { at: -1, tone: 'none', attention: null },
    { at: 5, tone: 'done', attention: null },
    { at: 2, tone: 'move', attention: null },
    { at: 1, tone: 'warn', attention: 'blocked' },
    // A ticket file whose stage is no station counts at the first one.
    { at: -1, tone: 'idle', attention: 'no tool call for 20m' },
    { at: 3, tone: 'warn', attention: 'held by its settings: merge' },
  ])
  expect(steps.map(s => [s.label, s.count, s.looks])).toEqual([
    ['not started', 1, 0],
    ['ticket', 1, 1],
    ['PR', 1, 1],
    ['review', 1, 0],
    ['merge', 1, 1],
    ['done', 1, 0],
  ])
  expect(stepCounts([]).every(s => s.count === 0)).toBe(true)
})

test("the Overview's summary says what the run works on and where it stands, in plain sentences", () => {
  type In = Parameters<typeof summaryOf>[0]
  const rows = (looks: number, total: number) => Array.from({ length: total }, (_, i) => ({ attention: i < looks ? 'blocked' : null })) as unknown as In['rows']
  const board = (over: Partial<In> & { total?: number; looks?: number }): In => ({
    launchId: 'STARK-1200',
    epic: 'STARK-1200',
    title: 'Export the reading list',
    repos: ['bragi'],
    rows: rows(over.looks ?? 0, over.total ?? 4),
    done: 1,
    shipped: 0,
    inProgress: 2,
    notStarted: 1,
    terminated: 0,
    log: { days: [], older: 0 },
    ...over,
  })

  // A title says the work; the id, the count of tickets and the repos stand under it.
  expect(summaryOf(board({}))).toEqual({
    work: 'Export the reading list',
    where: 'STARK-1200 · 4 tickets in bragi',
    status: '1 of 4 tickets is done. 2 are in progress. 1 is not started.',
    looks: null,
    latest: null,
  })
  // With no title, the id says the work, and it is not said again under it.
  expect(summaryOf(board({ title: null, repos: [] }))).toMatchObject({ work: 'STARK-1200', where: '4 tickets' })
  expect(summaryOf(board({ repos: ['bragi', 'idun'] })).where).toBe('STARK-1200 · 4 tickets in bragi + idun')
  // With no repo known yet, a launch id that is not the epic's stands there.
  expect(summaryOf(board({ repos: [], launchId: 'ORCHESTRATOR-7' })).where).toBe('STARK-1200 · 4 tickets · ORCHESTRATOR-7')

  // Each count is its own sentence, and a count of 0 is left out.
  expect(summaryOf(board({ done: 0, inProgress: 1, notStarted: 3 })).status).toBe('No ticket is done yet. 1 is in progress. 3 are not started.')
  expect(summaryOf(board({ done: 3, inProgress: 1, notStarted: 0 })).status).toBe('3 of 4 tickets are done. 1 is in progress.')
  // A ticket whose worker's session ended is no ticket in progress: it has a sentence of its own.
  expect(summaryOf(board({ done: 1, inProgress: 1, terminated: 2, notStarted: 0 })).status).toBe(
    '1 of 4 tickets is done. 1 is in progress. 2 are terminated.',
  )
  expect(summaryOf(board({ done: 2, inProgress: 0, terminated: 1, notStarted: 1 })).status).toBe(
    '2 of 4 tickets are done. 1 is terminated. 1 is not started.',
  )
  expect(summaryOf(board({ done: 4, inProgress: 0, notStarted: 0 })).status).toBe('All 4 tickets are done.')
  expect(summaryOf(board({ total: 1, done: 1, inProgress: 0, notStarted: 0 })).status).toBe('The 1 ticket is done.')
  // Of the done tickets, the shipped ones have a sentence of their own; all shipped is the run's whole ending.
  expect(summaryOf(board({ done: 3, shipped: 1, inProgress: 1, notStarted: 0 })).status).toBe('3 of 4 tickets are done. 1 of them is shipped. 1 is in progress.')
  expect(summaryOf(board({ done: 4, shipped: 2, inProgress: 0, notStarted: 0 })).status).toBe('All 4 tickets are done. 2 of them are shipped.')
  expect(summaryOf(board({ done: 4, shipped: 4, inProgress: 0, notStarted: 0 })).status).toBe('All 4 tickets are shipped.')
  expect(summaryOf(board({ total: 1, done: 1, shipped: 1, inProgress: 0, notStarted: 0 })).status).toBe('The 1 ticket is shipped.')
  expect(summaryOf(board({ total: 0, done: 0, inProgress: 0, notStarted: 0 }))).toMatchObject({ status: 'The run has no ticket yet.', where: 'STARK-1200 · 0 tickets in bragi' })
  // Counts only: nothing forecasts the time left.
  expect(summaryOf(board({})).status).not.toMatch(/left|ETA|~\d/)

  // The tickets worth a look, as a sentence.
  expect(summaryOf(board({ looks: 1 })).looks).toBe('1 ticket is worth a look.')
  expect(summaryOf(board({ looks: 2 })).looks).toBe('2 tickets are worth a look.')

  // The newest step of the logs, after its time; a step of the run's own log names no one.
  const step = (who: string | null, text: string) => ({ at: T0, clock: '12:41', who, id: null, isRun: who === null, text })
  const log = (...entries: ReturnType<typeof step>[]) => ({ days: [{ label: null as string | null, entries }], older: 0 })
  expect(summaryOf(board({ log: log(step('Cache the export index', 'Opened the PR.'), step('Orchestrator', 'Started 2 Executors.')) })).latest).toBe(
    'Last step, 12:41: Cache the export index: Opened the PR.',
  )
  expect(summaryOf(board({ log: log(step(null, 'Started 2 Executors.')) })).latest).toBe('Last step, 12:41: Started 2 Executors.')
})

test("the summary's last step says its day when it is not from today", () => {
  const step = { at: T0, clock: '23:50', who: 'Orchestrator', id: null, isRun: true, text: 'Started 2 Executors.' }
  const latest = (label: string | null) =>
    summaryOf({ launchId: 'STARK-1', epic: 'STARK-1', title: null, repos: [], rows: [], done: 0, shipped: 0, inProgress: 0, notStarted: 0, terminated: 0, log: { days: [{ label, entries: [step] }], older: 0 } }).latest
  expect(latest(null)).toBe('Last step, 23:50: Orchestrator: Started 2 Executors.')
  expect(latest('Today')).toBe('Last step, 23:50: Orchestrator: Started 2 Executors.')
  expect(latest('Yesterday')).toBe('Last step, yesterday 23:50: Orchestrator: Started 2 Executors.')
  expect(latest('Sat 28 Nov')).toBe('Last step, Sat 28 Nov 23:50: Orchestrator: Started 2 Executors.')
})
