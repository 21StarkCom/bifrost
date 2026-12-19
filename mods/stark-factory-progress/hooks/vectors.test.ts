import { expect, test } from 'claude-code/testing'

import type { BoardRow, BoardState, RowHour } from '../types'
import type { StepCount } from './board'
import { clockOf } from './board'
import { burnSvg, COLUMN, hourSvg, hourWords, INKS, keySvg, PILL_TINT, pillSvg, rowSvg, runSvg, STATE_INK, wideOf, WORD_INKS } from './vectors'
import type { Ink } from './vectors'

const T0 = Date.parse('2026-10-29T12:00:00Z')
const MIN = 60_000
const WIDE = 640

const steps = (counts: readonly number[]): StepCount[] =>
  ['not started', 'ticket', 'PR', 'review', 'merge', 'done'].map((label, i) => ({ label, tone: 'move', count: counts[i] ?? 0, looks: 0 }))

/** A row with only what the burn-up reads: when its worker started and when it closed, in minutes before T0. */
const row = (started: number | null, closed: number | null) =>
  ({ started: started === null ? null : T0 - started * MIN, closed: closed === null ? null : T0 - closed * MIN }) as unknown as BoardRow

const hour = (calls: readonly [number, number][], marks: number[] = [], runningFrom: number | null = null): RowHour => ({
  minutes: calls.map(([c, f]) => ({ calls: c, fails: f })),
  marks,
  runningFrom,
})

/** Each class a picture names, `f-done`, `s-track`, `c-done` or `t-pr`. */
const classesOf = (source: string) => [...new Set([...source.matchAll(/class="([fsct]-\w+)"/g)].map(m => m[1] ?? ''))]

/** The WCAG relative luminance of `#rrggbb`. */
function luminance(hex: string): number {
  const part = (at: number) => {
    const v = Number.parseInt(hex.slice(at, at + 2), 16) / 255

    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
  }

  return 0.2126 * part(1) + 0.7152 * part(3) + 0.0722 * part(5)
}

/** The WCAG contrast of two colors. */
const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number]

  return (hi + 0.05) / (lo + 0.05)
}

/** `over` at `alpha` on `ground`, as `#rrggbb`. */
const blend = (over: string, ground: string, alpha: number) =>
  `#${[1, 3, 5]
    .map(at => Math.round(Number.parseInt(over.slice(at, at + 2), 16) * alpha + Number.parseInt(ground.slice(at, at + 2), 16) * (1 - alpha)))
    .map(v => v.toString(16).padStart(2, '0'))
    .join('')}`

test('each picture is one SVG document, under the engine cap, with a light and a dark rule for every class it names', () => {
  const pictures = [
    runSvg(steps([1, 0, 2, 1, 0, 1]), { done: 1, inProgress: 3, notStarted: 1, terminated: 0 }, WIDE),
    burnSvg({ rows: [row(60, 30), row(50, null)], started: T0 - 60 * MIN, readAt: T0 }, WIDE),
    rowSvg({ at: 2, state: 'review' }, hour(Array.from({ length: 60 }, () => [9, 2] as [number, number]), [3], 40), 9, WIDE),
    rowSvg({ at: 5, state: 'done' }, null, 1, WIDE),
    rowSvg({ at: 1, state: 'blocked' }, null, 1, WIDE),
    hourSvg(hour([[4, 1]], [0]), 4, WIDE),
    pillSvg('held', 'HELD'),
    keySvg('Last hour:', [{ ink: 'bar', words: 'calls a minute', mark: 'bar' }], WIDE),
  ]
  for (const p of pictures) {
    expect(p).not.toBeNull()
    const source = p?.source ?? ''
    expect(source.startsWith('<svg xmlns="http://www.w3.org/2000/svg" ')).toBe(true)
    expect(source.endsWith('</svg>')).toBe(true)
    expect(source.length).toBeLessThan(131_072)
    expect(source).toContain('@media (prefers-color-scheme: dark){')
    // An image runs no script: the picture holds none, and no handler.
    expect(source).not.toMatch(/<script|\son\w+=/)
    const named = classesOf(source)
    expect(named.length).toBeGreaterThan(0)
    for (const name of named) {
      // Once for the light theme, once in the dark block; never a rule with no color.
      expect(source.split(`.${name}{`).length - 1).toBe(2)
      expect(source).not.toContain(`.${name}{fill:undefined`)
    }
    // A picture carries only the rules of the classes it names.
    expect([...source.matchAll(/\.([fsct]-\w+)\{/g)].length).toBe(named.length * 2)
    expect(p?.alt).not.toBe('')
  }
})

test('a picture is drawn as wide as its slot of columns, within its bounds', () => {
  expect(wideOf(83)).toBe(Math.round(83 * COLUMN))
  expect(wideOf(10)).toBe(360)
  expect(wideOf(400)).toBe(960)
  expect(runSvg(steps([1]), { done: 0, inProgress: 0, notStarted: 1, terminated: 0 }, 500).source).toContain('width="500" height="136"')
})

test("the run's ring has an arc for each step with a ticket, as long as its share, the done ones first, and a key of each arc", () => {
  const { source, alt } = runSvg(steps([1, 0, 2, 1, 0, 1]), { done: 1, inProgress: 3, notStarted: 1, terminated: 0 }, WIDE)
  expect(alt).toBe('1 done, 3 in progress, 1 not started. not started 1, ticket 0, PR 2, review 1, merge 0, done 1.')
  const arcs = [...source.matchAll(/class="s-(\w+)" stroke-width="14" stroke-dasharray="([\d.]+) [\d.]+" stroke-dashoffset="(-?[\d.]+)"/g)].map(m => ({
    ink: m[1],
    length: Number(m[2]),
    from: -Number(m[3]),
  }))
  // From the top: done, then back along the spine.
  expect(arcs.map(a => a.ink)).toEqual(['done', 'review', 'pr', 'todo'])
  // PR holds two tickets, review one: its arc is as long as two of review's, and the gap between two arcs.
  expect(Math.abs((arcs[2]?.length ?? 0) - 2 * (arcs[1]?.length ?? 0) - 3)).toBeLessThan(0.3)
  // Each arc starts where the one before it ends.
  expect(arcs.map(a => a.from).every((from, i, all) => i === 0 || from > (all[i - 1] ?? 0))).toBe(true)
  // The done count stands in the ring, over the count of all.
  expect(source).toContain('class="f-strong">1</text>')
  expect(source).toContain('>of 5 done</text>')
  expect(source).toContain('class="f-starting">3</tspan>')
  // The key names only the arcs the ring draws, in the ring's order, each with its count.
  expect([...source.matchAll(/font-size="12.5" class="f-label">([^<]+)<\/text>/g)].map(m => m[1])).toEqual(['done', 'review', 'PR', 'not started'])
  expect([...source.matchAll(/text-anchor="end" class="f-strong">(\d+)<\/text>/g)].map(m => m[1])).toEqual(['1', '1', '2', '1'])
  expect([...source.matchAll(/r="4.5" class="f-(\w+)"/g)].map(m => m[1])).toEqual(['done', 'review', 'pr', 'todo'])

  // One step alone is a whole ring, with no gap.
  const whole = runSvg(steps([0, 0, 0, 0, 0, 4]), { done: 4, inProgress: 0, notStarted: 0, terminated: 0 }, WIDE)
  expect(whole.source).toContain(`stroke-dasharray="${(Math.round(2 * Math.PI * 50 * 10) / 10).toString()} 0"`)

  // A ticket whose worker's session ended is no ticket in progress: its count takes a line of its own, and the card grows by it.
  const ended = runSvg(steps([0, 0, 1, 2, 0, 1]), { done: 1, inProgress: 1, notStarted: 0, terminated: 2 }, 360)
  expect(ended.alt).toBe('1 done, 1 in progress, 0 not started, 2 terminated. not started 0, ticket 0, PR 1, review 2, merge 0, done 1.')
  expect(ended.source).toContain('width="360" height="166"')
  expect(ended.source).toContain('<text x="146" y="68"><tspan font-size="26" font-weight="700" class="f-label">2</tspan>')
  expect(ended.source).toContain('class="f-label">terminated</tspan>')
  // The rule and the key move down under it.
  expect(ended.source).toContain('y1="84.5" y2="84.5"')
  expect([...ended.source.matchAll(/<text x="[\d.]+" y="(\d+)" font-size="12.5" class="f-label"/g)].map(m => m[1])).toEqual(['108', '131', '154'])
  // With none, the card keeps its height and names no count terminated.
  expect(runSvg(steps([1]), { done: 0, inProgress: 1, notStarted: 0, terminated: 0 }, 360).source).not.toContain('terminated')

  // A run with no ticket yet: the empty ring alone, and no key.
  const empty = runSvg(steps([]), { done: 0, inProgress: 0, notStarted: 0, terminated: 0 }, WIDE)
  expect(empty.source).toContain('class="s-track" stroke-width="14"')
  expect(empty.source).not.toContain('stroke-dasharray')
  expect(empty.source).not.toContain('r="4.5"')
})

test('the burn-up draws the tickets done and started since the run began, each with its count at now, and nothing before a minute of run', () => {
  expect(burnSvg({ rows: [row(null, null)], started: null, readAt: T0 }, WIDE)).toBeNull()
  expect(burnSvg({ rows: [], started: T0 - 60 * MIN, readAt: T0 }, WIDE)).toBeNull()
  expect(burnSvg({ rows: [row(0.5, null)], started: T0 - 30_000, readAt: T0 }, WIDE)).toBeNull()

  const burn = burnSvg({ rows: [row(60, 30), row(50, null), row(null, null)], started: T0 - 60 * MIN, readAt: T0 }, WIDE)
  expect(burn?.alt).toBe(`1 of 3 tickets done since ${clockOf(T0 - 60 * MIN)}; 2 started.`)
  // A dot at each close.
  expect(burn?.source.match(/r="3.5" class="f-done"/g)).toHaveLength(1)
  expect(burn?.source).toContain('<tspan dx="5" class="f-label">done</tspan>')
  expect(burn?.source).toContain('<tspan dx="5" class="f-label">started</tspan>')
  expect(burn?.source).toContain(`>${clockOf(T0 - 60 * MIN)}</text>`)
  // The fill under the done line fades down, in the done ink.
  expect(burn?.source).toContain('fill="url(#fade)"')
  expect(burn?.source.match(/class="c-done"/g)).toHaveLength(2)
  // Each line ends in its count.
  expect(burn?.source).toContain('class="t-done">1</text>')
  expect(burn?.source).toContain('class="t-starting">2</text>')

  // Two lines that end together show one count.
  const even = burnSvg({ rows: [row(60, 30)], started: T0 - 60 * MIN, readAt: T0 }, WIDE)
  expect(even?.source).toContain('class="t-done">1</text>')
  expect(even?.source).not.toContain('class="t-starting"')

  // With no run start, the first worker's start is the run's.
  expect(burnSvg({ rows: [row(20, 10), row(40, null)], started: null, readAt: T0 }, WIDE)?.alt).toBe(`1 of 2 tickets done since ${clockOf(T0 - 40 * MIN)}; 2 started.`)
})

test("a ticket's metro line has a bead at each station passed, a halo at the one it is at, a cross at a block, a check when done, and its hour", () => {
  const review = rowSvg({ at: 2, state: 'review' }, null, 1, WIDE)
  expect(review.alt).toBe('Metro line: at review.')
  // Two beads passed; the station it is at with its halo; two rings to come, on two pieces of thin gray rail.
  expect(review.source.match(/r="5.5" class="f-review"/g)).toHaveLength(2)
  expect(review.source.match(/r="11.5" class="f-review" fill-opacity="0.18"/g)).toHaveLength(1)
  expect(review.source.match(/r="7" class="f-review"/g)).toHaveLength(1)
  expect(review.source.match(/r="4.5" fill="none" class="s-todo"/g)).toHaveLength(2)
  expect(review.source.match(/class="s-todo" stroke-width="2.5"/g)).toHaveLength(2)
  expect(review.source.match(/class="s-review" stroke-width="5"/g)).toHaveLength(1)
  // The name of the station it is at is bold, in the ink's word color.
  expect(review.source).toContain('class="t-review" font-weight="700">review</text>')

  const blocked = rowSvg({ at: 1, state: 'blocked' }, null, 1, WIDE)
  expect(blocked.source).toContain('r="8" class="f-blocked"')
  expect(blocked.source).toContain('l6.4,6.4')

  const todo = rowSvg({ at: -1, state: 'todo' }, null, 1, WIDE)
  expect(todo.alt).toBe('Metro line: not started.')
  expect(todo.source.match(/r="4.5" fill="none"/g)).toHaveLength(5)
  expect(todo.source).not.toContain('stroke-width="5"')

  // A shipped ticket: the line whole, four beads, and a check at the last station, whose name is bold.
  const done = rowSvg({ at: 5, state: 'shipped' }, null, 1, WIDE)
  expect(done.alt).toBe('Metro line: done.')
  expect(done.source.match(/r="5.5" class="f-done"/g)).toHaveLength(4)
  expect(done.source).toContain('r="8" class="f-done"')
  expect(done.source).toContain('class="t-done" font-weight="700">done</text>')
  expect(done.source).not.toContain('class="s-todo"')

  const busy = rowSvg({ at: 1, state: 'slow' }, hour([[0, 0], [4, 1], [2, 0]], [2], 1), 4, WIDE)
  expect(busy.alt).toBe('Metro line: at PR. 6 calls in the last hour, 1 failed, 1 milestone, one long call running.')
  expect(busy.source.match(/class="f-bar"/g)).toHaveLength(2)
  expect(busy.source.match(/class="f-blocked"/g)).toHaveLength(1)
  expect(busy.source).toContain('class="s-amber" stroke-width="2.5" stroke-dasharray="6 4"')
  // The hour stands on a soft plate that ends at the picture's right edge.
  expect(busy.source).toMatch(/<rect x="([\d.]+)" y="0" width="([\d.]+)" height="34" rx="7" class="f-track"/)
  // With no hour, the line takes more of the row.
  expect(rowSvg({ at: 1, state: 'slow' }, null, 4, WIDE).source).not.toContain('rx="7"')
})

test("an hour in words counts its calls, failures and milestones, and an opened row's chart names its axis", () => {
  expect(hourWords(hour([[3, 0], [2, 2]], [1], 1))).toBe('5 calls in the last hour, 2 failed, 1 milestone, one long call running.')
  expect(hourWords(hour([[1, 0]], [0, 1]))).toBe('1 calls in the last hour, 2 milestones.')
  expect(hourWords(hour([]))).toBe('0 calls in the last hour.')

  const chart = hourSvg(hour([[4, 1]], [0]), 12, WIDE)
  expect(chart.alt).toBe('Last hour, calls a minute: 4 calls in the last hour, 1 failed, 1 milestone.')
  for (const words of ['>12</text>', '>0</text>', '>60m ago</text>', '>30m ago</text>', '>now</text>']) expect(chart.source).toContain(words)
})

test("a state's pill is a soft tint of its line's ink with its word at 4.5:1 or more, in both themes", () => {
  const done = pillSvg('shipped', 'SHIPPED')
  expect(done.alt).toBe('SHIPPED')
  expect(done.source).toContain(`class="f-done" fill-opacity="${PILL_TINT}"`)
  expect(done.source).toContain('class="t-done">SHIPPED</text>')
  // Done waits on its repo's ship in the run's branch: the merged ink, not the shipped green.
  expect(pillSvg('done', 'DONE').source).toContain('class="t-merged">DONE</text>')
  // The word is set to the width the pill leaves it, so no face cuts or overflows it.
  expect(done.source).toMatch(/textLength="[\d.]+" lengthAdjust="spacing"/)
  const widthOf = (source: string) => Number(/^<svg [^>]*width="(\d+)"/.exec(source)?.[1])
  expect(widthOf(pillSvg('running', 'LONG RUNNING').source)).toBeGreaterThan(widthOf(pillSvg('done', 'DONE').source) + 40)
  expect(pillSvg('running', 'LONG RUNNING').source).toContain('class="t-amber"')
  // The light gray carries no word at 4.5:1, so a pill not started takes the label's gray.
  expect(pillSvg('todo', 'NOT STARTED').source).toContain('class="t-label"')

  // Each state's word on its own tint, on the light ground and on the dark one.
  for (const state of Object.keys(STATE_INK) as BoardState[]) {
    const ink: Ink = state === 'todo' ? 'label' : STATE_INK[state]
    for (const theme of [0, 1] as const) {
      const ground = blend(INKS[ink][theme], INKS.paper[theme], PILL_TINT)
      const word = (WORD_INKS[ink] ?? INKS[ink])[theme]
      expect(contrast(word, ground)).toBeGreaterThanOrEqual(4.5)
    }
  }
})

test('the words of each picture read at 4.5:1 or more on the ground, and each mark at 3:1, in both themes', () => {
  for (const theme of [0, 1] as const) {
    for (const ink of ['label', 'strong'] as const) expect(contrast(INKS[ink][theme], INKS.paper[theme])).toBeGreaterThanOrEqual(4.5)
    for (const ink of ['todo', 'starting', 'pr', 'review', 'merged', 'done', 'blocked', 'amber', 'bar'] as const)
      expect(contrast(INKS[ink][theme], INKS.paper[theme])).toBeGreaterThanOrEqual(3)
    // A station's name, and a line's count at now, write in the ink's word color.
    for (const ink of Object.keys(WORD_INKS) as Ink[]) expect(contrast((WORD_INKS[ink] ?? INKS[ink])[theme], INKS.paper[theme])).toBeGreaterThanOrEqual(4.5)
  }
})

test('a key row lays out its own spans after its words', () => {
  const key = keySvg(
    'Last hour:',
    [
      { ink: 'bar', words: 'calls a minute', mark: 'bar' },
      { ink: 'done', words: 'milestone' },
      { ink: 'amber', words: 'one long call', mark: 'dash' },
    ],
    WIDE,
  )
  expect(key.alt).toBe('Last hour: calls a minute, milestone, one long call.')
  expect(key.source).toContain('<tspan class="f-label">Last hour:</tspan><tspan dx="14" class="f-bar">▮</tspan>')
  expect(key.source).toContain('<tspan dx="14" class="f-done">●</tspan>')
  expect(key.source).toContain('<tspan dx="14" class="f-amber">┄</tspan>')
})

test('the two counts at the end of the burn-up never draw on each other', () => {
  // 20 tickets, 4 done and 5 started: the two lines end 6 pixels apart.
  const rows = [
    ...Array.from({ length: 4 }, (_, i) => row(60, 40 - i * 5)),
    row(30, null),
    ...Array.from({ length: 15 }, () => row(null, null)),
  ]
  const burn = burnSvg({ rows, started: T0 - 60 * MIN, readAt: T0 }, WIDE)
  const yOf = (ink: string) => Number(new RegExp(`y="([\\d.]+)" font-size="12" font-weight="700" class="t-${ink}"`).exec(burn?.source ?? '')?.[1])
  expect(burn?.source).toContain('class="t-done">4</text>')
  expect(burn?.source).toContain('class="t-starting">5</text>')
  expect(yOf('done') - yOf('starting')).toBeGreaterThanOrEqual(14)
})
