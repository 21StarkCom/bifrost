import type { GithubPr, Mark } from '../types'
import { clockWords } from './pictures'
import { counted } from './stats'
import { clamp, keyRow, n, svg } from './vectors'
import type { Ink, Key } from './vectors'

// The pictures of a Stats tab and of a GitHub tab as SVG, for the surfaces
// with an `Svg` element (the desktop app, VS Code, mobile): the run clock, the
// token board, the share bars and a PR's time line, each as the terminal draws
// it (pictures.ts). Pure: each function returns an SVG document as a string.
// The clock and the board are things of the world, a red LED display and an
// airport's departures board, so they keep their own colors in both themes.

const MIN = 60_000

/** The lit segments of each digit, of `abcdefg`: a the top, then clockwise, g the middle. */
const SEGMENTS = ['abcdef', 'bc', 'abged', 'abgcd', 'fgbc', 'afgcd', 'afgecd', 'abc', 'abcdefg', 'abcdfg']
const DIGIT_W = 36
const DIGIT_H = 64
const THICK = 8
const DIGIT_GAP = 10
const COLON_W = 26
const PAD = 16
/** How faint a segment that is not lit draws: each digit still reads as an `8` behind the lit figure. */
const GHOST = 0.1
/** The clock's own red, an LED's, on its dark panel: no state's color, so it never reads as an error. */
export const CLOCK_RED = '#ff4d42'
const CLOCK_PANEL = '#131314'

/** One segment: a bar with pointed ends, from `a` to `b`. */
function segment(a: readonly [number, number], b: readonly [number, number]): string {
  const r = THICK / 2
  const pts =
    a[1] === b[1]
      ? [[a[0], a[1]], [a[0] + r, a[1] - r], [b[0] - r, b[1] - r], [b[0], b[1]], [b[0] - r, b[1] + r], [a[0] + r, a[1] + r]]
      : [[a[0], a[1]], [a[0] + r, a[1] + r], [b[0] + r, b[1] - r], [b[0], b[1]], [b[0] - r, b[1] - r], [a[0] - r, a[1] + r]]

  return pts.map(p => `${n(p[0] ?? 0)},${n(p[1] ?? 0)}`).join(' ')
}

/**
 * The keyframes that turn one segment on and off as a digit counts from 0 to
 * `frames - 1`: a step for each digit, and the first again at the end, so the
 * count goes round.
 */
function ticks(frames: number, name: string): string {
  const lit = (d: number) => ((SEGMENTS[d] ?? '').includes(name) ? 1 : GHOST)
  // Four decimals: a step of the longest wheel of six figures, an hour, then falls within 2 ms of its second.
  const stops = Array.from({ length: frames }, (_, d) => `${Number(((d / frames) * 100).toFixed(4))}%{opacity:${lit(d)}}`).join('')

  return `@keyframes t${frames}${name}{${stops}100%{opacity:${lit(0)}}}`
}

/**
 * The time so far as `88:88:88`: hours, minutes and seconds in seven-segment
 * digits, red on a dark panel, each segment that is not lit drawn faint. The
 * clock counts by itself: each digit of the seconds, the minutes and the last
 * two of the hours is an animation that steps through its digits, set to
 * where `elapsed` is. Where a surface plays no animation, the picture shows
 * `elapsed` as it is drawn. Never a forecast: the time so far.
 */
export function clockSvg(elapsed: number): { source: string; alt: string } {
  const words = clockWords(elapsed)
  const digits = [...words].filter(ch => ch !== ':').length
  const width = [...words].reduce((w, ch) => w + (ch === ':' ? COLON_W - DIGIT_GAP : DIGIT_W + DIGIT_GAP), 0) - DIGIT_GAP + 2 * PAD
  const height = DIGIT_H + 2 * PAD
  const top = PAD
  const r = THICK / 2
  const gap = 1.2
  const ms = Math.max(0, elapsed)
  // From the right: a digit's count of figures, and how long each one stands, in seconds.
  const WHEELS: readonly (readonly [frames: number, seconds: number])[] = [[10, 1], [6, 10], [10, 60], [6, 600], [10, 3600], [10, 36_000]]
  const parts: string[] = [`<rect width="${n(width)}" height="${height}" rx="10" fill="${CLOCK_PANEL}"/>`]
  let x = PAD
  let place = digits
  for (const ch of words) {
    if (ch === ':') {
      const cx = x - DIGIT_GAP + COLON_W / 2
      for (const cy of [top + DIGIT_H * 0.32, top + DIGIT_H * 0.68]) parts.push(`<rect x="${n(cx - 3.5)}" y="${n(cy - 3.5)}" width="7" height="7" rx="1" fill="${CLOCK_RED}"/>`)
      x += COLON_W - DIGIT_GAP
      continue
    }
    place -= 1
    const lit = SEGMENTS[Number(ch)] ?? ''
    const wheel = WHEELS[place]
    const left = x + r
    const right = x + DIGIT_W - r
    const mid = top + DIGIT_H / 2
    const bottom = top + DIGIT_H - r
    const shape: Record<string, readonly [readonly [number, number], readonly [number, number]]> = {
      a: [[left + gap, top + r], [right - gap, top + r]],
      b: [[right, top + r + gap], [right, mid - gap]],
      c: [[right, mid + gap], [right, bottom - gap]],
      d: [[left + gap, bottom], [right - gap, bottom]],
      e: [[left, mid + gap], [left, bottom - gap]],
      f: [[left, top + r + gap], [left, mid - gap]],
      g: [[left + gap, mid], [right - gap, mid]],
    }
    for (const [name, [from, to]] of Object.entries(shape)) {
      // A digit past the hours' second one has no wheel: it changes each 1,000 hours, and a redraw shows it.
      const turn =
        wheel === undefined
          ? ''
          : ` style="animation:t${wheel[0]}${name} ${wheel[0] * wheel[1]}s step-end ${n(-(ms % (wheel[0] * wheel[1] * 1000)) / 1000)}s infinite"`
      parts.push(`<polygon points="${segment(from, to)}" fill="${CLOCK_RED}" opacity="${lit.includes(name) ? 1 : GHOST}"${turn}/>`)
    }
    x += DIGIT_W + DIGIT_GAP
  }
  const frames = `<style>${[10, 6].flatMap(f => [...'abcdefg'].map(name => ticks(f, name))).join('')}</style>`

  return { source: svg(width, height, `${frames}${parts.join('')}`), alt: words }
}

/** The tiles of a board's line: its label from the left, then its count to the right. */
const BOARD_LABEL = 11
const BOARD_COUNT = 13
const BOARD = { panel: '#0a0a0b', top: '#4a4a4a', bottom: '#3a3a3a', split: '#0a0a0a', ink: '#f4f4f4', head: '#b9b9b9' }

/** A count with a comma each three digits, or its digits alone when the commas do not fit. */
const boardCount = (count: number) => {
  const digits = String(Math.max(0, Math.round(count)))
  const commas = digits.replace(/\B(?=(\d{3})+$)/g, ',')

  return (commas.length <= BOARD_COUNT ? commas : digits).slice(-BOARD_COUNT)
}

/**
 * Counts as an airport's departures board: a dark panel with its title, then
 * a line for each count, each character on its own split-flap tile, the label
 * from the left and the figures to the right. It takes `wide` at the most,
 * and less when its tiles are at their largest.
 */
export function boardSvg(title: string, lines: readonly (readonly [label: string, count: number])[], wide: number): { source: string; alt: string } {
  // A tile of room between the two groups, and half a tile at each side.
  const across = BOARD_LABEL + BOARD_COUNT + 2
  const pitch = clamp(Math.floor(wide / across), 12, 24)
  const tile = { w: pitch - 2.5, h: Math.round(pitch * 1.35) }
  const row = tile.h + 4
  const side = pitch / 2
  const head = Math.round(pitch * 1.5)
  const heads = Math.round(pitch * 0.9)
  const width = across * pitch
  const height = head + heads + lines.length * row + side
  const starts = [side, side + (BOARD_LABEL + 1) * pitch]
  const face = "font-family:ui-monospace,SFMono-Regular,Menlo,monospace"
  const parts: string[] = [
    `<rect width="${n(width)}" height="${n(height)}" rx="8" fill="${BOARD.panel}"/>`,
    `<text x="${n(width / 2)}" y="${n(head * 0.68)}" font-size="${n(head * 0.46)}" font-weight="600" letter-spacing="${n(pitch * 0.3)}" text-anchor="middle" fill="${BOARD.ink}">${title}</text>`,
    `<text x="${n(starts[0] ?? 0)}" y="${n(head + heads * 0.55)}" font-size="${n(heads * 0.5)}" letter-spacing="1" fill="${BOARD.head}">KIND</text>`,
    `<text x="${n(width - side)}" y="${n(head + heads * 0.55)}" font-size="${n(heads * 0.5)}" letter-spacing="1" text-anchor="end" fill="${BOARD.head}">COUNT</text>`,
  ]
  for (const [i, [label, count]] of lines.entries()) {
    const y = head + heads + i * row
    const mid = y + tile.h / 2
    const cells = [label.slice(0, BOARD_LABEL).padEnd(BOARD_LABEL), boardCount(count).padStart(BOARD_COUNT)]
    for (const [g, words] of cells.entries()) {
      for (const [k, ch] of [...words].entries()) {
        const x = (starts[g] ?? 0) + k * pitch
        parts.push(
          `<rect x="${n(x)}" y="${n(y)}" width="${n(tile.w)}" height="${n(tile.h)}" rx="2" fill="${BOARD.bottom}"/>` +
            `<rect x="${n(x)}" y="${n(y)}" width="${n(tile.w)}" height="${n(tile.h / 2)}" rx="2" fill="${BOARD.top}"/>`,
        )
        if (ch !== ' ')
          parts.push(
            `<text x="${n(x + tile.w / 2)}" y="${n(y + tile.h * 0.74)}" font-size="${n(tile.h * 0.7)}" font-weight="700" text-anchor="middle" fill="${BOARD.ink}" style="${face}">${ch}</text>`,
          )
        // The flap's split crosses the character.
        parts.push(`<rect x="${n(x)}" y="${n(mid - 0.6)}" width="${n(tile.w)}" height="1.2" fill="${BOARD.split}"/>`)
      }
    }
  }

  return {
    source: svg(width, height, parts.join('')),
    alt: `${title}: ${lines.map(([label, count]) => `${label} ${boardCount(count)}`).join(' · ')}`,
  }
}

/** A part's words, safe inside an SVG: a ticket's id comes from a file. */
const esc = (words: string) => words.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

/** The inks of a share bar's parts after the first, gray one, in turn: each a state's ink, so every one has a light and a dark color. */
export const SHARE_INKS: readonly Ink[] = ['done', 'review', 'amber', 'starting', 'pr', 'merged']

/** One part of a whole: its words in the key, its value, and its ink. */
export type SharePart = { words: string; value: number; ink: Ink }

/**
 * The parts of a whole as one bar with round ends, a part as wide as its
 * share, and under it a key of each part: its words and its share in percent.
 * The key takes a new line when the next part does not fit.
 */
export function shareSvg(parts: readonly SharePart[], wide: number): { source: string; alt: string } {
  const total = parts.reduce((a, p) => a + p.value, 0)
  const shown = parts.filter(p => p.value > 0)
  const percent = (v: number) => `${total === 0 ? 0 : Math.round((v / total) * 100)}%`
  const h = 14
  const gap = 3
  const room = wide - gap * Math.max(shown.length - 1, 0)
  let x = 0
  const bars =
    total === 0
      ? `<rect width="${wide}" height="${h}" class="f-track"/>`
      : shown
          .map(p => {
            const w = (p.value / total) * room
            const bar = `<rect x="${n(x)}" y="0" width="${n(Math.max(w, 2))}" height="${h}" class="f-${p.ink}"/>`
            x += w + gap

            return bar
          })
          .join('')
  // The key's lines: a part's room is its words at their widest, a mark and the gap to the next.
  const lines: Key[][] = [[]]
  let used = 0
  for (const p of shown) {
    const words = `${esc(p.words)} ${percent(p.value)}`
    const need = words.length * 7 + 32
    if (used + need > wide && (lines.at(-1)?.length ?? 0) > 0) {
      lines.push([])
      used = 0
    }
    lines.at(-1)?.push({ ink: p.ink, words })
    used += need
  }
  const key = lines.map((keys, i) => (keys.length === 0 ? '' : keyRow(0, h + 20 + i * 18, keys))).join('')
  const clip = `<defs><clipPath id="ends"><rect width="${wide}" height="${h}" rx="${h / 2}"/></clipPath></defs>`

  return {
    source: svg(wide, h + 8 + lines.length * 18, `${clip}<g clip-path="url(#ends)">${bars}</g>${key}`),
    alt: parts.map(p => `${p.words} ${percent(p.value)}`).join(' · '),
  }
}

/** The ink of a PR's line, by its state, and of a commit's or a run's mark. */
export const PR_INKS: Record<GithubPr['state'], Ink> = { OPEN: 'pr', DRAFT: 'todo', MERGED: 'merged', CLOSED: 'blocked' }
export const MARK_INKS: Record<Mark, Ink> = { '✓': 'done', '✕': 'blocked', '●': 'starting', '○': 'todo', '–': 'todo' }

/**
 * A PR's life on one line: from its first commit or its opening to its merge,
 * its close or now. A dot is a commit, in its checks' ink; a ring is the
 * merge or the close; a bar under the line is an Actions run, from its start
 * to its end, in its mark's ink, in two lanes.
 */
export function prSvg(pr: GithubPr, now: number, wide: number): { source: string; alt: string } {
  const runs = [...pr.runs, ...pr.mergeRuns]
  const done = pr.merged ?? pr.closed
  // A running run ends at `now`, to the minute: the poll's own second would draw a new picture each time.
  const at = Math.ceil(now / MIN) * MIN
  const from = Math.min(pr.created, ...pr.commits.flatMap(c => (c.at === null ? [] : [c.at])))
  const to = Math.max(done ?? at, ...runs.map(r => r.ended ?? at), from + MIN)
  const x = (t: number) => 10 + ((t - from) / (to - from)) * (wide - 20)
  const line = 10
  const state = PR_INKS[pr.state]
  const parts: string[] = []
  if (pr.created > from)
    parts.push(`<line x1="${n(x(from))}" x2="${n(x(pr.created))}" y1="${line}" y2="${line}" class="s-todo" stroke-width="2" stroke-dasharray="4 4" stroke-linecap="round"/>`)
  parts.push(`<line x1="${n(x(pr.created))}" x2="${n(x(done ?? at))}" y1="${line}" y2="${line}" class="s-${state}" stroke-width="3" stroke-linecap="round"/>`)
  for (const c of pr.commits)
    if (c.at !== null) parts.push(`<circle cx="${n(x(c.at))}" cy="${line}" r="4.5" class="f-${c.mark === null ? 'label' : MARK_INKS[c.mark]}"/><circle cx="${n(x(c.at))}" cy="${line}" r="1.6" class="f-paper"/>`)
  if (done !== null) parts.push(`<circle cx="${n(x(done))}" cy="${line}" r="6.5" class="f-paper"/><circle cx="${n(x(done))}" cy="${line}" r="6.5" fill="none" class="s-${state}" stroke-width="3"/>`)
  // Two lanes: a run that starts while another one still draws takes the second, so neither hides the other.
  const lanes: number[] = []
  for (const r of [...runs].sort((a, b) => a.started - b.started || (b.ended ?? at) - (a.ended ?? at))) {
    const x0 = x(r.started)
    const x1 = Math.max(x(r.ended ?? at), x0 + 9)
    const free = lanes.findIndex(end => end <= x0)
    const lane = free < 0 ? Math.min(lanes.length, 1) : free
    lanes[lane] = x1 + 2
    parts.push(`<rect x="${n(x0)}" y="${22 + lane * 8}" width="${n(x1 - x0)}" height="5" rx="2.5" class="f-${MARK_INKS[r.mark]}"/>`)
  }

  return { source: svg(wide, 38, parts.join('')), alt: `${counted(pr.commitCount, 'commit')}, ${counted(runs.length, 'run')}.` }
}
