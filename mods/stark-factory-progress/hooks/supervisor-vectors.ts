import type { SupervisorRow, SupervisorState } from '../types'
import { clockOf } from './board'
import { counted, grouped } from './stats'
import { clamp, n, svg } from './vectors'
import type { Ink } from './vectors'

// The Supervisor pane's Overview as SVG, for the surfaces with an `Svg` element
// (the desktop app, VS Code, mobile): the epics by state as a ring, an epic's
// metro line with a stop for each of its tickets, and the run so far with a
// lane for each started epic. Pure: each function returns an SVG document as
// a string, in the inks and the class scheme of vectors.ts, so a pill, a key
// and a line always match. Every total a picture holds is also in its `alt`.
// Counts and time so far only, never a forecast.

type Drawn = { source: string; alt: string }

const MIN = 60_000

/** The most characters an `Svg` source holds: the engine refuses a tree with a longer one. */
export const SVG_MAX = 131_072

/** The ink of an epic's line, by its state. */
export const EPIC_INKS: Record<SupervisorState, Ink> = { done: 'done', 'in work': 'starting', blocked: 'blocked', waiting: 'todo' }

/** The states in the order the ring draws them, from its top. */
export const RING_STATES: readonly SupervisorState[] = ['done', 'in work', 'blocked', 'waiting']

/** An id from a run file, safe inside a picture's words. */
const esc = (words: string) => words.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')

// The marks of a metro line, as vectors.ts's `rowSvg` draws them; `s` scales one for a crowded line or a key.

/** A stop passed: a bead in the line's ink. */
const bead = (x: number, cy: number, ink: Ink, s = 1) =>
  `<circle cx="${n(x)}" cy="${n(cy)}" r="${n(5.5 * s)}" class="f-${ink}"/><circle cx="${n(x)}" cy="${n(cy)}" r="${n(2 * s)}" class="f-paper"/>`

/** A stop in work: a larger bead with a halo. */
const halo = (x: number, cy: number, ink: Ink, s = 1) =>
  `<circle cx="${n(x)}" cy="${n(cy)}" r="${n(11.5 * s)}" class="f-${ink}" fill-opacity="0.18"/>` +
  `<circle cx="${n(x)}" cy="${n(cy)}" r="${n(7 * s)}" class="f-${ink}"/><circle cx="${n(x)}" cy="${n(cy)}" r="${n(2.8 * s)}" class="f-paper"/>`

/** A blocked stop: a cross on red, never the color alone. */
const cross = (x: number, cy: number, s = 1) => {
  const a = 3.2 * s

  return (
    `<circle cx="${n(x)}" cy="${n(cy)}" r="${n(11.5 * s)}" class="f-blocked" fill-opacity="0.18"/><circle cx="${n(x)}" cy="${n(cy)}" r="${n(8 * s)}" class="f-blocked"/>` +
    `<path d="M${n(x - a)},${n(cy - a)} l${n(2 * a)},${n(2 * a)} M${n(x + a)},${n(cy - a)} l${n(-2 * a)},${n(2 * a)}" class="s-paper" stroke-width="${n(Math.max(2 * s, 1.2))}" stroke-linecap="round"/>`
  )
}

/** A stop to come: a ring. */
const ring = (x: number, cy: number, s = 1) =>
  `<circle cx="${n(x)}" cy="${n(cy)}" r="${n(4.5 * s)}" fill="none" class="s-todo" stroke-width="${n(Math.max(2 * s, 1.4))}"/>`

/** One entry of a key: a mark as its picture draws it, then its words. */
type KeyMark = { mark: 'bead' | 'halo' | 'cross' | 'ring' | 'line'; ink: Ink; words: string }

const KEY_ROW = 18
/** The width of a letter of a key's words, a little wide, so no two entries touch in any face. */
const KEY_LETTER = 5.8

/**
 * A key from `x0`, `y0`: its words, then each mark and its words. An entry
 * that does not fit `wide` starts a new row, so a narrow pane cuts none.
 */
function keyBody(x0: number, y0: number, lead: string, keys: readonly KeyMark[], wide: number): { body: string; height: number } {
  const out: string[] = []
  let x = x0
  let row = 0
  const words = (at: number, text: string) => `<text x="${n(at)}" y="${y0 + row * KEY_ROW + 13}" font-size="11.5" class="f-label">${text}</text>`
  if (lead !== '') {
    out.push(words(x, lead))
    x += lead.length * KEY_LETTER + 10
  }
  for (const k of keys) {
    const w = 20 + k.words.length * KEY_LETTER
    if (x > x0 && x + w > wide) {
      row += 1
      x = x0
    }
    const cy = y0 + row * KEY_ROW + 9
    out.push(
      k.mark === 'line'
        ? `<line x1="${n(x + 2)}" x2="${n(x + 14)}" y1="${cy}" y2="${cy}" class="s-${k.ink}" stroke-width="4" stroke-linecap="round"/>`
        : k.mark === 'bead'
          ? bead(x + 8, cy, k.ink, 0.8)
          : k.mark === 'halo'
            ? halo(x + 8, cy, k.ink, 0.7)
            : k.mark === 'cross'
              ? cross(x + 8, cy, 0.7)
              : ring(x + 8, cy, 0.9),
    )
    out.push(words(x + 20, k.words))
    x += w + 12
  }

  return { body: out.join(''), height: (row + 1) * KEY_ROW }
}

/**
 * The run's epics at a glance. On the left a ring: an arc for each state with
 * an epic, as long as its share, the done ones first from the top, and the
 * done count of all in its middle. Beside it the tickets done of the tickets
 * the epics list, then a key of each arc with its count.
 */
export function epicsSvg(rows: readonly Pick<SupervisorRow, 'state' | 'done' | 'total'>[], wide: number): Drawn {
  const total = rows.length
  const count = (state: SupervisorState) => rows.filter(r => r.state === state).length
  const listed = rows.filter(r => r.total !== null)
  const tickets = { done: listed.reduce((a, r) => a + (r.done ?? 0), 0), total: listed.reduce((a, r) => a + (r.total ?? 0), 0) }
  const H = 136
  const R = 50
  const SW = 14
  const cx = 62
  const cy = H / 2
  const C = 2 * Math.PI * R
  const parts = RING_STATES.flatMap(state => (count(state) === 0 ? [] : [{ count: count(state), label: state, ink: EPIC_INKS[state] }]))
  const gap = parts.length > 1 ? 3 : 0
  let at = 0
  const arcs =
    total === 0
      ? `<circle cx="${cx}" cy="${cy}" r="${R}" fill="none" class="s-track" stroke-width="${SW}"/>`
      : parts
          .map(p => {
            const len = (p.count / total) * C
            const draw = Math.max(len - gap, 1.5)
            const arc =
              `<circle cx="${cx}" cy="${cy}" r="${R}" fill="none" class="s-${p.ink}" stroke-width="${SW}" ` +
              `stroke-dasharray="${n(draw)} ${n(C - draw)}" stroke-dashoffset="${n(-(at + gap / 2))}" transform="rotate(-90 ${cx} ${cy})"/>`
            at += len

            return arc
          })
          .join('')
  const middle =
    `<text x="${cx}" y="${cy + 3}" font-size="30" font-weight="700" text-anchor="middle" class="f-strong">${grouped(count('done'))}</text>` +
    `<text x="${cx}" y="${cy + 19}" font-size="11" text-anchor="middle" class="f-label">of ${counted(total, 'epic')}</text>` +
    `<text x="${cx}" y="${cy + 32}" font-size="11" text-anchor="middle" class="f-label">done</text>`
  const x0 = 146
  const stats =
    tickets.total === 0
      ? `<text x="${x0}" y="38" font-size="13" class="f-label">No ticket list yet</text>`
      : `<text x="${x0}" y="38"><tspan font-size="26" font-weight="700" class="f-strong">${grouped(tickets.done)}</tspan>` +
        `<tspan dx="6" font-size="13" class="f-label">of ${counted(tickets.total, 'ticket')} done</tspan></text>`
  const rule = `<line x1="${x0}" x2="${wide}" y1="54.5" y2="54.5" class="s-track" stroke-width="1"/>`
  // The key, in the ring's order, down two columns of two.
  const column = (wide - x0 - 20) / 2
  const key = parts
    .map((p, i) => {
      const x = x0 + Math.floor(i / 2) * (column + 20)
      const y = 82 + (i % 2) * 26

      return (
        `<circle cx="${n(x + 5)}" cy="${y - 4}" r="4.5" class="f-${p.ink}"/>` +
        `<text x="${n(x + 17)}" y="${y}" font-size="12.5" class="f-label">${p.label}</text>` +
        `<text x="${n(x + column)}" y="${y}" font-size="12.5" font-weight="650" text-anchor="end" class="f-strong">${p.count}</text>`
      )
    })
    .join('')

  return {
    source: svg(wide, H, `${arcs}${middle}${stats}${rule}${key}`),
    alt:
      `${grouped(count('done'))} of ${counted(total, 'epic')} done, ${count('in work')} in work, ${count('blocked')} blocked, ${count('waiting')} waiting.` +
      (tickets.total === 0 ? '' : ` ${grouped(tickets.done)} of ${counted(tickets.total, 'ticket')} done.`),
  }
}

/**
 * An epic's metro line, a stop for each of its tickets, drawn as a transit
 * map draws one. The line comes in from the left, thick and in the epic's
 * ink, as far as its last closed ticket; past it a thin gray rail. A bead is
 * a closed ticket, a larger one with a halo a ticket in work, a cross on red
 * a blocked one, and a ring one with no file yet. Many stops stand closer and
 * draw smaller. An epic with no ticket yet is a short line and a dotted rail.
 * An epic of so many tickets that its marks pass SVG_MAX draws its line and
 * its rail alone: its words still count each ticket.
 */
export function epicSvg(r: Pick<SupervisorRow, 'state' | 'stops' | 'total'>, wide: number): Drawn {
  const ink = EPIC_INKS[r.state]
  const H = 26
  const cy = H / 2
  const lead = 3
  const first = 28
  const stops = r.stops
  const count = stops.length
  if (count === 0) {
    return {
      source: svg(
        wide,
        H,
        `<line x1="${lead}" x2="${first - 8}" y1="${cy}" y2="${cy}" class="s-${ink}" stroke-width="5" stroke-linecap="round"/>` +
          `<line x1="${first + 2}" x2="${wide - 6}" y1="${cy}" y2="${cy}" class="s-todo" stroke-width="2.5" stroke-dasharray="1 7" stroke-linecap="round"/>`,
      ),
      alt: r.total === null ? 'Metro line: no ticket list yet.' : 'Metro line: no ticket yet.',
    }
  }
  const pitch = count > 1 ? Math.min(34, (wide - first - 14) / (count - 1)) : 0
  const s = count > 1 ? clamp(pitch / 24, 0.45, 1) : 1
  const x = (i: number) => first + i * pitch
  const done = stops.filter(stop => stop === 'done').length
  /** How far a stop's mark reaches from its center: the rail ends there, so none shows inside a ring. */
  const reach = (i: number) => {
    const stop = stops[i]

    return stop === 'done' ? 0 : stop === 'todo' ? 4.5 * s + 3 : stop === 'blocked' ? 8 * s + 3 : 7 * s + 3
  }
  const rail = (from: number, to: number) => `<line x1="${n(from)}" x2="${n(to)}" y1="${cy}" y2="${cy}" class="s-todo" stroke-width="2.5" stroke-linecap="round"/>`
  const parts: string[] = []
  // The rail to come: thin and gray, 3:1 on the ground as each mark is.
  for (let i = Math.max(done - 1, 0); i < count - 1; i++) {
    const from = x(i) + (i < done ? 5.5 * s + 3 : reach(i))
    const to = x(i + 1) - reach(i + 1)
    if (to - from >= 2) parts.push(rail(from, to))
  }
  // The line so far, in one piece under its beads; with no ticket closed, it stops short of the first stop.
  const end = done > 0 ? x(done - 1) : Math.max(x(0) - reach(0), lead + 6)
  const line = `<line x1="${lead}" x2="${n(end)}" y1="${cy}" y2="${cy}" class="s-${ink}" stroke-width="${n(Math.max(5 * s, 3))}" stroke-linecap="round"/>`
  parts.push(line)
  for (const [i, stop] of stops.entries()) {
    parts.push(stop === 'done' ? bead(x(i), cy, ink, s) : stop === 'todo' ? ring(x(i), cy, s) : stop === 'blocked' ? cross(x(i), cy, s) : halo(x(i), cy, ink, s))
  }
  const blocked = stops.filter(stop => stop === 'blocked').length
  const todo = stops.filter(stop => stop === 'todo').length
  const inWork = count - done - blocked - todo
  const bits = [`${grouped(done)} of ${counted(count, 'ticket')} done`]
  if (inWork > 0) bits.push(`${grouped(inWork)} in work`)
  if (blocked > 0) bits.push(`${grouped(blocked)} blocked`)
  if (todo > 0) bits.push(`${grouped(todo)} not started`)

  const full = svg(wide, H, parts.join(''))
  // Past the cap, the line so far and one rail to the last stop: the share done still shows.
  const source = full.length <= SVG_MAX ? full : svg(wide, H, `${end + 4 < x(count - 1) ? rail(end + 4, x(count - 1)) : ''}${line}`)

  return { source, alt: `Metro line: ${bits.join(', ')}.` }
}

const STOP_KEYS: readonly KeyMark[] = [
  { mark: 'bead', ink: 'label', words: 'done' },
  { mark: 'halo', ink: 'label', words: 'in work' },
  { mark: 'cross', ink: 'blocked', words: 'blocked' },
  { mark: 'ring', ink: 'todo', words: 'not started' },
]

/** The key of the epics' lines: what each stop's mark says, drawn as the lines draw it. */
export function stopsKeySvg(wide: number): Drawn {
  const lead = 'Each stop is a ticket:'
  const key = keyBody(0, 0, lead, STOP_KEYS, wide)

  return { source: svg(wide, key.height, key.body), alt: `${lead} ${STOP_KEYS.map(k => k.words).join(', ')}.` }
}

/** One epic of the run so far: when its Orchestrator started, when its last ticket closed (null while it is not done), and when each ticket closed or was blocked. */
export type Lane = Pick<SupervisorRow, 'epic' | 'state' | 'ended' | 'closes' | 'blocks'> & { started: number }

const LANE_KEYS: readonly KeyMark[] = [
  { mark: 'line', ink: 'label', words: 'an epic, from its start' },
  { mark: 'bead', ink: 'label', words: 'a ticket closed' },
  { mark: 'cross', ink: 'blocked', words: 'a ticket blocked' },
]

/**
 * The run so far: a lane for each started epic, beside its id, all on one
 * time from `start` to `now`. A line in the epic's ink runs from when its Orchestrator
 * started to when its last ticket closed, or to now; on it a bead at each
 * ticket's close, a cross on red where a ticket was blocked, and a halo at
 * now while the epic is not done. With its key and the axis's words: the
 * start, and `now`, or the run's end once it ended. Null with no lane, or
 * before the run has a minute of time. A run of so many tickets that the
 * picture passes SVG_MAX draws no bead; null when it is still too long.
 */
export function lanesSvg(lanes: readonly Lane[], start: number, now: number, isEnded: boolean, wide: number): Drawn | null {
  // The picture changes once a minute, as the terminal's does.
  const end = Math.floor(now / MIN) * MIN
  if (lanes.length === 0 || end - start < MIN) return null
  const key = keyBody(0, 0, '', LANE_KEYS, wide)
  const LANE = 26
  const top = key.height + 6
  // An id takes 7.4 pixels a letter, up to 40% of the picture; a longer one is cut, so it never draws over its lane.
  const letters = Math.max(Math.min(Math.max(...lanes.map(l => l.epic.length)), Math.floor((wide * 0.4) / 7.4)), 5)
  const idOf = (id: string) => (id.length > letters ? `${id.slice(0, letters - 1)}…` : id)
  const left = Math.max(letters * 7.4, 40) + 16
  const right = wide - 16
  const x = (t: number) => left + ((clamp(t, start, end) - start) / (end - start)) * (right - left)
  const lane = (l: Lane, i: number, hasBeads: boolean) => {
    const cy = top + i * LANE + LANE / 2
    const ink = EPIC_INKS[l.state]
    // A lane keeps 8 pixels at the least, so an epic that started this minute still shows.
    const from = Math.min(x(l.started), right - 8)
    const to = Math.max(x(l.ended ?? end), from + 8)
    const on = (t: number) => clamp(x(t), from, to)

    return (
      `<line x1="${n(left)}" x2="${n(right)}" y1="${cy}" y2="${cy}" class="s-track" stroke-width="1" stroke-dasharray="1 5" stroke-linecap="round"/>` +
      `<text x="0" y="${cy + 4}" font-size="11.5" class="f-label">${esc(idOf(l.epic))}</text>` +
      `<line x1="${n(from)}" x2="${n(to)}" y1="${cy}" y2="${cy}" class="s-${ink}" stroke-width="5" stroke-linecap="round"/>` +
      (hasBeads ? l.closes.map(t => bead(on(t), cy, ink, 0.82)).join('') : '') +
      l.blocks.map(t => cross(on(t), cy, 0.78)).join('') +
      (l.ended === null && l.state !== 'done' ? halo(to, cy, ink, 0.85) : '')
    )
  }
  const bottom = top + lanes.length * LANE
  const axis =
    `<text x="${n(left)}" y="${bottom + 14}" font-size="11" class="f-label">${clockOf(start)}</text>` +
    `<text x="${n(right)}" y="${bottom + 14}" font-size="11" text-anchor="end" class="f-label">${isEnded ? clockOf(now) : 'now'}</text>`
  const closes = lanes.reduce((a, l) => a + l.closes.length, 0)
  const blocks = lanes.reduce((a, l) => a + l.blocks.length, 0)

  const draw = (hasBeads: boolean) => svg(wide, bottom + 20, `${key.body}${lanes.map((l, i) => lane(l, i, hasBeads)).join('')}${axis}`)
  const full = draw(true)
  const source = full.length <= SVG_MAX ? full : draw(false)
  if (source.length > SVG_MAX) return null

  return {
    source,
    alt: `The run so far, since ${clockOf(start)}: ${counted(lanes.length, 'epic')} started, ${counted(closes, 'ticket')} closed${blocks === 0 ? '' : `, ${blocks} blocked`}.`,
  }
}
