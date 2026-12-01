import { expect, test } from 'claude-code/testing'

import type { SupervisorRow, SupervisorState, SupervisorStop } from '../types'
import { clockOf } from './board'
import { EPIC_INKS, epicsSvg, epicSvg, lanesSvg, RING_STATES, stopsKeySvg, SVG_MAX } from './supervisor-vectors'
import type { Lane } from './supervisor-vectors'
import { INKS, WORD_INKS } from './vectors'
import type { Ink } from './vectors'

const T0 = Date.parse('2026-10-29T12:00:00Z')
const MIN = 60_000
const WIDE = 640

/** A row with only what the ring reads: its state, and its tickets done of all (null with no ticket list). */
const row = (state: SupervisorState, done: number | null = null, total: number | null = null) => ({ state, done, total }) as Pick<SupervisorRow, 'state' | 'done' | 'total'>

/** An epic's stops: so many done, in work (one at each step in turn), blocked and with no file yet. */
const stops = (done: number, work: number, blocked: number, todo: number): SupervisorStop[] => [
  ...Array.from({ length: done }, () => 'done' as const),
  ...Array.from({ length: work }, (_, i) => (['merged', 'review', 'pr', 'starting'] as const)[i % 4] ?? 'pr'),
  ...Array.from({ length: blocked }, () => 'blocked' as const),
  ...Array.from({ length: todo }, () => 'todo' as const),
]

const line = (state: SupervisorState, list: SupervisorStop[], total: number | null = list.length) => epicSvg({ state, stops: list, total }, WIDE)

/** A lane: its Orchestrator's start, its end, its closes and its blocks, in minutes before T0. */
const lane = (epic: string, state: SupervisorState, started: number, ended: number | null, closes: number[], blocks: number[] = []): Lane => ({
  epic,
  state,
  started: T0 - started * MIN,
  ended: ended === null ? null : T0 - ended * MIN,
  closes: closes.map(m => T0 - m * MIN),
  blocks: blocks.map(m => T0 - m * MIN),
})

/** Each class a picture names, `f-done`, `s-track` or `t-pr`. */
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

const LANES = [
  lane('STARK-1', 'done', 100, 60, [80, 60]),
  lane('STARK-2', 'blocked', 50, null, [20], [5]),
]

const pictures = () => [
  epicsSvg([row('done', 2, 2), row('in work', 1, 3), row('blocked', 1, 2), row('waiting')], WIDE),
  epicsSvg([], WIDE),
  line('in work', stops(3, 2, 0, 1)),
  line('blocked', stops(1, 1, 1, 1)),
  line('in work', [], null),
  stopsKeySvg(WIDE),
  lanesSvg(LANES, T0 - 120 * MIN, T0, false, WIDE),
]

test('each Supervisor picture is one SVG document, under the engine cap, with a light and a dark rule for every class it names', () => {
  for (const p of pictures()) {
    expect(p).not.toBeNull()
    const source = p?.source ?? ''
    expect(source.startsWith('<svg xmlns="http://www.w3.org/2000/svg" ')).toBe(true)
    expect(source.endsWith('</svg>')).toBe(true)
    expect(source.length).toBeLessThanOrEqual(SVG_MAX)
    expect(source).toContain('@media (prefers-color-scheme: dark){')
    // An image runs no script: the picture holds none, and no handler.
    expect(source).not.toMatch(/<script|\son\w+=/)
    const named = classesOf(source)
    expect(named.length).toBeGreaterThan(0)
    for (const name of named) {
      // Once for the light theme, once in the dark block; never a rule with no color.
      expect(source.split(`.${name}{`).length - 1).toBe(2)
      expect(source).not.toContain('undefined')
    }
    expect(p?.alt).not.toBe('')
    // Each picture is drawn as wide as its slot.
    expect(source).toContain(`<svg xmlns="http://www.w3.org/2000/svg" width="${WIDE}" `)
  }
})

test('each ink the Supervisor pictures draw with reads on the ground in both themes: words at 4.5:1 or more, marks at 3:1', () => {
  const named = new Set(pictures().flatMap(p => classesOf(p?.source ?? '')))
  // `f-paper` and `s-paper` cut a mark out of an ink, and `s-track` is the dotted guide of a lane and the ring's rule: neither is a mark or a word.
  const inksOf = (kinds: string) => [...named].filter(name => kinds.includes(name.slice(0, 1))).map(name => name.slice(2) as Ink).filter(ink => ink !== 'paper' && ink !== 'track')
  for (const theme of [0, 1] as const) {
    // A state's line, its beads and its halos, the gray rail and its rings.
    for (const ink of Object.values(EPIC_INKS)) expect(contrast(INKS[ink][theme], INKS.paper[theme])).toBeGreaterThanOrEqual(3)
    for (const ink of inksOf('s')) expect(contrast(INKS[ink][theme], INKS.paper[theme])).toBeGreaterThanOrEqual(3)
    // Every `<text>` fills with `f-label` or `f-strong`; a mark fills with its state's ink.
    for (const ink of inksOf('f')) expect(contrast(INKS[ink][theme], INKS.paper[theme])).toBeGreaterThanOrEqual(ink === 'label' || ink === 'strong' ? 4.5 : 3)
    for (const ink of inksOf('t')) expect(contrast((WORD_INKS[ink] ?? INKS[ink])[theme], INKS.paper[theme])).toBeGreaterThanOrEqual(4.5)
  }
  // No word takes a state's ink, which is 3:1 only: each `<text>` and `<tspan>` is the label's gray or the strong ink. A line holds no word.
  for (const p of pictures()) {
    const words = [...(p?.source ?? '').matchAll(/<(?:text|tspan)[^>]* class="([fst]-\w+)"/g)].map(m => m[1])
    for (const name of words) expect(['f-label', 'f-strong']).toContain(name)
  }
})

test("the epics' ring has an arc for each state with an epic, as long as its share, the done ones first, the tickets done, and a key of each arc", () => {
  const { source, alt } = epicsSvg([row('done', 2, 2), row('in work', 1, 3), row('in work', 0, 4), row('blocked', 1, 2), row('waiting'), row('waiting')], WIDE)
  expect(alt).toBe('1 of 6 epics done, 2 in work, 1 blocked, 2 waiting. 4 of 11 tickets done.')
  const arcs = [...source.matchAll(/class="s-(\w+)" stroke-width="14" stroke-dasharray="([\d.]+) [\d.]+" stroke-dashoffset="(-?[\d.]+)"/g)].map(m => ({
    ink: m[1],
    length: Number(m[2]),
    from: -Number(m[3]),
  }))
  // From the top: done, in work, blocked, waiting, each in its line's ink.
  expect(arcs.map(a => a.ink)).toEqual(RING_STATES.map(state => EPIC_INKS[state]))
  // In work holds two epics, done one: its arc is as long as two of done's, and the gap between two arcs.
  expect(Math.abs((arcs[1]?.length ?? 0) - 2 * (arcs[0]?.length ?? 0) - 3)).toBeLessThan(0.3)
  // Each arc starts where the one before it ends.
  expect(arcs.map(a => a.from).every((from, i, all) => i === 0 || from > (all[i - 1] ?? 0))).toBe(true)
  // The done count stands in the ring, over the count of all.
  expect(source).toContain('class="f-strong">1</text>')
  expect(source).toContain('>of 6 epics</text>')
  expect(source).toContain('>done</text>')
  // Beside the ring, the tickets done of the tickets the epics list: a waiting epic lists none yet.
  expect(source).toContain('class="f-strong">4</tspan>')
  expect(source).toContain('>of 11 tickets done</tspan>')
  // The key names each arc, in the ring's order, with its count, its dot in the arc's ink.
  expect([...source.matchAll(/font-size="12.5" class="f-label">([^<]+)<\/text>/g)].map(m => m[1])).toEqual(['done', 'in work', 'blocked', 'waiting'])
  expect([...source.matchAll(/text-anchor="end" class="f-strong">(\d+)<\/text>/g)].map(m => m[1])).toEqual(['1', '2', '1', '2'])
  expect([...source.matchAll(/r="4.5" class="f-(\w+)"/g)].map(m => m[1])).toEqual(['done', 'starting', 'blocked', 'todo'])

  // One state alone is a whole ring, with no gap, and a key of one.
  const whole = epicsSvg([row('done', 1, 1), row('done', 3, 3)], WIDE)
  expect(whole.source).toContain(`stroke-dasharray="${(Math.round(2 * Math.PI * 50 * 10) / 10).toString()} 0"`)
  expect(whole.alt).toBe('2 of 2 epics done, 0 in work, 0 blocked, 0 waiting. 4 of 4 tickets done.')
  expect(whole.source.match(/r="4.5"/g)).toHaveLength(1)

  // Epics with no ticket list yet: no count of tickets, in the picture or in its words.
  const queued = epicsSvg([row('waiting')], WIDE)
  expect(queued.alt).toBe('0 of 1 epic done, 0 in work, 0 blocked, 1 waiting.')
  expect(queued.source).toContain('>No ticket list yet</text>')

  // A run with no epic yet: the empty ring alone, and no key.
  const empty = epicsSvg([], WIDE)
  expect(empty.source).toContain('class="s-track" stroke-width="14"')
  expect(empty.source).not.toContain('stroke-dasharray')
  expect(empty.source).not.toContain('r="4.5"')
})

test("an epic's metro line has a bead for each closed ticket, a halo for one in work, a cross for a blocked one and a ring for one with no file", () => {
  const work = line('in work', stops(3, 2, 0, 1))
  expect(work.alt).toBe('Metro line: 3 of 6 tickets done, 2 in work, 1 not started.')
  // Three beads on the thick line, which comes in from the left and ends at the last closed ticket.
  expect(work.source.match(/r="5.5" class="f-starting"/g)).toHaveLength(3)
  const thick = /<line x1="3" x2="([\d.]+)" y1="13" y2="13" class="s-starting" stroke-width="5"/.exec(work.source)
  expect(Number(thick?.[1])).toBe(28 + 2 * 34)
  // Two tickets in work, each with its halo; one ring to come; a thin gray rail past the last closed ticket.
  expect(work.source.match(/r="11.5" class="f-starting" fill-opacity="0.18"/g)).toHaveLength(2)
  expect(work.source.match(/r="7" class="f-starting"/g)).toHaveLength(2)
  expect(work.source.match(/r="4.5" fill="none" class="s-todo"/g)).toHaveLength(1)
  expect(work.source.match(/class="s-todo" stroke-width="2.5" stroke-linecap="round"/g)).toHaveLength(3)
  expect(work.source).not.toContain('f-blocked')

  // A blocked epic's line is red, and its blocked ticket is a cross cut out of a red disc: never the color alone.
  const blocked = line('blocked', stops(1, 1, 1, 1))
  expect(blocked.alt).toBe('Metro line: 1 of 4 tickets done, 1 in work, 1 blocked, 1 not started.')
  expect(blocked.source).toContain('class="s-blocked" stroke-width="5"')
  expect(blocked.source.match(/r="8" class="f-blocked"/g)).toHaveLength(1)
  expect(blocked.source.match(/<path [^>]*class="s-paper"/g)).toHaveLength(1)

  // With no ticket closed, the line stops short of the first stop: its ink still names the epic's state.
  const fresh = line('in work', stops(0, 1, 0, 2))
  expect(fresh.alt).toBe('Metro line: 0 of 3 tickets done, 1 in work, 2 not started.')
  expect(Number(/<line x1="3" x2="([\d.]+)" [^>]*class="s-starting"/.exec(fresh.source)?.[1])).toBeLessThan(28 - 7)

  // One ticket alone says `ticket`.
  expect(line('in work', stops(0, 1, 0, 0)).alt).toBe('Metro line: 0 of 1 ticket done, 1 in work.')

  // No ticket list yet: a short line in the epic's ink and a dotted rail, with no stop.
  const bare = line('in work', [], null)
  expect(bare.alt).toBe('Metro line: no ticket list yet.')
  expect(bare.source).toContain('stroke-dasharray="1 7"')
  expect(bare.source).not.toContain('<circle')
  expect(line('in work', [], 0).alt).toBe('Metro line: no ticket yet.')
})

test('an epic of many tickets keeps every stop inside its picture, closer and smaller', () => {
  const crowd = line('in work', stops(31, 4, 1, 24))
  expect(crowd.alt).toBe('Metro line: 31 of 60 tickets done, 4 in work, 1 blocked, 24 not started.')
  const centers = [...crowd.source.matchAll(/<circle cx="([\d.]+)" cy="13" r="([\d.]+)"/g)].map(m => ({ x: Number(m[1]), r: Number(m[2]) }))
  // 31 beads, 4 halos and 1 cross of three or two discs each, 24 rings.
  expect(new Set(centers.map(c => c.x)).size).toBe(60)
  for (const c of centers) {
    expect(c.x - c.r).toBeGreaterThanOrEqual(0)
    expect(c.x + c.r).toBeLessThanOrEqual(WIDE)
  }
  // A stop draws at 0.45 of its size at the least.
  expect(crowd.source).toContain(`r="${(Math.round(5.5 * 0.45 * 10) / 10).toString()}" class="f-starting"`)
  // A few stops stand 34 pixels apart at the most, so a short line does not spread over the card.
  const few = line('in work', stops(2, 0, 0, 0))
  expect([...few.source.matchAll(/r="5.5" class="f-starting"/g)]).toHaveLength(2)
  expect(few.source).toContain(`cx="${28 + 34}"`)
})

test("the key of the stops draws each mark as a line draws it, and wraps in a narrow pane", () => {
  const key = stopsKeySvg(WIDE)
  expect(key.alt).toBe('Each stop is a ticket: done, in work, blocked, not started.')
  expect(key.source).toContain('height="18"')
  expect([...key.source.matchAll(/class="f-label">([^<]+)<\/text>/g)].map(m => m[1])).toEqual(['Each stop is a ticket:', 'done', 'in work', 'blocked', 'not started'])
  // The blocked mark is the cross on red, and the ring is the rail's gray.
  expect(key.source).toMatch(/class="f-blocked"\/><path [^>]*class="s-paper"/)
  expect(key.source).toContain('fill="none" class="s-todo"')
  // At 360 pixels the last entries start a second row, and no word starts past the picture's edge.
  const narrow = stopsKeySvg(360)
  expect(narrow.source).toContain('height="36"')
  for (const m of narrow.source.matchAll(/<text x="([\d.]+)"/g)) expect(Number(m[1])).toBeLessThan(360)
})

test('the run so far has a lane for each started epic: a line from its start, a bead at each close, a cross at a block and a halo at now', () => {
  // Before the run has a minute of time, or with no lane, it draws nothing.
  expect(lanesSvg(LANES, T0 - 30_000, T0, false, WIDE)).toBeNull()
  expect(lanesSvg([], T0 - 120 * MIN, T0, false, WIDE)).toBeNull()

  const start = T0 - 120 * MIN
  const drawn = lanesSvg(LANES, start, T0, false, WIDE)
  expect(drawn?.alt).toBe(`The run so far, since ${clockOf(start)}: 2 epics started, 3 tickets closed, 1 blocked.`)
  const source = drawn?.source ?? ''
  // Each lane stands beside its epic's id, in the label's gray.
  expect([...source.matchAll(/font-size="11.5" class="f-label">(STARK-\d)<\/text>/g)].map(m => m[1])).toEqual(['STARK-1', 'STARK-2'])
  // The done epic's line runs from its Orchestrator's start to its last close; the blocked one's from its start to now.
  const lines = [...source.matchAll(/<line x1="([\d.]+)" x2="([\d.]+)" [^>]*class="s-(done|blocked)" stroke-width="5"/g)].map(m => ({ from: Number(m[1]), to: Number(m[2]), ink: m[3] }))
  expect(lines.map(l => l.ink)).toEqual(['done', 'blocked'])
  const [first, second] = lines
  const right = WIDE - 16
  expect(second?.to).toBe(right)
  expect(first?.to ?? 0).toBeLessThan(right)
  expect(first?.from ?? 0).toBeLessThan(second?.from ?? 0)
  // All lanes share one time: 60 of 120 minutes is the middle of the time's width.
  const left = right - ((right - (first?.from ?? 0)) * 120) / 100
  expect(Math.abs((first?.to ?? 0) - (left + (right - left) / 2))).toBeLessThan(0.2)
  // A bead at each close, a cross on red at the block, and a halo at now on the epic that is not done.
  expect(source.match(/class="f-done"\/><circle [^>]*class="f-paper"/g)).toHaveLength(2)
  expect(source.match(/<path [^>]*class="s-paper"/g)).toHaveLength(2)
  expect(source.match(/class="f-blocked" fill-opacity="0.18"\/><circle [^>]*r="6" class="f-blocked"\/><circle [^>]*class="f-paper"/g)).toHaveLength(1)
  // The key names each mark, and the axis the run's start and now.
  for (const words of ['>an epic, from its start</text>', '>a ticket closed</text>', '>a ticket blocked</text>', `>${clockOf(start)}</text>`, '>now</text>']) {
    expect(source).toContain(words)
  }

  // An ended run's axis ends at its end, never at `now`.
  const ended = lanesSvg(LANES, start, T0, true, WIDE)
  expect(ended?.source).toContain(`text-anchor="end" class="f-label">${clockOf(T0)}</text>`)
  expect(ended?.source).not.toContain('>now</text>')

  // An epic that started this minute keeps a lane of 8 pixels, inside the picture; an id from a file is safe in the picture's words.
  const late = lanesSvg([lane('A<&>B', 'in work', 0, null, [])], start, T0, false, WIDE)
  expect(late?.source).toContain('>A&lt;&amp;&gt;B</text>')
  expect(late?.source).toContain(`<line x1="${right - 8}" x2="${right}" y1="37" y2="37" class="s-starting" stroke-width="5"`)
})

test('no picture passes the cap of an Svg source: a run of very many tickets draws no bead, and an epic of very many draws its line alone', () => {
  const start = T0 - 120 * MIN
  // 40 lanes of 60 closes: 2,400 beads are more than a source holds.
  const many = Array.from({ length: 40 }, (_, i) => lane(`STARK-${i}`, 'in work', 100, null, Array.from({ length: 60 }, (_, k) => 99 - k)))
  const drawn = lanesSvg(many, start, T0, false, WIDE)
  expect(drawn?.source.length).toBeLessThanOrEqual(SVG_MAX)
  // Its words still count each close; each lane keeps its line and its halo at now. Paper cuts only each halo's middle and the key's one bead.
  expect(drawn?.alt).toBe(`The run so far, since ${clockOf(start)}: 40 epics started, 2,400 tickets closed.`)
  expect(drawn?.source.match(/class="s-starting" stroke-width="5"/g)).toHaveLength(40)
  expect(drawn?.source.match(/class="f-paper"/g)).toHaveLength(40 + 1)
  // A run of 10 such lanes is under the cap, and draws each of its 600 beads.
  expect(lanesSvg(many.slice(0, 10), start, T0, false, WIDE)?.source.match(/class="f-paper"/g)).toHaveLength(10 * 61 + 1)
  // So many lanes that the lines alone pass the cap: no picture, and the pane draws none.
  expect(lanesSvg(Array.from({ length: 400 }, (_, i) => lane(`STARK-${i}`, 'in work', 100, null, [])), start, T0, false, WIDE)).toBeNull()

  // An epic of 1,500 tickets: the thick line as far as the last closed one and one rail to the last stop, with no mark.
  const huge = line('in work', stops(700, 800, 0, 0))
  expect(huge.source.length).toBeLessThanOrEqual(SVG_MAX)
  expect(huge.alt).toBe('Metro line: 700 of 1,500 tickets done, 800 in work.')
  expect(huge.source).not.toContain('<circle')
  expect(huge.source.match(/class="s-starting"/g)).toHaveLength(1)
  expect(huge.source.match(/class="s-todo"/g)).toHaveLength(1)
})

test('a count of a thousand or more reads with its comma on both sides of `of`, and a long epic id is cut to its column', () => {
  const big = epicsSvg([row('in work', 1234, 5678)], WIDE)
  expect(big.alt).toBe('0 of 1 epic done, 1 in work, 0 blocked, 0 waiting. 1,234 of 5,678 tickets done.')
  expect(big.source).toContain('class="f-strong">1,234</tspan>')
  expect(big.source).toContain('>of 5,678 tickets done</tspan>')

  // At 360 pixels the id's column holds 19 letters: a longer id ends in an ellipsis, and its lane starts after the column.
  const long = lanesSvg([lane('X'.repeat(30), 'in work', 50, null, [])], T0 - 120 * MIN, T0, false, 360)
  expect(long?.source).toContain(`class="f-label">${'X'.repeat(18)}…</text>`)
  const from = Number(/<line x1="([\d.]+)" x2="[\d.]+" [^>]*class="s-starting" stroke-width="5"/.exec(long?.source ?? '')?.[1])
  expect(from).toBeGreaterThan(19 * 7.4 + 16)
  // A short id is whole.
  expect(lanesSvg(LANES, T0 - 120 * MIN, T0, false, 360)?.source).toContain('class="f-label">STARK-1</text>')
})
