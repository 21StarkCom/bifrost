import type { BoardRow, BoardState, RowHour } from '../types'
import type { StepCount } from './board'
import { clockOf } from './board'
import { STATION_LABELS, STAGES } from './view'

// The Orchestrator pane's graphs as SVG, for the surfaces with an `Svg` element (the
// desktop app, VS Code, mobile). Pure: each function returns an SVG document
// as a string. Those surfaces draw an SVG as an image, so it cannot read the
// app's theme keys: each ink is a class with a light color and a dark one, by
// `prefers-color-scheme`. The keys that name a picture's colors, and a state's
// pill, draw in the same inks, so a key always matches its mark: a theme key
// can draw another color in the app (`planMode` draws as `success` there).
// Each picture is drawn as wide as its slot (`wideOf`), so its words keep
// their size at any pane width. Every total a picture holds is also in its
// `alt`. Counts and elapsed times only, never a forecast.

/** The inks a picture draws with: a state's own color, the grays of the frame, and the ground. */
export type Ink = 'todo' | 'starting' | 'pr' | 'review' | 'merged' | 'done' | 'blocked' | 'amber' | 'track' | 'label' | 'bar' | 'strong' | 'paper'

/**
 * Light on white, dark on the app's dark gray. A line or a mark is at least 3:1
 * on its ground; `label` and `strong` carry words, at least 4.5:1; `paper` is
 * the ground itself, for a mark cut out of an ink.
 */
export const INKS: Record<Ink, readonly [light: string, dark: string]> = {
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
  paper: ['#ffffff', '#262624'],
}

/**
 * An ink for words on that ink's own soft tint (a pill, a station's name):
 * darker than the ink in the light theme, lighter in the dark one, 4.5:1 or
 * more on the tint. An ink with no row here writes in itself.
 */
export const WORD_INKS: Partial<Record<Ink, readonly [light: string, dark: string]>> = {
  starting: ['#0550ae', '#a5d6ff'],
  pr: ['#6639ba', '#d2a8ff'],
  review: ['#99286e', '#ffadda'],
  merged: ['#3a5c0b', '#d2f57a'],
  done: ['#116329', '#7ee787'],
  blocked: ['#a40e26', '#ffa198'],
  amber: ['#7d4e00', '#f2cc60'],
  label: ['#424a53', '#c9d1d9'],
}

/** How much of its ink a pill's ground takes. */
export const PILL_TINT = 0.14

const FONT = "font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',system-ui,sans-serif;font-variant-numeric:tabular-nums"

/** What each class prefix sets: `f-done` fills, `s-done` strokes, `c-done` colors a gradient stop, `t-done` fills words. */
const KINDS = { f: 'fill', s: 'stroke', c: 'stop-color', t: 'fill' } as const

/**
 * The style block a picture opens with: a rule for each class its body names,
 * once for the light theme and once in the dark block.
 */
function style(body: string): string {
  const named = [...new Set([...body.matchAll(/class="([fsct])-(\w+)"/g)].map(m => `${m[1]}-${m[2]}`))].sort()
  const rule = (name: string, i: 0 | 1) => {
    const kind = name.slice(0, 1) as keyof typeof KINDS
    const ink = name.slice(2) as Ink
    const color = (kind === 't' ? (WORD_INKS[ink] ?? INKS[ink]) : INKS[ink])?.[i] ?? INKS.label[i]

    return `.${name}{${KINDS[kind]}:${color}}`
  }

  return `<style>text{${FONT}}${named.map(c => rule(c, 0)).join('')}@media (prefers-color-scheme: dark){${named.map(c => rule(c, 1)).join('')}}</style>`
}

export const svg = (w: number, h: number, body: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${style(body)}${body}</svg>`

export const n = (v: number) => (Math.round(v * 10) / 10).toString()

export const clamp = (v: number, low: number, high: number) => Math.max(low, Math.min(v, high))

/** The width of one column of a pane off the terminal, in the pixels a picture is drawn in. */
export const COLUMN = 8.8

/** The width a picture is drawn at for a slot of `columns`: the slot's own, so the surface scales it little. */
export const wideOf = (columns: number) => clamp(Math.round(columns * COLUMN), 360, 960)

/** The ink of a state: its word's color on the pane. */
export const STATE_INK: Record<BoardState, Ink> = {
  todo: 'todo',
  starting: 'starting',
  pr: 'pr',
  review: 'review',
  merged: 'merged',
  done: 'merged',
  shipped: 'done',
  blocked: 'blocked',
  held: 'amber',
  running: 'amber',
  quiet: 'amber',
  slow: 'amber',
  // The gray of words, so its pill's word reads on its tint.
  terminated: 'label',
}

/** The ink of each step of the run's ring, in the spine's order. */
export const STEP_INKS: readonly Ink[] = ['todo', 'starting', 'pr', 'review', 'merged', 'done']

/** The glyph of each mark a key can draw. */
const MARKS = { dot: '●', line: '━', bar: '▮', dash: '┄' } as const

/** A key's mark and words: a dot, a short line, a bar or a dashed line, in its ink. */
export type Key = { ink: Ink; words: string; mark?: keyof typeof MARKS }

/**
 * A row of keys, each a mark in its ink and its words: one `<text>` whose spans
 * the surface lays out itself, so no width is guessed. `end` puts the row's
 * right end at `x`; `lead` is words before the first key.
 */
export function keyRow(x: number, y: number, keys: readonly Key[], anchor: 'start' | 'end' = 'start', lead = ''): string {
  const spans = keys
    .map(
      (k, i) =>
        `<tspan dx="${i === 0 && lead === '' ? 0 : 14}" class="f-${k.ink}">${MARKS[k.mark ?? 'dot']}</tspan>` +
        `<tspan dx="5" class="f-label">${k.words}</tspan>`,
    )
    .join('')
  const head = lead === '' ? '' : `<tspan class="f-label">${lead}</tspan>`

  return `<text x="${n(x)}" y="${n(y)}" font-size="11.5" text-anchor="${anchor}">${head}${spans}</text>`
}

/** A row of keys on its own, after its words: the key of pictures that stand apart from it. */
export function keySvg(words: string, keys: readonly Key[], wide: number): { source: string; alt: string } {
  return {
    source: svg(wide, 18, keyRow(0, 13, keys, 'start', words)),
    alt: `${words} ${keys.map(k => k.words).join(', ')}.`,
  }
}

/** The width of a pill's letter, in parts of its size: bold capitals of the system face, a little wide so no word is cut. */
const letter = (ch: string) => (ch === ' ' ? 0.32 : ch === 'I' ? 0.34 : ch === 'M' || ch === 'W' ? 0.95 : 0.72)

/**
 * A state's word on a soft pill: a tint of its metro line's ink, a dot in that
 * ink, and the word in the ink's own word color. The word is set to the width
 * the pill leaves it, so the pill fits any face.
 */
export function pillSvg(state: BoardState, word: string): { source: string; alt: string } {
  return tagSvg(STATE_INK[state], word)
}

/** A word on a soft pill of `ink`, as a state's pill is: the tag of anything that has an ink, such as a PR's state. */
export function tagSvg(of: Ink, word: string): { source: string; alt: string } {
  // The light gray carries no word at 4.5:1: a gray pill takes the label's gray.
  const ink: Ink = of === 'todo' ? 'label' : of
  const size = 10
  const words = [...word].reduce((a, ch) => a + letter(ch) * size, 0) + 0.6 * Math.max(word.length - 1, 0)
  const w = Math.round(words + 28)
  const h = 20

  return {
    source: svg(
      w,
      h,
      `<rect x="0.5" y="0.5" width="${w - 1}" height="${h - 1}" rx="${(h - 1) / 2}" class="f-${ink}" fill-opacity="${PILL_TINT}"/>` +
        `<rect x="0.5" y="0.5" width="${w - 1}" height="${h - 1}" rx="${(h - 1) / 2}" fill="none" class="s-${ink}" stroke-opacity="0.45"/>` +
        `<circle cx="11" cy="${h / 2}" r="3" class="f-${ink}"/>` +
        `<text x="19" y="13.6" font-size="${size}" font-weight="700" textLength="${n(words)}" lengthAdjust="spacing" class="t-${ink}">${word}</text>`,
    ),
    alt: word,
  }
}

/**
 * The run at a glance. On the left a ring of the tickets at each step: an arc
 * for each step with a ticket, as long as its share, the done ones first from
 * the top, and the done count in its middle. Beside it the counts in progress
 * and not started, the count terminated under them when there is one, then a
 * key of each arc with its count.
 */
export function runSvg(
  steps: readonly StepCount[],
  counts: { done: number; inProgress: number; notStarted: number; terminated: number },
  wide: number,
): { source: string; alt: string } {
  const total = steps.reduce((a, s) => a + s.count, 0)
  // A line of its own for the count terminated: a third count beside the two leaves no room in a narrow card.
  const down = counts.terminated > 0 ? 30 : 0
  const H = 136 + down
  const R = 50
  const SW = 14
  const cx = 62
  const cy = H / 2
  const C = 2 * Math.PI * R
  // The ring starts at the top with the done tickets, and goes back along the spine.
  const parts = steps.flatMap((s, i) => (s.count === 0 ? [] : [{ count: s.count, label: s.label, ink: STEP_INKS[i] ?? 'todo' }])).reverse()
  const gap = parts.length > 1 ? 3 : 0
  let at = 0
  const ring =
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
    `<text x="${cx}" y="${cy + 7}" font-size="32" font-weight="700" text-anchor="middle" class="f-strong">${counts.done}</text>` +
    `<text x="${cx}" y="${cy + 24}" font-size="11" text-anchor="middle" class="f-label">of ${total} done</text>`
  const x0 = 146
  const stats =
    `<text x="${x0}" y="38">` +
    `<tspan font-size="26" font-weight="700" class="f-starting">${counts.inProgress}</tspan>` +
    `<tspan dx="6" font-size="13" class="f-label">in progress</tspan>` +
    `<tspan dx="24" font-size="26" font-weight="700" class="f-label">${counts.notStarted}</tspan>` +
    `<tspan dx="6" font-size="13" class="f-label">not started</tspan></text>` +
    (down === 0
      ? ''
      : `<text x="${x0}" y="${38 + down}">` +
        `<tspan font-size="26" font-weight="700" class="f-label">${counts.terminated}</tspan>` +
        `<tspan dx="6" font-size="13" class="f-label">terminated</tspan></text>`)
  const rule = `<line x1="${x0}" x2="${wide}" y1="${54.5 + down}" y2="${54.5 + down}" class="s-track" stroke-width="1"/>`
  // The key, in the ring's order, down two columns of three.
  const column = (wide - x0 - 20) / 2
  const key = parts
    .map((p, i) => {
      const x = x0 + Math.floor(i / 3) * (column + 20)
      const y = 78 + down + (i % 3) * 23

      return (
        `<circle cx="${n(x + 5)}" cy="${y - 4}" r="4.5" class="f-${p.ink}"/>` +
        `<text x="${n(x + 17)}" y="${y}" font-size="12.5" class="f-label">${p.label}</text>` +
        `<text x="${n(x + column)}" y="${y}" font-size="12.5" font-weight="650" text-anchor="end" class="f-strong">${p.count}</text>`
      )
    })
    .join('')

  return {
    source: svg(wide, H, `${ring}${middle}${stats}${rule}${key}`),
    alt:
      `${counts.done} done, ${counts.inProgress} in progress, ${counts.notStarted} not started` +
      `${counts.terminated > 0 ? `, ${counts.terminated} terminated` : ''}. ${steps.map(s => `${s.label} ${s.count}`).join(', ')}.`,
  }
}

const MIN = 60_000

/**
 * The run so far: the tickets done over time as a stepped line over a fill
 * that fades down, with a dot at each close, the tickets started as a thin
 * line above it, and all the run's tickets as a dashed line. Each line ends
 * in its count at now. With the axis's words and a key of the two lines. Null
 * before the run has a start, or a minute of time.
 */
export function burnSvg(
  board: Pick<{ rows: BoardRow[]; started: number | null; readAt: number }, 'rows' | 'started' | 'readAt'>,
  wide: number,
): { source: string; alt: string } | null {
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
  const H = 168
  const left = 26
  // Room at the right for each line's count at now, up to three digits.
  const right = wide - 34
  // The key of the two lines stands above the chart, at its right end.
  const top = 30
  const bottom = H - 24
  const x = (t: number) => left + ((t - start) / (end - start)) * (right - left)
  const y = (v: number) => top + (1 - v / total) * (bottom - top)
  const stepped = (times: readonly number[]) =>
    [`M${n(x(start))},${n(y(0))}`, ...times.flatMap((t, i) => [`L${n(x(t))},${n(y(i))}`, `L${n(x(t))},${n(y(i + 1))}`]), `L${n(x(end))},${n(y(times.length))}`].join(' ')
  const done = stepped(closes)
  const area = `${done} L${n(x(end))},${n(y(0))} Z`
  const fade =
    `<defs><linearGradient id="fade" x1="0" y1="0" x2="0" y2="1">` +
    `<stop offset="0" class="c-done" stop-opacity="0.32"/><stop offset="1" class="c-done" stop-opacity="0.02"/></linearGradient></defs>`
  const grid = [total, total / 2]
    .map(v => `<line x1="${left}" x2="${n(right)}" y1="${n(y(v))}" y2="${n(y(v))}" class="s-track" stroke-width="1" stroke-dasharray="${v === total ? '5 4' : '1 5'}" stroke-linecap="round"/>`)
    .join('')
  const axis =
    `<text x="${left - 8}" y="${n(y(total) + 4)}" font-size="11" text-anchor="end" class="f-label">${total}</text>` +
    `<text x="${left - 8}" y="${n(y(0) + 4)}" font-size="11" text-anchor="end" class="f-label">0</text>` +
    `<text x="${left}" y="${H - 6}" font-size="11" class="f-label">${clockOf(start)}</text>` +
    `<text x="${n(right)}" y="${H - 6}" font-size="11" text-anchor="end" class="f-label">now</text>`
  const dots = closes.map((t, i) => `<circle cx="${n(x(t))}" cy="${n(y(i + 1))}" r="3.5" class="f-done"/>`).join('')
  // Each line's count at now, beside its end; one count when the two lines end together, and the started count a line above the done one when they end close.
  const ends =
    `<circle cx="${n(x(end))}" cy="${n(y(closes.length))}" r="8" class="f-done" fill-opacity="0.2"/>` +
    `<circle cx="${n(x(end))}" cy="${n(y(closes.length))}" r="4" class="f-done"/>` +
    `<text x="${n(right + 12)}" y="${n(y(closes.length) + 4)}" font-size="12" font-weight="700" class="t-done">${closes.length}</text>` +
    (begun.length === closes.length
      ? ''
      : `<circle cx="${n(x(end))}" cy="${n(y(begun.length))}" r="3" class="f-starting"/>` +
        `<text x="${n(right + 12)}" y="${n(Math.min(y(begun.length), y(closes.length) - 14) + 4)}" font-size="12" font-weight="700" class="t-starting">${begun.length}</text>`)

  return {
    source: svg(
      wide,
      H,
      `${fade}${grid}<line x1="${left}" x2="${n(right)}" y1="${n(y(0))}" y2="${n(y(0))}" class="s-track" stroke-width="1.5"/>` +
        `<path d="${area}" fill="url(#fade)"/>` +
        `<path d="${stepped(begun)}" fill="none" class="s-starting" stroke-width="1.75" stroke-linejoin="round" stroke-linecap="round"/>` +
        `<path d="${done}" fill="none" class="s-done" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/>${dots}${ends}${axis}` +
        keyRow(right, 13, [
          { ink: 'done', words: 'done', mark: 'line' },
          { ink: 'starting', words: 'started', mark: 'line' },
        ], 'end'),
    ),
    alt: `${closes.length} of ${total} tickets done since ${clockOf(start)}; ${begun.length} started.`,
  }
}

/**
 * A ticket's row picture: its metro line, drawn as a transit map draws one,
 * with each station's name under it, and, when it has one, its last hour as a
 * strip of bars on a soft plate at the right. The line is thick and in the
 * ticket's ink as far as it went, and a thin gray rail past that. A bead at each
 * station passed, a larger one with a halo at the one it is at (a cross when
 * blocked, a check at the last one when done), a ring at each one to come.
 */
export function rowSvg(r: Pick<BoardRow, 'at' | 'state'>, hour: RowHour | null, max: number, wide: number): { source: string; alt: string } {
  const ink = STATE_INK[r.state]
  const isBlocked = r.state === 'blocked'
  const last = STAGES.length - 1
  const isDone = r.at > last
  const at = Math.min(r.at, last)
  const cy = 12
  const pad = 18
  const track = hour === null ? clamp(wide * 0.62, 240, 400) : clamp(wide * 0.52, 220, 340)
  const cx = (i: number) => pad + (i * (track - 2 * pad)) / last
  const parts: string[] = []
  // The rail to come: thin and gray, 3:1 on the ground as each mark is, with room for each ring.
  for (let i = Math.max(at, 0); i < last; i++)
    parts.push(`<line x1="${n(cx(i) + 8)}" x2="${n(cx(i + 1) - 8)}" y1="${cy}" y2="${cy}" class="s-todo" stroke-width="2.5" stroke-linecap="round"/>`)
  // The line so far, in one piece under its beads.
  if (at > 0) parts.push(`<line x1="${n(cx(0))}" x2="${n(cx(at))}" y1="${cy}" y2="${cy}" class="s-${ink}" stroke-width="5" stroke-linecap="round"/>`)
  for (let i = 0; i <= last; i++) {
    const x = n(cx(i))
    const isAt = i === at && !isDone
    if (i < at || (isDone && i < last)) {
      parts.push(`<circle cx="${x}" cy="${cy}" r="5.5" class="f-${ink}"/><circle cx="${x}" cy="${cy}" r="2" class="f-paper"/>`)
    } else if (isDone) {
      parts.push(
        `<circle cx="${x}" cy="${cy}" r="8" class="f-${ink}"/>` +
          `<path d="M${n(cx(i) - 3.6)},${cy + 0.2} l2.6,2.7 l4.6,-5.4" fill="none" class="s-paper" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`,
      )
    } else if (isAt && isBlocked) {
      parts.push(
        `<circle cx="${x}" cy="${cy}" r="11.5" class="f-${ink}" fill-opacity="0.18"/><circle cx="${x}" cy="${cy}" r="8" class="f-${ink}"/>` +
          `<path d="M${n(cx(i) - 3.2)},${cy - 3.2} l6.4,6.4 M${n(cx(i) + 3.2)},${cy - 3.2} l-6.4,6.4" class="s-paper" stroke-width="2" stroke-linecap="round"/>`,
      )
    } else if (isAt) {
      parts.push(
        `<circle cx="${x}" cy="${cy}" r="11.5" class="f-${ink}" fill-opacity="0.18"/><circle cx="${x}" cy="${cy}" r="7" class="f-${ink}"/>` +
          `<circle cx="${x}" cy="${cy}" r="2.8" class="f-paper"/>`,
      )
    } else {
      parts.push(`<circle cx="${x}" cy="${cy}" r="4.5" fill="none" class="s-todo" stroke-width="2"/>`)
    }
    const here = isAt || (isDone && i === last)
    parts.push(
      `<text x="${x}" y="${cy + 25}" font-size="10.5" text-anchor="middle" class="${here ? `t-${ink === 'todo' ? 'label' : ink}` : 'f-label'}"${here ? ' font-weight="700"' : ''}>${STATION_LABELS[i] ?? ''}</text>`,
    )
  }
  if (hour !== null) {
    const x0 = track + 22
    parts.push(`<rect x="${n(x0)}" y="0" width="${n(wide - x0)}" height="34" rx="7" class="f-track" fill-opacity="0.28"/>`)
    parts.push(strip(hour, max, x0 + 8, wide - x0 - 16, 7, 28))
  }
  const stage = r.at < 0 ? 'not started' : isDone ? 'done' : `at ${STATION_LABELS[r.at]}`

  return { source: svg(wide, 42, parts.join('')), alt: `Metro line: ${stage}.${hour === null ? '' : ` ${hourWords(hour)}`}` }
}

/** An hour's bars in a box: the calls of each minute on one scale, failed calls as a red cap, a green mark at each milestone, a dashed line while one long call runs. */
function strip(hour: RowHour, max: number, x0: number, w: number, top: number, base: number): string {
  const slot = w / hour.minutes.length
  const out: string[] = [`<line x1="${n(x0)}" x2="${n(x0 + w)}" y1="${base + 0.5}" y2="${base + 0.5}" class="s-track" stroke-width="1"/>`]
  for (const m of hour.marks) out.push(`<line x1="${n(x0 + (m + 0.5) * slot)}" x2="${n(x0 + (m + 0.5) * slot)}" y1="${top}" y2="${base}" class="s-done" stroke-opacity="0.5" stroke-width="1"/>`)
  for (const [i, minute] of hour.minutes.entries()) {
    if (minute.calls <= 0) continue
    const h = Math.max(2, (Math.min(minute.calls, max) / max) * (base - top))
    const failed = minute.fails <= 0 ? 0 : Math.min(h, Math.max(2, (Math.min(minute.fails, minute.calls) / minute.calls) * h))
    const bx = n(x0 + i * slot + slot * 0.14)
    const bw = n(Math.max(slot * 0.72, 1))
    if (h - failed > 0) out.push(`<rect x="${bx}" y="${n(base - h + failed)}" width="${bw}" height="${n(h - failed)}" rx="1.2" class="f-bar"/>`)
    if (failed > 0) out.push(`<rect x="${bx}" y="${n(base - h)}" width="${bw}" height="${n(Math.max(failed - 1, 1))}" rx="1.2" class="f-blocked"/>`)
  }
  if (hour.runningFrom !== null) {
    const y = n(base - (base - top) * 0.3)
    out.push(`<line x1="${n(x0 + hour.runningFrom * slot)}" x2="${n(x0 + w)}" y1="${y}" y2="${y}" class="s-amber" stroke-width="2.5" stroke-dasharray="6 4" stroke-linecap="round"/>`)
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
export function hourSvg(hour: RowHour, max: number, wide: number): { source: string; alt: string } {
  const H = 104
  const left = 26
  const top = 12
  const base = H - 22
  const grid = [1, 0.5]
    .map(v => `<line x1="${left}" x2="${wide}" y1="${n(base - v * (base - top))}" y2="${n(base - v * (base - top))}" class="s-track" stroke-width="1" stroke-dasharray="1 5" stroke-linecap="round"/>`)
    .join('')
  const axis =
    `<text x="${left - 8}" y="${top + 4}" font-size="11" text-anchor="end" class="f-label">${max}</text>` +
    `<text x="${left - 8}" y="${base + 4}" font-size="11" text-anchor="end" class="f-label">0</text>` +
    `<text x="${left}" y="${H - 5}" font-size="11" class="f-label">60m ago</text>` +
    `<text x="${n((left + wide) / 2)}" y="${H - 5}" font-size="11" text-anchor="middle" class="f-label">30m ago</text>` +
    `<text x="${wide}" y="${H - 5}" font-size="11" text-anchor="end" class="f-label">now</text>`

  return { source: svg(wide, H, `${grid}${strip(hour, max, left, wide - left, top, base)}${axis}`), alt: `Last hour, calls a minute: ${hourWords(hour)}` }
}
