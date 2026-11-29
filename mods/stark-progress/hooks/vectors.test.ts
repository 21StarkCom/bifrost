import { expect, test } from 'claude-code/testing'

import type { BoardRow, RowHour } from '../types'
import type { StepCount } from './board'
import { clockOf } from './board'
import { burnSvg, hourSvg, hourWords, keySvg, pillSvg, rowSvg, runSvg } from './vectors'

const T0 = Date.parse('2026-10-29T12:00:00Z')
const MIN = 60_000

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

/** Each class a picture names, `f-done` or `s-track`. */
const classesOf = (source: string) => [...new Set([...source.matchAll(/class="([fs]-\w+)"/g)].map(m => m[1] ?? ''))]

test('each picture is one SVG document, under the engine cap, with a light and a dark ink for every class it names', () => {
  const pictures = [
    runSvg(steps([1, 0, 2, 1, 0, 1]), { done: 1, inProgress: 3, notStarted: 1 }),
    burnSvg({ rows: [row(60, 30), row(50, null)], started: T0 - 60 * MIN, readAt: T0 }),
    rowSvg({ at: 2, state: 'review' }, hour(Array.from({ length: 60 }, () => [9, 2] as [number, number]), [3], 40), 9),
    hourSvg(hour([[4, 1]], [0]), 4),
    pillSvg('held', 'HELD'),
    keySvg('Last hour:', [{ ink: 'bar', words: 'calls a minute', mark: 'bar' }]),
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
    for (const name of classesOf(source)) {
      const [kind, ink] = [name.slice(0, 1), name.slice(2)]
      const rule = `.${name}{${kind === 'f' ? 'fill' : 'stroke'}:`
      // Once for the light theme, once in the dark block.
      expect(source.split(rule).length - 1).toBe(2)
      expect(ink).not.toBe('')
    }
    expect(p?.alt).not.toBe('')
  }
})

test("the run's bar has a part for each step with a ticket, as wide as its share, and a key that names each part", () => {
  const { source, alt } = runSvg(steps([1, 0, 2, 1, 0, 1]), { done: 1, inProgress: 3, notStarted: 1 })
  expect(alt).toBe('1 done, 3 in progress, 1 not started. not started 1, ticket 0, PR 2, review 1, merge 0, done 1.')
  const parts = [...source.matchAll(/<rect x="[\d.]+" y="78" width="([\d.]+)" height="12" rx="3" class="f-(\w+)"\/>/g)].map(m => ({
    width: Number(m[1]),
    ink: m[2],
  }))
  expect(parts.map(p => p.ink)).toEqual(['todo', 'pr', 'review', 'done'])
  // PR holds two tickets, review one.
  expect(Math.abs((parts[1]?.width ?? 0) - 2 * (parts[2]?.width ?? 0))).toBeLessThan(0.2)
  // The key names only the parts the bar draws, each in its part's ink.
  const words = [...source.matchAll(/<tspan dx="5" class="f-label">([^<]+)<\/tspan>/g)].map(m => m[1])
  expect(words).toEqual(['not started 1', 'PR 2', 'review 1', 'done 1'])
  expect([...source.matchAll(/<tspan dx="\d+" class="f-(\w+)">●<\/tspan>/g)].map(m => m[1])).toEqual(['todo', 'pr', 'review', 'done'])

  // A run with no ticket yet: the empty track alone, and no key.
  const empty = runSvg(steps([]), { done: 0, inProgress: 0, notStarted: 0 })
  expect(empty.source).toContain('class="f-track"')
  expect(empty.source).not.toContain('<tspan')
  expect(empty.source).toContain('height="92"')
})

test('the burn-up draws the tickets done and started since the run began, with a key, and nothing before a minute of run', () => {
  expect(burnSvg({ rows: [row(null, null)], started: null, readAt: T0 })).toBeNull()
  expect(burnSvg({ rows: [], started: T0 - 60 * MIN, readAt: T0 })).toBeNull()
  expect(burnSvg({ rows: [row(0.5, null)], started: T0 - 30_000, readAt: T0 })).toBeNull()

  const burn = burnSvg({ rows: [row(60, 30), row(50, null), row(null, null)], started: T0 - 60 * MIN, readAt: T0 })
  expect(burn?.alt).toBe(`1 of 3 tickets done since ${clockOf(T0 - 60 * MIN)}; 2 started.`)
  // A dot at each close.
  expect(burn?.source.match(/r="3.5" class="f-done"/g)).toHaveLength(1)
  expect(burn?.source).toContain('<tspan dx="5" class="f-label">done</tspan>')
  expect(burn?.source).toContain('<tspan dx="5" class="f-label">started</tspan>')
  expect(burn?.source).toContain(`>${clockOf(T0 - 60 * MIN)}</text>`)

  // With no run start, the first worker's start is the run's.
  expect(burnSvg({ rows: [row(20, 10), row(40, null)], started: null, readAt: T0 })?.alt).toBe(`1 of 2 tickets done since ${clockOf(T0 - 40 * MIN)}; 2 started.`)
})

test("a ticket's metro line fills each station passed, rings the one it is at, crosses a block, and adds its hour", () => {
  const review = rowSvg({ at: 2, state: 'review' }, null, 1)
  expect(review.alt).toBe('Metro line: at review.')
  // Two stations passed and the one it is at, each a dot; the ring of the one it is at; two stations to come.
  expect(review.source.match(/r="5" class="f-review"/g)).toHaveLength(3)
  expect(review.source.match(/r="9" class="f-review" fill-opacity="0.2"/g)).toHaveLength(1)
  expect(review.source.match(/r="4" fill="none" class="s-track"/g)).toHaveLength(2)
  expect(review.source).toContain('font-weight="600">review</text>')

  const blocked = rowSvg({ at: 1, state: 'blocked' }, null, 1)
  expect(blocked.source).toContain('r="8" class="f-blocked"')
  expect(blocked.source).toContain('stroke="#fff"')

  expect(rowSvg({ at: -1, state: 'todo' }, null, 1).alt).toBe('Metro line: not started.')
  expect(rowSvg({ at: 5, state: 'done' }, null, 1).alt).toBe('Metro line: done.')
  expect(rowSvg({ at: -1, state: 'todo' }, null, 1).source.match(/r="4" fill="none"/g)).toHaveLength(5)

  const busy = rowSvg({ at: 1, state: 'slow' }, hour([[0, 0], [4, 1], [2, 0]], [2], 1), 4)
  expect(busy.alt).toBe('Metro line: at PR. 6 calls in the last hour, 1 failed, 1 milestone, one long call running.')
  expect(busy.source.match(/class="f-bar"/g)).toHaveLength(2)
  expect(busy.source.match(/class="f-blocked"/g)).toHaveLength(1)
  expect(busy.source).toContain('class="s-amber" stroke-width="2.5" stroke-dasharray="6 4"')
})

test("an hour in words counts its calls, failures and milestones, and an opened row's chart names its axis", () => {
  expect(hourWords(hour([[3, 0], [2, 2]], [1], 1))).toBe('5 calls in the last hour, 2 failed, 1 milestone, one long call running.')
  expect(hourWords(hour([[1, 0]], [0, 1]))).toBe('1 calls in the last hour, 2 milestones.')
  expect(hourWords(hour([]))).toBe('0 calls in the last hour.')

  const chart = hourSvg(hour([[4, 1]], [0]), 12)
  expect(chart.alt).toBe('Last hour, calls a minute: 4 calls in the last hour, 1 failed, 1 milestone.')
  for (const words of ['>12</text>', '>0</text>', '>60m ago</text>', '>30m ago</text>', '>now</text>']) expect(chart.source).toContain(words)
})

test("a state's pill fits its word in a face of one width, on its line's ink, and a key row lays out its own spans", () => {
  const done = pillSvg('done', 'DONE')
  expect(done.alt).toBe('DONE')
  expect(done.source).toContain('width="40" height="18"')
  expect(done.source).toContain('class="f-done"')
  expect(done.source).toContain('class="f-paper"')
  expect(pillSvg('running', 'LONG RUNNING').source).toContain('width="93" height="18"')
  expect(pillSvg('running', 'LONG RUNNING').source).toContain('class="f-amber"')
  // White words on the light gray read under 4.5:1, so a pill not started takes the label's darker gray.
  expect(pillSvg('todo', 'NOT STARTED').source).toContain('class="f-label"')

  const key = keySvg('Last hour:', [
    { ink: 'bar', words: 'calls a minute', mark: 'bar' },
    { ink: 'done', words: 'milestone' },
    { ink: 'amber', words: 'one long call', mark: 'dash' },
  ])
  expect(key.alt).toBe('Last hour: calls a minute, milestone, one long call.')
  expect(key.source).toContain('<tspan class="f-label">Last hour:</tspan><tspan dx="14" class="f-bar">▮</tspan>')
  expect(key.source).toContain('<tspan dx="14" class="f-done">●</tspan>')
  expect(key.source).toContain('<tspan dx="14" class="f-amber">┄</tspan>')
})
