import type { BoardRow, BoardState, RowHour } from '../types'
import type { StepCount } from './board'
import { clockOf } from './board'
import { STATION_LABELS, STAGES } from './view'

// The Gru pane's graphs as SVG, for the surfaces with an `Svg` element (the
// desktop app, VS Code, mobile). Pure: each function returns an SVG document
// as a string. Those surfaces draw an SVG as an image, so it cannot read the
// app's theme keys: each ink is a class with a light color and a dark one, by
// `prefers-color-scheme`. Every count a picture holds is also in its `alt`.
// Counts and elapsed times only, never a forecast.

/** The inks a picture draws with: a state's own color, and the grays of the frame. */
export type Ink = 'todo' | 'starting' | 'pr' | 'review' | 'merged' | 'done' | 'blocked' | 'amber' | 'track' | 'label' | 'bar' | 'strong'

// Light on white, dark on the app's dark gray. A line or a mark is at least 3:1
// on its ground; `label` and `strong` carry words, at least 4.5:1.
const INKS: Record<Ink, readonly [light: string, dark: string]> = {
  todo: ['#8c959f', '#6e7681'],
  starting: ['#0969da', '#58a6ff'],
  pr: ['#8250df', '#a371f7'],
  review: ['#bf3989', '#f778ba'],
  merged: ['#4d7c0f', '#a3e635'],
  done: ['#1a7f37', '#3fb950'],
  blocked: ['#cf222e', '#f85149'],
  amber: ['#9a6700', '#d29922'],
  track: ['#d0d7de', '#3d444d'],
  label: ['#59636e', '#9198a1'],
  bar: ['#6e7d8f', '#7d8fa3'],
  strong: ['#1f2328', '#e6edf3'],
}

const FONT = "font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',system-ui,sans-serif"

/** The style block every picture opens with: a fill class `f-<ink>` and a stroke class `s-<ink>` for each ink. */
function style(): string {
  const rules = (i: 0 | 1) =>
    (Object.keys(INKS) as Ink[]).map(k => `.f-${k}{fill:${INKS[k][i]}}.s-${k}{stroke:${INKS[k][i]}}`).join('')

  return `<style>text{${FONT}}${rules(0)}@media (prefers-color-scheme: dark){${rules(1)}}</style>`
}

const svg = (w: number, h: number, body: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${style()}${body}</svg>`

const n = (v: number) => (Math.round(v * 10) / 10).toString()

/** The width every picture of the pane is drawn at: the surface scales it down to a narrower pane. */
export const WIDE = 560

/** The ink of a state: its word's color on the pane. */
export const STATE_INK: Record<BoardState, Ink> = {
  todo: 'todo',
  starting: 'starting',
  pr: 'pr',
  review: 'review',
  merged: 'merged',
  done: 'done',
  blocked: 'blocked',
  held: 'amber',
  running: 'amber',
  quiet: 'amber',
  slow: 'amber',
}

/** The ink of each step of the run's bar, in the spine's order. */
export const STEP_INKS: readonly Ink[] = ['todo', 'starting', 'pr', 'review', 'merged', 'done']

/**
 * The run at a glance: three big counts (done, in progress, not started), then
 * one bar with a part for each step that has a ticket, as wide as its share.
 */
export function runSvg(steps: readonly StepCount[], counts: { done: number; inProgress: number; notStarted: number }): { source: string; alt: string } {
  const total = steps.reduce((a, s) => a + s.count, 0)
  const tiles: [number, string, Ink][] = [
    [counts.done, 'done', 'done'],
    [counts.inProgress, 'in progress', 'starting'],
    [counts.notStarted, 'not started', 'label'],
  ]
  const tileW = WIDE / 3
  const head = tiles
    .map(
      ([v, words, ink], i) =>
        `<text x="${n(i * tileW)}" y="38" font-size="34" font-weight="650" class="f-${ink}">${v}</text>` +
        `<text x="${n(i * tileW)}" y="60" font-size="13" class="f-label">${words}</text>`,
    )
    .join('')
  const y = 78
  const h = 12
  const gap = 3
  const parts = steps.flatMap((s, i) => (s.count === 0 ? [] : [{ count: s.count, ink: STEP_INKS[i] ?? 'todo' }]))
  const room = WIDE - gap * Math.max(parts.length - 1, 0)
  let x = 0
  const bars =
    total === 0
      ? `<rect x="0" y="${y}" width="${WIDE}" height="${h}" rx="${h / 2}" class="f-track"/>`
      : parts
          .map(p => {
            const w = (p.count / total) * room
            const r = `<rect x="${n(x)}" y="${y}" width="${n(Math.max(w, 2))}" height="${h}" rx="3" class="f-${p.ink}"/>`
            x += w + gap

            return r
          })
          .join('')
  // The bar's ends are round, its inner joins square: a clip of one pill over the parts.
  const clip = `<clipPath id="pill"><rect x="0" y="${y}" width="${WIDE}" height="${h}" rx="${h / 2}"/></clipPath>`

  return {
    source: svg(WIDE, y + h + 2, `${head}<defs>${clip}</defs><g clip-path="url(#pill)">${bars}</g>`),
    alt: `${counts.done} done, ${counts.inProgress} in progress, ${counts.notStarted} not started. ${steps.map(s => `${s.label} ${s.count}`).join(', ')}.`,
  }
}

const MIN = 60_000

/**
 * The run so far: the tickets done over time as a stepped line with a soft
 * fill, the tickets started as a thin line above it, and all the run's tickets
 * as a dashed line, with the axis's words. Null before the run has a start, or
 * a minute of time.
 */
export function burnSvg(board: Pick<{ rows: BoardRow[]; started: number | null; readAt: number }, 'rows' | 'started' | 'readAt'>): { source: string; alt: string } | null {
  const total = board.rows.length
  const begins = board.rows.flatMap(r => {
    const at = r.started !== null && r.closed !== null ? Math.min(r.started, r.closed) : (r.started ?? r.closed)

    return at === null ? [] : [at]
  })
  const start = board.started ?? (begins.length > 0 ? Math.min(...begins) : null)
  const end = Math.floor(board.readAt / MIN) * MIN
  if (start === null || total === 0 || end - start < MIN) return null
  const inRun = (t: number) => Math.max(start, Math.min(t, end))
  const closes = board.rows.flatMap(r => (r.closed === null ? [] : [inRun(r.closed)])).sort((a, b) => a - b)
  const begun = begins.map(inRun).sort((a, b) => a - b)
  const H = 150
  const left = 26
  const top = 10
  const bottom = H - 24
  const x = (t: number) => left + ((t - start) / (end - start)) * (WIDE - left - 6)
  const y = (v: number) => top + (1 - v / total) * (bottom - top)
  const stepped = (times: readonly number[]) =>
    [`M${n(x(start))},${n(y(0))}`, ...times.flatMap((t, i) => [`L${n(x(t))},${n(y(i))}`, `L${n(x(t))},${n(y(i + 1))}`]), `L${n(x(end))},${n(y(times.length))}`].join(' ')
  const done = stepped(closes)
  const area = `${done} L${n(x(end))},${n(y(0))} Z`
  const grid = [total, total / 2]
    .map(v => `<line x1="${left}" x2="${WIDE}" y1="${n(y(v))}" y2="${n(y(v))}" class="s-track" stroke-width="1" ${v === total ? 'stroke-dasharray="4 4"' : ''}/>`)
    .join('')
  const axis =
    `<text x="${left - 8}" y="${n(y(total) + 4)}" font-size="11" text-anchor="end" class="f-label">${total}</text>` +
    `<text x="${left - 8}" y="${n(y(0) + 4)}" font-size="11" text-anchor="end" class="f-label">0</text>` +
    `<text x="${left}" y="${H - 6}" font-size="11" class="f-label">${clockOf(start)}</text>` +
    `<text x="${WIDE}" y="${H - 6}" font-size="11" text-anchor="end" class="f-label">now</text>`
  const dots = closes.map((t, i) => `<circle cx="${n(x(t))}" cy="${n(y(i + 1))}" r="3.5" class="f-done"/>`).join('')

  return {
    source: svg(
      WIDE,
      H,
      `${grid}<line x1="${left}" x2="${WIDE}" y1="${n(y(0))}" y2="${n(y(0))}" class="s-track" stroke-width="1.5"/>` +
        `<path d="${area}" class="f-done" fill-opacity="0.14"/>` +
        `<path d="${stepped(begun)}" fill="none" class="s-starting" stroke-width="1.75" stroke-linejoin="round"/>` +
        `<path d="${done}" fill="none" class="s-done" stroke-width="2.75" stroke-linejoin="round"/>${dots}${axis}`,
    ),
    alt: `${closes.length} of ${total} tickets done since ${clockOf(start)}; ${begun.length} started.`,
  }
}

/** The width of a metro line in a row's picture; the last hour takes the room right of it. */
const TRACK_W = 300
const STRIP_X = 330

/**
 * A ticket's row picture: its metro line, with each station's name under it,
 * and, when it has one, its last hour as a strip of bars on the right. A dot at
 * each station passed, a ring at the one it is at (a cross when blocked), a
 * small ring at each one to come.
 */
export function rowSvg(r: Pick<BoardRow, 'at' | 'state'>, hour: RowHour | null, max: number): { source: string; alt: string } {
  const ink = STATE_INK[r.state]
  const isBlocked = r.state === 'blocked'
  const cy = 10
  const pad = 18
  const cx = (i: number) => pad + (i * (TRACK_W - 2 * pad)) / (STAGES.length - 1)
  const parts: string[] = []
  for (let i = 0; i < STAGES.length - 1; i++) {
    const passed = i < r.at
    parts.push(
      passed
        ? `<line x1="${n(cx(i))}" x2="${n(cx(i + 1))}" y1="${cy}" y2="${cy}" class="s-${ink}" stroke-width="4" stroke-linecap="round"/>`
        : `<line x1="${n(cx(i) + 6)}" x2="${n(cx(i + 1) - 6)}" y1="${cy}" y2="${cy}" class="s-track" stroke-width="2" stroke-dasharray="3 4" stroke-linecap="round"/>`,
    )
  }
  for (let i = 0; i < STAGES.length; i++) {
    const x = n(cx(i))
    const label = STATION_LABELS[i] ?? ''
    const isAt = i === r.at
    parts.push(
      i < r.at
        ? `<circle cx="${x}" cy="${cy}" r="5" class="f-${ink}"/>`
        : isAt && isBlocked
          ? `<circle cx="${x}" cy="${cy}" r="8" class="f-${ink}"/><path d="M${n(cx(i) - 3.5)},${cy - 3.5} l7,7 M${n(cx(i) + 3.5)},${cy - 3.5} l-7,7" stroke="#fff" stroke-width="2" stroke-linecap="round"/>`
          : isAt
            ? `<circle cx="${x}" cy="${cy}" r="9" class="f-${ink}" fill-opacity="0.2"/><circle cx="${x}" cy="${cy}" r="5" class="f-${ink}"/>`
            : `<circle cx="${x}" cy="${cy}" r="4" fill="none" class="s-track" stroke-width="2"/>`,
    )
    parts.push(
      `<text x="${x}" y="${cy + 22}" font-size="10.5" text-anchor="middle" class="${isAt ? `f-${ink}` : i < r.at ? 'f-label' : 'f-todo'}"${isAt ? ' font-weight="600"' : ''}>${label}</text>`,
    )
  }
  if (hour !== null) parts.push(strip(hour, max, STRIP_X, WIDE - STRIP_X, 4, 30))
  const stage = r.at < 0 ? 'not started' : r.at >= STAGES.length ? 'past done' : `at ${STATION_LABELS[r.at]}`

  return { source: svg(WIDE, 36, parts.join('')), alt: `Metro line: ${stage}.${hour === null ? '' : ` ${hourWords(hour)}`}` }
}

/** An hour's bars in a box: the calls of each minute on one scale, failed calls as a red cap, a green mark at each milestone, a dashed line while one long call runs. */
function strip(hour: RowHour, max: number, x0: number, w: number, top: number, base: number): string {
  const slot = w / hour.minutes.length
  const out: string[] = [`<line x1="${x0}" x2="${x0 + w}" y1="${base + 0.5}" y2="${base + 0.5}" class="s-track" stroke-width="1"/>`]
  for (const m of hour.marks) out.push(`<line x1="${n(x0 + (m + 0.5) * slot)}" x2="${n(x0 + (m + 0.5) * slot)}" y1="${top}" y2="${base}" class="s-done" stroke-opacity="0.5" stroke-width="1"/>`)
  for (const [i, minute] of hour.minutes.entries()) {
    if (minute.calls <= 0) continue
    const h = Math.max(2, (Math.min(minute.calls, max) / max) * (base - top))
    const failed = minute.fails <= 0 ? 0 : Math.min(h, Math.max(2, (Math.min(minute.fails, minute.calls) / minute.calls) * h))
    const bx = n(x0 + i * slot + 0.75)
    const bw = n(Math.max(slot - 1.5, 1))
    if (h - failed > 0) out.push(`<rect x="${bx}" y="${n(base - h + failed)}" width="${bw}" height="${n(h - failed)}" rx="1" class="f-bar"/>`)
    if (failed > 0) out.push(`<rect x="${bx}" y="${n(base - h)}" width="${bw}" height="${n(Math.max(failed - 1, 1))}" rx="1" class="f-blocked"/>`)
  }
  if (hour.runningFrom !== null) {
    const y = n(base - (base - top) * 0.3)
    out.push(`<line x1="${n(x0 + hour.runningFrom * slot)}" x2="${x0 + w}" y1="${y}" y2="${y}" class="s-amber" stroke-width="2.5" stroke-dasharray="6 4" stroke-linecap="round"/>`)
  }
  for (const m of hour.marks) out.push(`<circle cx="${n(x0 + (m + 0.5) * slot)}" cy="${top}" r="3" class="f-done"/>`)

  return out.join('')
}

/** An hour in words: its calls, failures, milestones and a long call. */
export function hourWords(hour: RowHour): string {
  const calls = hour.minutes.reduce((a, m) => a + m.calls, 0)
  const fails = hour.minutes.reduce((a, m) => a + m.fails, 0)
  const bits = [`${calls} calls in the last hour`]
  if (fails > 0) bits.push(`${fails} failed`)
  if (hour.marks.length > 0) bits.push(`${hour.marks.length} milestone${hour.marks.length === 1 ? '' : 's'}`)
  if (hour.runningFrom !== null) bits.push('one long call running')

  return `${bits.join(', ')}.`
}

/** An opened row's last hour as a chart with its axis words: the calls of each minute. */
export function hourSvg(hour: RowHour, max: number): { source: string; alt: string } {
  const H = 96
  const left = 26
  const top = 10
  const base = H - 22
  const grid = [1, 0.5]
    .map(v => `<line x1="${left}" x2="${WIDE}" y1="${n(base - v * (base - top))}" y2="${n(base - v * (base - top))}" class="s-track" stroke-width="1" stroke-dasharray="3 4"/>`)
    .join('')
  const axis =
    `<text x="${left - 8}" y="${top + 4}" font-size="11" text-anchor="end" class="f-label">${max}</text>` +
    `<text x="${left - 8}" y="${base + 4}" font-size="11" text-anchor="end" class="f-label">0</text>` +
    `<text x="${left}" y="${H - 5}" font-size="11" class="f-label">60m ago</text>` +
    `<text x="${n((left + WIDE) / 2)}" y="${H - 5}" font-size="11" text-anchor="middle" class="f-label">30m ago</text>` +
    `<text x="${WIDE}" y="${H - 5}" font-size="11" text-anchor="end" class="f-label">now</text>`

  return { source: svg(WIDE, H, `${grid}${strip(hour, max, left, WIDE - left, top, base)}${axis}`), alt: `Last hour, calls a minute: ${hourWords(hour)}` }
}
