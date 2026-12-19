import type { Elements } from 'claude-code'

import type {
  Board,
  BoardRow,
  BoardState,
  BoardTone,
  Cell,
  GithubPr,
  GithubRun,
  GithubView,
  OrchestratorSettings,
  LogView,
  Mark,
  PaneTab,
  StatShare,
  StatsView,
  Tokens,
} from '../types'
import { clockOf, MAX_WORKERS, stepCounts, summaryOf } from './board'
import { secs } from './github'
import { dayOf } from './log'
import {
  boardPicture,
  BURN_ROWS,
  burnUp,
  hasHour,
  HOUR_ROWS,
  hourPicture,
  hourScale,
  logPicture,
  prPicture,
  CLOCK_KEY,
  clockPicture,
  PROBE_KEY,
  probePicture,
  SHARE_INK,
  SHARE_PARTS,
  sharePicture,
  STEP_INK,
  stepsPicture,
  trackPicture,
} from './pictures'
import type { Picture } from './pictures'
import { counted, grouped, short } from './stats'
import { boardSvg, clockSvg, PR_INKS, prSvg, SHARE_INKS, shareSvg } from './tab-vectors'
import { burnSvg, COLUMN, hourSvg, keySvg, pillSvg, rowSvg, runSvg, tagSvg, wideOf } from './vectors'
import type { Key } from './vectors'
import { bar, dur, STAGES, STATION_LABELS } from './view'

// The Orchestrator pane: a calm board of one run (Overview) and the run's settings
// that Orchestrator reads before each launch (Settings). The model is board.ts's. The
// ticket pane (ticket-pane.tsx) draws with the parts this file exports.

export type Palette = Record<
  | 'text'
  | 'hint'
  | 'track'
  | 'blue'
  | 'green'
  | 'amber'
  | 'gray'
  | 'id'
  | 'starting'
  | 'pr'
  | 'review'
  | 'merged'
  | 'blocked'
  | 'chip'
  | 'chipText',
  string
>

/**
 * The elements a pane draws with, and the palette of the surface it draws on.
 * `Image` is the terminal's picture element while the pane's Pictures choice
 * is On and the terminal shows pictures: with it, the Orchestrator pane draws its
 * graphs as pictures (pictures.ts); without it, as text. `Probe` is the same
 * element while the choice is On, also where the pictures are held back: the
 * tab bar ends in one clear cell drawn with it, which a blit asks again.
 * `held` says why a terminal with the choice On draws text.
 */
export type UI = Pick<Elements['terminal'], 'Box' | 'Text' | 'Button'> & {
  P: Palette
  Image?: Elements['terminal']['Image']
  Probe?: Elements['terminal']['Image']
  held?: 'tmux' | 'none'
  /** The vector element of the desktop app, VS Code and mobile: with it, the Overview draws its graphs as SVG (vectors.ts). */
  Svg?: Elements['desktop']['Svg']
  /** True in a terminal, where each letter takes one cell: only there can the pane break a title into rows that line up. */
  cells: boolean
}

/** A picture in its box of cells; nothing on a pane that draws text. */
export function picture(ui: UI, key: string, p: Picture) {
  const { Image } = ui

  return Image === undefined ? null : <Image key={key} source={{ png: p.png }} columns={p.columns} rows={p.rows} alt={p.alt} />
}

/** The cells a picture as wide as the pane takes: a minute of a worker's hour is one cell at 60. */
export const wideFor = (w: number) => Math.max(20, Math.min(w - 2, 60))

// The terminal's, for its dark theme. Contrast on the pane's #262626 (WCAG):
// text 8.1:1, id 8.1:1, gray 6.8:1, hint 5.9:1; the states' words: blue 8.5:1,
// pr 7.6:1, review 8.1:1, merged 10.6:1, green 9.0:1, amber 9.1:1, blocked
// 6.9:1; track 3.5:1 for lines and rings alone, which carry no words. The
// id's lavender is no state's color, so a ticket's id never reads as its
// state; an open tab's id is the pane's dark on that lavender, 8.1:1. A
// badge is the same dark on a state's color: each pair has the contrast of
// that color's words.
const TERMINAL: Palette = {
  text: '#b8bdd0',
  hint: '#9ba1b8',
  track: '#727894',
  blue: '#8ecae6',
  green: '#95d5b2',
  amber: '#e9c46a',
  gray: '#a7adc2',
  id: '#c9b3f5',
  starting: '#8ecae6',
  pr: '#a5b4fc',
  review: '#f4a6cd',
  merged: '#c5e384',
  blocked: '#ff8f87',
  chip: '#c9b3f5',
  chipText: '#262626',
}

// Every other surface (the desktop app's Code tab, VS Code, mobile) draws in its own light or dark
// theme: theme keys follow it, as the band's colors do. On the desktop's light theme, on the pane's
// white, inactive measured 5.7:1, success 6.6:1 and warning 7.4:1. Its suggestion is its accent: blue
// in the active window, and gray, as all of the app's accent, in an inactive one.
const THEMED: Palette = {
  text: 'inactive',
  hint: 'inactive',
  track: 'subtle',
  blue: 'suggestion',
  green: 'success',
  amber: 'warning',
  gray: 'inactive',
  id: 'suggestion',
  // Neither is `suggestion` or `permission`, the id's color and one close to it: an id never reads as a state.
  starting: 'ide',
  pr: 'planMode',
  review: 'bashBorder',
  merged: 'merged',
  blocked: 'error',
  chip: 'suggestion',
  chipText: 'inverseText',
}

export const paletteFor = (surface: string): Palette => (surface === 'terminal' ? TERMINAL : THEMED)

const TONE: Record<BoardTone, keyof Palette> = { done: 'green', move: 'blue', warn: 'amber', idle: 'gray', none: 'track' }
export const toneOf = (P: Palette, tone: BoardTone) => P[TONE[tone]]

/** A detail line's part: its words, and the palette key and weight they draw in; a part with no key keeps the line's text color. */
type Part = { words: string; key?: keyof Palette; bold?: boolean }

const plain = (w: string | undefined): Part => ({ words: w ?? '' })
const value = (w: string | undefined, key: keyof Palette): Part => ({ words: w ?? '', key, bold: true })
const dim = (w: string | undefined): Part => ({ words: w ?? '', key: 'hint' })
/** A count in its color, bold; a count that says none (`0`, `+0`, `−0`) draws dim. */
const count = (w: string | undefined, key: keyof Palette): Part => (/^[+−]?0$/.test(w ?? '') ? dim(w) : value(w, key))

// Each value of a detail line in its own color, so the eye finds the values among the words. Each
// pattern takes the whole line as board.ts writes it (a clock as clockOf's `11:31`, a time as
// dur's `5m` or `1h05m`), so a ticket's title, the first line, never splits like one. A count that
// says trouble (no calls, a failure) draws red; a count that says none draws dim, as no calls do
// on a done ticket, which makes none.
const DETAIL: Array<[RegExp, (m: RegExpMatchArray, done: boolean) => Part[]]> = [
  [/^(Pull request: )(\S+)$/, m => [plain(m[1]), value(m[2], 'pr')]],
  [/^(In this step since )(\d{2}:\d{2})(\.)$/, m => [plain(m[1]), value(m[2], 'blue'), plain(m[3])]],
  [/^(Its worker's session ended at )(\d{2}:\d{2})(\.)$/, m => [plain(m[1]), value(m[2], 'amber'), plain(m[3])]],
  [/^(\+\d+)( )(−\d+)( in its worktree\.)$/, m => [count(m[1], 'green'), plain(m[2]), count(m[3], 'blocked'), plain(m[4])]],
  [/^(Last tool call )(\d+m|\d+h\d{2}m)( ago\.)$/, m => [plain(m[1]), value(m[2], 'amber'), plain(m[3])]],
  [/^(Running )(\S+)( for )(\d+m|\d+h\d{2}m)(\.)$/, m => [plain(m[1]), value(m[2], 'blue'), plain(m[3]), value(m[4], 'amber'), plain(m[5])]],
  [
    /^(\d+)( tool calls in the last )(\d+ minutes)(\.)$/,
    (m, done) => [m[1] === '0' && done ? dim(m[1]) : value(m[1], m[1] === '0' ? 'blocked' : 'green'), plain(m[2]), { words: m[3] ?? '', bold: true }, plain(m[4])],
  ],
  [/^(\d+)( of the last )(\d+)( calls failed\.)$/, m => [count(m[1], 'blocked'), plain(m[2]), { words: m[3] ?? '', bold: true }, plain(m[4])]],
  // The ticket pane's Activity adds the commits; it draws the same lines through detailLine.
  [/^(\d+)( commits? since its base\.)$/, m => [count(m[1], 'green'), plain(m[2])]],
]

/** A line's parts: the first pattern it matches splits it, else it is one part. `done` says the ticket is done. */
export function detailParts(line: string, done = false): Part[] {
  for (const [re, split] of DETAIL) {
    const m = line.match(re)
    if (m !== null) return split(m, done)
  }
  return [{ words: line }]
}

/** One detail line: the words in the text's color, each value in its own. `done` says the ticket is done. */
export function detailLine(ui: UI, line: string, key: string, done = false) {
  const { Text, P } = ui
  return (
    <Text key={key} color={P.text}>
      {detailParts(line, done).map((p, i) =>
        p.key === undefined && p.bold !== true ? (
          p.words
        ) : (
          <Text key={`p${i}`} color={p.key === undefined ? P.text : P[p.key]} bold={p.bold === true}>
            {p.words}
          </Text>
        ),
      )}
    </Text>
  )
}

/**
 * A status word as a badge: bold, with a space on each side, on its own color
 * in the pane's dark, so it reads at one look on every surface.
 */
export function badge(ui: UI, words: string, ink: keyof Palette) {
  const { Text, P } = ui

  return <Text bold backgroundColor={P[ink]} color={P.chipText}>{` ${words} `}</Text>
}

/**
 * How each state reads: its word in UPPERCASE, on a badge of its own color.
 * Only a state that wants a look has an emoji, before its badge.
 */
const LOOK: Record<BoardState, { word: string; ink: keyof Palette; flag: string | null }> = {
  todo: { word: 'NOT STARTED', ink: 'gray', flag: null },
  starting: { word: 'STARTING', ink: 'starting', flag: null },
  pr: { word: 'PR OPEN', ink: 'pr', flag: null },
  review: { word: 'IN REVIEW', ink: 'review', flag: null },
  merged: { word: 'MERGED', ink: 'merged', flag: null },
  // The two endings: done waits on its repo's ship in the run's branch; shipped is in the base and released.
  done: { word: 'DONE', ink: 'merged', flag: null },
  shipped: { word: 'SHIPPED', ink: 'green', flag: null },
  blocked: { word: 'BLOCKED', ink: 'blocked', flag: '🚧' },
  held: { word: 'HELD', ink: 'amber', flag: '✋' },
  running: { word: 'LONG RUNNING', ink: 'amber', flag: '⏳' },
  quiet: { word: 'QUIET', ink: 'amber', flag: '💤' },
  slow: { word: 'SLOW', ink: 'amber', flag: '🐢' },
  // No one works on it, and Orchestrator owns a death: no look, no emoji.
  terminated: { word: 'TERMINATED', ink: 'gray', flag: null },
}

/** A ticket in progress: started, not done, and its worker's session not ended. */
const isInProgress = (r: BoardRow) => r.tone !== 'none' && r.tone !== 'done' && r.state !== 'terminated'

/**
 * The list's groups: the run's order under no line, or with `Done tickets
 * last` On a line each, in progress, terminated, to do, then done, each in
 * the run's order. A long to-do list never hides a terminated ticket.
 */
export function groupsOf(rows: BoardRow[], doneLast: boolean): { name: string | null; rows: BoardRow[] }[] {
  if (!doneLast) return [{ name: null, rows }]

  return [
    { name: 'In progress', rows: rows.filter(isInProgress) },
    { name: 'Terminated', rows: rows.filter(r => r.state === 'terminated') },
    { name: 'To do', rows: rows.filter(r => r.tone === 'none') },
    { name: 'Done', rows: rows.filter(r => r.tone === 'done') },
  ].filter(g => g.rows.length > 0)
}

/** A ticket's state, ` PR OPEN  · 46m` or `🚧  BLOCKED  · 12m`: the word on its badge, then its time. */
export function stateText(ui: UI, state: BoardState, status: string) {
  const { Text, P } = ui
  const look = LOOK[state]

  return (
    <Text>
      {look.flag !== null && `${look.flag} `}
      {badge(ui, look.word, look.ink)}
      {status !== '' && <Text color={P.text}>{` · ${status}`}</Text>}
    </Text>
  )
}

export type PaneView = {
  board: Board | null
  /** The epic of this tab's own run, once it had one, else '': with no board, that run ended. */
  ended: string
  tab: PaneTab
  focus: string
  setTab: (tab: PaneTab) => unknown
  setFocus: (id: string) => unknown
  /** The pane's own choice: done tickets listed last. */
  doneLast: boolean
  flipDoneLast: () => unknown
  /** The pane's own choice: its graphs as pictures, in a terminal. */
  pictures: boolean
  flipPictures: () => unknown
  /** The time of the last poll: the run clock on the Stats tab starts from it, and a blit moves it on each second. */
  now: number
  pick: (launchId: string) => unknown
  /** Brings the open tab of a ticket's worker to the front. */
  openTab: (id: string) => unknown
  /** The ticket whose PR is open on the GitHub tab, or ''. */
  ghFocus: string
  setGhFocus: (id: string) => unknown
  /** A change made from the settings as they are when it is written, so two quick presses both count. */
  set: (change: (s: OrchestratorSettings) => Partial<OrchestratorSettings>) => unknown
}

export const cut = (words: string, room: number) => (words.length > room ? `${words.slice(0, Math.max(room - 1, 1))}…` : words)

/** The fewest cells a title's rows get, however narrow the pane: past them, a row is wider than its room and the surface wraps it. */
export const TITLE_MIN = 8

/**
 * Words as rows of at most `room` cells, broken at spaces; a word longer than
 * a row is broken inside. Every word is kept: nothing is cut. A letter counts
 * as one cell, as `cut` counts it: a wide letter (CJK) takes two, so its row
 * can be wider than `room`, and the surface wraps that row again.
 */
export function wrapWords(words: string, room: number): string[] {
  const width = Math.max(room, 1)
  const rows: string[] = []
  let row = ''
  for (const word of words.split(/\s+/).filter(w => w !== '')) {
    let rest = word
    // A word too long for a row starts a row of its own, and fills rows until what is left fits.
    while (rest.length > width) {
      if (row !== '') rows.push(row)
      row = ''
      // Never split a surrogate pair: an emoji at the break goes whole to the next row.
      const at = width > 1 && /[\uD800-\uDBFF]/.test(rest.charAt(width - 1)) ? width - 1 : width
      rows.push(rest.slice(0, at))
      rest = rest.slice(at)
    }
    if (row === '') row = rest
    else if (row.length + 1 + rest.length <= width) row = `${row} ${rest}`
    else {
      rows.push(row)
      row = rest
    }
  }
  if (row !== '') rows.push(row)

  return rows
}

/**
 * A whole title beside a lead of `lead` cells (`[STARK-n]`, then a space). In
 * a terminal, its rows fit what the lead leaves of `room`, and each row after
 * the first starts `hang` cells in: under the first letter, unless the title
 * stands in a box of its own. Elsewhere a letter is not one cell, so the
 * surface wraps the title itself.
 */
export function hangingTitle(ui: UI, name: string, lead: number, room: number, hang = lead + 1): string {
  if (!ui.cells) return name

  return wrapWords(name, Math.max(room - lead - 1, TITLE_MIN)).join(`\n${' '.repeat(hang)}`)
}

/**
 * A ticket as `[STARK-n] Title`: the id in its own color, then the whole name
 * in the text's. A name wider than `room` cells goes on in more rows, each
 * under its first letter. A ticket no file names yet shows its id alone.
 */
export function ticketLabel(ui: UI, id: string, name: string, room: number, how: { bold?: boolean; dim?: boolean } = {}) {
  const { Text, P } = ui
  const tag = `[${id}]`

  return (
    <Text bold={how.bold}>
      <Text color={P.id}>{tag}</Text>
      {name !== '' && ' '}
      {name !== '' && <Text color={how.dim ? P.text : undefined}>{hangingTitle(ui, name, tag.length, room)}</Text>}
    </Text>
  )
}

/**
 * A row's name whose worker tab is open: the id is a button on the lavender,
 * as wide as `[id]`, which brings that tab to the front; the whole title
 * beside it opens the row, as a name does.
 */
function liveLabel(ui: UI, r: BoardRow, room: number, how: { bold: boolean; dim: boolean }, view: PaneView) {
  const { Box, Button, Text, P } = ui
  // A named ticket shows its whole name, its rows in the button beside the id's, so each starts under the first; only one no file names says `details`.
  const title = r.name === '' ? '' : hangingTitle(ui, r.name, `[${r.id}]`.length, room, 0)

  return (
    <Box columnGap={1}>
      <Button key={`tab-${r.id}`} plain onPress={() => view.openTab(r.id)}>
        <Text bold backgroundColor={P.chip} color={P.chipText}>{` ${r.id} `}</Text>
      </Button>
      {/* A ticket no file names yet still opens: its button says `details`. */}
      <Button key={`row-${r.id}`} plain onPress={() => view.setFocus(view.focus === r.id ? '' : r.id)}>
        {title === '' ? (
          <Text bold={how.bold} color={P.hint}>
            details
          </Text>
        ) : (
          <Text bold={how.bold} color={how.dim ? P.text : undefined}>
            {title}
          </Text>
        )}
      </Button>
    </Box>
  )
}

/**
 * A line over a group of a list: its name and count, then a rule to the pane's
 * edge. `spaced` adds an empty row above and below it, for a list with no gap.
 */
export function divider(ui: UI, w: number, name: string, count: number, spaced = false) {
  const { Box, Text, P } = ui
  const words = ` ${name} · ${count} `
  const rule = Math.max(w - 2 - words.length, 2)

  return (
    <Box key={`g${name}`} marginY={spaced ? 1 : 0}>
      <Text>
        <Text color={P.track}>{'──'}</Text>
        <Text bold>{` ${name}`}</Text>
        <Text color={P.hint}>{` · ${count} `}</Text>
        <Text color={P.track}>{'─'.repeat(rule)}</Text>
      </Text>
    </Box>
  )
}

/**
 * The length of one track segment at a width, leaving room for a status after
 * the track: 26 cells hold `⏳  LONG RUNNING  · 1h05m`, its badge's two spaces included.
 */
export const segFor = (w: number) => Math.max(2, Math.min(6, Math.floor((w - 2 - 5 - 2 - 26) / 4)))

/** The words over the stations, each cut to fit before the next. */
export function stationHeader(seg: number): string {
  const cells: string[] = Array.from({ length: STAGES.length * (seg + 1) }, () => ' ')
  STATION_LABELS.forEach((label, i) => [...label.slice(0, seg)].forEach((ch, k) => (cells[i * (seg + 1) + k] = ch)))

  return cells.join('').trimEnd()
}

/** A ticket's line: ● stations passed, ◉ the one it is at, ○ the ones to come. */
export function line(ui: UI, r: Pick<BoardRow, 'at' | 'tone'>, seg: number) {
  const { Text, P } = ui
  const color = toneOf(P, r.tone)

  return (
    <Text mono>
      {STAGES.map((_, i) => (
        <Text key={`s${i}`}>
          {i < r.at ? <Text color={color}>●</Text> : i === r.at ? <Text bold color={color}>◉</Text> : <Text color={P.track}>○</Text>}
          {i < STAGES.length - 1 &&
            (i < r.at ? <Text color={color}>{'━'.repeat(seg)}</Text> : <Text color={P.track}>{'┄'.repeat(seg)}</Text>)}
        </Text>
      ))}
    </Text>
  )
}

const CELL_INK: Record<Cell['kind'], keyof Palette> = {
  milestone: 'green',
  busy: 'text',
  fail: 'amber',
  running: 'hint',
  quiet: 'track',
  none: 'track',
}
const inkOf = (P: Palette, kind: Cell['kind']) => P[CELL_INK[kind]]

/** The legend's words for each mark; a blank cell has no mark to show. */
const MARKS: { kind: Cell['kind']; ch: string; words: string }[] = [
  { kind: 'milestone', ch: '◆', words: 'milestone' },
  { kind: 'busy', ch: '▃', words: 'tool calls per 5 min' },
  { kind: 'fail', ch: '✕', words: 'most calls failed' },
  { kind: 'running', ch: '─', words: 'one long call' },
  { kind: 'quiet', ch: '·', words: 'no calls' },
  { kind: 'none', ch: '', words: 'blank: no heartbeat' },
]

/** The marks that say something happened in the hour. */
const ACTIVE: ReadonlySet<Cell['kind']> = new Set(['milestone', 'busy', 'fail', 'running'])

/** The band draws a failed 5 minutes as a bar in red; the pane draws `✕`, so a failure never rests on its color alone. */
const markOf = (c: Cell) => (c.kind === 'fail' ? '✕' : c.ch)

/**
 * A ticket's last hour, as the band drew it: 12 cells of 5 minutes, oldest
 * first, then a legend of the marks it shows. Nothing when the hour holds
 * no milestone, call or long call: a closed ticket's leftover heartbeat
 * would draw only dots.
 */
export function hour(ui: UI, cells: Cell[]) {
  const { Box, Text, P } = ui
  if (!cells.some(c => ACTIVE.has(c.kind))) return null
  const kinds = new Set(cells.map(c => c.kind))

  return (
    <Box flexDirection="column" marginTop={1}>
      <Text mono>
        <Text color={P.hint}>{'Last hour  '}</Text>
        {cells.map((c, i) => (
          <Text key={`c${i}`} color={inkOf(P, c.kind)}>
            {markOf(c)}
          </Text>
        ))}
        <Text color={P.hint}>{'  now'}</Text>
      </Text>
      <Box flexWrap="wrap" columnGap={2}>
        {MARKS.filter(m => kinds.has(m.kind)).map(m => (
          <Text key={`m${m.kind}`}>
            {m.ch !== '' && <Text color={inkOf(P, m.kind)}>{`${m.ch} `}</Text>}
            <Text color={P.hint}>{m.words}</Text>
          </Text>
        ))}
      </Box>
    </Box>
  )
}

const STEP_LABEL = 'not started  '.length
const MIN_BAR = 20

/**
 * The tickets at each step, one bar a step on one scale: the full width is
 * all the run's tickets, so a bar grows as its step fills and never rescales.
 * The count comes before the bar, right-aligned in a column as wide as the
 * run's ticket count; the ones worth a look follow the bar. The scale leaves
 * room for the longest note the run can have, so a full bar keeps its note; a
 * pane too narrow for that gives the bar the whole line.
 */
function graph(ui: UI, w: number, rows: BoardRow[]) {
  const { Text, P } = ui
  const digits = String(rows.length).length
  const bare = w - STEP_LABEL - digits - 1
  const withNote = bare - ` · ${rows.length} worth a look`.length
  const room = Math.max(withNote >= MIN_BAR ? withNote : bare, 1)

  return stepCounts(rows).map(s => {
    const drawn = bar(s.count, rows.length, room)
    const ink = s.count === 0 ? P.hint : P.text
    // The box of tickets worth a look names each one, so a line without room for the whole note drops it, never cuts it.
    const left = bare - [...drawn].length
    const note = ` · ${s.looks} worth a look`
    const look = s.looks === 0 || note.length > left ? '' : note

    return (
      <Text key={`g${s.label}`} mono>
        <Text color={ink}>{`${s.label.padEnd(STEP_LABEL)}${String(s.count).padStart(digits)}`}</Text>
        {drawn !== '' && <Text color={toneOf(P, s.tone)}>{` ${drawn}`}</Text>}
        {look !== '' && <Text color={P.amber}>{look}</Text>}
      </Text>
    )
  })
}

/** A column of axis labels beside a picture: `labels[i]` on the picture's row `i`, right-aligned. */
function axis(ui: UI, rows: number, labels: Record<number, string>) {
  const { Box, Text, P } = ui
  const width = Math.max(...Object.values(labels).map(l => l.length))

  return (
    <Box flexDirection="column" width={width} flexShrink={0}>
      {Array.from({ length: rows }, (_, r) => (
        <Text key={`y${r}`} color={P.hint}>
          {(labels[r] ?? '').padStart(width)}
        </Text>
      ))}
    </Box>
  )
}

/** The words under a picture's ends and middle, as wide as the picture, after `indent` cells. */
export function under(ui: UI, indent: number, columns: number, words: readonly string[]) {
  const { Box, Text, P } = ui

  return (
    <Box paddingLeft={indent} width={indent + columns} justifyContent="space-between">
      {words.map((word, i) => (
        <Text key={`x${i}`} color={P.hint}>
          {word}
        </Text>
      ))}
    </Box>
  )
}

/** One entry of a picture's legend: its mark in the mark's color, then its words. */
export function keyOf(ui: UI, ink: string, mark: string, words: string) {
  const { Text, P } = ui

  return (
    <Text key={`k${words}`}>
      <Text color={ink}>{`${mark} `}</Text>
      <Text color={P.text}>{words}</Text>
    </Text>
  )
}

/**
 * The Overview's graph as pictures: the tickets at each step as one bar, with
 * each step's count in words under it, then the tickets done over the run.
 */
function progress(ui: UI, w: number, board: Board) {
  const { Box, Text, P } = ui
  const steps = stepCounts(board.rows)
  const total = board.rows.length
  const digits = String(total).length
  const burn = burnUp(P, wideFor(w) - digits - 1, board)

  return (
    <Box flexDirection="column" gap={1}>
      <Box flexDirection="column">
        {picture(ui, 'steps', stepsPicture(P, wideFor(w), steps))}
        <Box columnGap={2} flexWrap="wrap">
          {steps.map((s, i) =>
            s.count === 0 ? null : (
              <Text key={`s${s.label}`}>
                <Text color={P[STEP_INK[i] ?? 'gray']}>■ </Text>
                <Text color={P.text}>{`${s.label} ${s.count}`}</Text>
                {s.looks > 0 && <Text color={P.amber}>{` · ${s.looks} worth a look`}</Text>}
              </Text>
            ),
          )}
        </Box>
      </Box>
      {burn !== null && (
        <Box flexDirection="column">
          <Text bold>📈 Tickets done over the run</Text>
          <Box columnGap={2} flexWrap="wrap">
            {keyOf(ui, P.green, '━', `${board.done} done`)}
            {keyOf(ui, P.blue, '━', 'started')}
            {keyOf(ui, P.hint, '┄', `all ${total} tickets`)}
          </Box>
          <Box columnGap={1}>
            {axis(ui, BURN_ROWS, {
              0: String(total),
              ...(total % 2 === 0 ? { [(BURN_ROWS - 1) / 2]: String(total / 2) } : {}),
              [BURN_ROWS - 1]: '0',
            })}
            {picture(ui, 'burn', burn)}
          </Box>
          {under(ui, digits + 1, burn.columns, [sinceOf(burn.start, board.readAt), 'now'])}
        </Box>
      )}
    </Box>
  )
}

/** A ticket's last hour as a picture with an axis: the calls of each minute. `indent` is the cells its box stands in from the pane's edge. */
export function hourChart(ui: UI, w: number, r: Pick<BoardRow, 'id' | 'hour' | 'cells'>, max: number, indent = 2) {
  const { Box, Text, P } = ui
  if (r.hour === null) return null
  const digits = String(max).length
  const columns = wideFor(w) - indent - digits - 1
  // As the burn-up's axis: the half has a name only when it is a whole count, so no label is wider than the scale's.
  const half = max % 2 === 0 ? { [(HOUR_ROWS - 1) / 2]: String(max / 2) } : {}
  const ends = ['60m ago', 'now'] as const

  return (
    <Box flexDirection="column" marginTop={1}>
      <Text color={P.hint}>Last hour, calls a minute</Text>
      <Box columnGap={1}>
        {axis(ui, HOUR_ROWS, { 0: String(max), ...half, [HOUR_ROWS - 1]: '0' })}
        {picture(ui, `hc${r.id}`, hourPicture(P, columns, HOUR_ROWS, r.hour, max, hourAlt(r.cells)))}
      </Box>
      {/* Both ends take the same cells, so the middle's words stand under the middle of the picture. */}
      {under(ui, digits + 1, columns, [ends[0], '30m ago', ends[1].padStart(ends[0].length)])}
    </Box>
  )
}

/** What each mark of an hour's picture says. */
export function hourKey(ui: UI) {
  const { Box, Text, P } = ui

  return (
    <Box columnGap={2} flexWrap="wrap" marginTop={1}>
      <Text color={P.hint}>Last hour:</Text>
      {keyOf(ui, P.blue, '█', 'calls a minute')}
      {keyOf(ui, P.blocked, '█', 'failed')}
      {keyOf(ui, P.green, '●', 'milestone')}
      {keyOf(ui, P.amber, '┄', 'one long call')}
    </Box>
  )
}

/** An hour's words for a terminal with no pictures: the 12 cells the pane draws as text. */
const hourAlt = (cells: readonly Cell[]) => `Last hour  ${cells.map(markOf).join('')}  now`

/** The columns a card takes from its pane for its frame and its padding. */
export const CARD_COLUMNS = 5

/** The two questions each pane's Overview opens on, on every surface. */
export const ASK_WORK = 'What are we working on?'
export const ASK_NOW = 'What is happening now?'

/** A question of the card: bold and underlined in the text's own color, so it stands apart from its answer and from the dim lines. */
export function askHead(ui: UI, words: string) {
  const { Text } = ui

  return (
    <Text bold underline>
      {words}
    </Text>
  )
}

/**
 * The frame of the card of the two questions. With `Svg`, it has the room of
 * the desktop's other cards. A text Overview gives it a cell of padding a
 * side and no empty row at its top or bottom, so the card keeps the pane's
 * rows; one empty row parts the two questions.
 */
export const askFrame = (ui: UI) =>
  ({
    flexDirection: 'column',
    borderStyle: 'round',
    borderColor: ui.P.track,
    paddingX: ui.Svg === undefined ? 1 : 2,
    paddingY: ui.Svg === undefined ? 0 : 1,
    gap: 1,
  }) as const

/**
 * The card the Orchestrator pane's Overview opens on, on every surface: what the run
 * works on, and what happens now, each with a short answer in sentences.
 */
function runCard(ui: UI, board: Board) {
  const { Box, Text, P } = ui
  const sum = summaryOf(board)

  return (
    <Box {...askFrame(ui)}>
      <Box flexDirection="column">
        <Box justifyContent="space-between" columnGap={1}>
          {askHead(ui, ASK_WORK)}
          {badge(ui, board.isOwn ? '● this run' : '● live', 'green')}
        </Box>
        <Text bold>{sum.work}</Text>
        <Text color={P.hint}>{`${sum.where}${board.started === null ? '' : ` · started ${startedWords(board.started, board.readAt)}`}`}</Text>
      </Box>
      <Box flexDirection="column">
        {askHead(ui, ASK_NOW)}
        <Text bold>{sum.status}</Text>
        {sum.looks !== null && <Text color={P.amber}>{sum.looks}</Text>}
        {sum.latest !== null && <Text color={P.hint}>{sum.latest}</Text>}
      </Box>
    </Box>
  )
}

/** The key of the rows' last hours on a surface with `Svg`, in the inks their strips draw with. */
export const HOUR_KEYS: readonly Key[] = [
  { ink: 'bar', words: 'calls a minute', mark: 'bar' },
  { ink: 'blocked', words: 'failed', mark: 'bar' },
  { ink: 'done', words: 'milestone' },
  { ink: 'amber', words: 'one long call', mark: 'dash' },
]

/**
 * A state as a pill: its word on the ink its metro line draws in, a flag
 * before it when it wants a look, its time after. The pill is a picture, so
 * its color is the line's, never a theme key's.
 */
export function statePill(ui: UI, Svg: NonNullable<UI['Svg']>, id: string, state: BoardState, status: string) {
  const { Box, Text, P } = ui
  const look = LOOK[state]
  const pill = pillSvg(state, look.word)

  return (
    <Box columnGap={1} flexShrink={0} alignItems="center">
      {look.flag !== null && <Text>{look.flag}</Text>}
      <Svg key={`pill-${id}`} source={pill.source} alt={pill.alt} />
      {status !== '' && <Text color={P.hint}>{status}</Text>}
    </Box>
  )
}

/**
 * The Overview on a surface with an `Svg` element (the desktop app, VS Code,
 * mobile): the run's ring and counts and its burn-up in one card, the tickets
 * worth a look, then each group of tickets in a card of its own. A ticket in
 * progress draws its metro line with each station's name, and its last hour
 * beside it; a ticket done or not started is one line. Every row a person
 * selects stays a Button. Each picture is drawn as wide as its card holds.
 */
function deskOverview(ui: UI, Svg: NonNullable<UI['Svg']>, w: number, board: Board, view: PaneView) {
  const { Box, Button, Text, P } = ui
  const rows = board.rows
  const scale = hourScale(rows)
  const looks = rows.filter(r => r.attention !== null)
  // A terminated ticket draws as one in progress does: its line shows the station it stopped at.
  const isActive = (r: BoardRow) => r.tone !== 'none' && r.tone !== 'done'
  const groups = groupsOf(rows, view.doneLast)
  const steps = stepCounts(rows)
  // A card's frame and its padding of two columns a side take the room of about five columns.
  const wide = wideOf(w - CARD_COLUMNS)
  const run = runSvg(steps, board, wide)
  const burn = burnSvg(board, wide)
  // In a column, the surface fits a picture to the card's width; drawn that wide, it keeps the size of its words.
  const pic = (key: string, p: { source: string; alt: string }) => (
    <Box flexDirection="column">
      <Svg key={key} source={p.source} alt={p.alt} />
    </Box>
  )
  const others = [...board.others].sort((a, b) => a.launchId.localeCompare(b.launchId))
  const next = others.find(o => o.launchId.localeCompare(board.launchId) > 0) ?? others[0]
  const hasStrip = (r: BoardRow) => isActive(r) && hasHour(r.hour)
  const card = { flexDirection: 'column', borderStyle: 'round', borderColor: P.track, paddingX: 2, paddingY: 1 } as const

  // A native button draws its own label, never a Text's colors: an id whose worker tab is open is a framed button.
  const idOf = (r: BoardRow) =>
    r.tab !== null ? (
      <Button key={`tab-${r.id}`} onPress={() => view.openTab(r.id)}>
        <Text>{r.id}</Text>
      </Button>
    ) : (
      <Text color={P.id}>{`[${r.id}]`}</Text>
    )
  const nameOf = (r: BoardRow, isOpen: boolean, dim: boolean) => (
    <Button key={`row-${r.id}`} plain onPress={() => view.setFocus(isOpen ? '' : r.id)}>
      <Text bold={isOpen || !dim} color={dim ? P.text : undefined}>
        {r.name === '' ? 'details' : r.name}
      </Text>
    </Button>
  )

  const ticket = (r: BoardRow) => {
    const isOpen = view.focus === r.id
    if (!isActive(r) && !isOpen) {
      // A ticket done or not started: one line, a check or a ring before it.
      return (
        <Box key={`r${r.id}`} justifyContent="space-between" columnGap={2}>
          <Box columnGap={1}>
            <Text color={r.tone === 'done' ? P.green : P.track}>{r.tone === 'done' ? '✓' : '○'}</Text>
            {idOf(r)}
            {nameOf(r, isOpen, true)}
          </Box>
          <Box flexShrink={0}>{badge(ui, LOOK[r.state].word.toLowerCase(), LOOK[r.state].ink)}</Box>
        </Box>
      )
    }

    return (
      <Box key={`r${r.id}`} flexDirection="column">
        <Box justifyContent="space-between" columnGap={2}>
          <Box columnGap={1}>
            {idOf(r)}
            {nameOf(r, isOpen, false)}
          </Box>
          {statePill(ui, Svg, r.id, r.state, r.status)}
        </Box>
        <Box flexDirection="column" marginTop={1}>
          {pic(`tk${r.id}`, rowSvg(r, isOpen || !hasHour(r.hour) ? null : r.hour, scale, wide))}
        </Box>
        {isOpen && (
          <Box flexDirection="column" paddingLeft={2} marginTop={1}>
            {r.detail.map((words, i) => detailLine(ui, words, `d${i}`, r.tone === 'done'))}
            {hasHour(r.hour) && (
              <Box flexDirection="column" marginTop={1}>
                <Text color={P.hint}>Last hour, calls a minute</Text>
                {pic(`hc${r.id}`, hourSvg(r.hour, scale, Math.round(wide - 2 * COLUMN)))}
              </Box>
            )}
          </Box>
        )}
      </Box>
    )
  }

  return (
    <Box flexDirection="column" gap={1}>
      {/* The pane opens on two questions and a short answer to each: what the run works on, and what happens now. */}
      {runCard(ui, board)}

      <Box {...card} gap={1}>
        {pic('run', run)}
        {burn !== null && (
          <Box flexDirection="column" marginTop={1}>
            <Text bold>Tickets done over the run</Text>
            {pic('burn', burn)}
          </Box>
        )}
      </Box>

      {looks.length === 0 ? (
        <Text color={P.green}>🌿 Nothing needs you right now.</Text>
      ) : (
        <Box flexDirection="column" borderStyle="round" borderColor={P.amber} paddingX={2} paddingY={1}>
          <Text bold color={P.amber}>
            {looks.length === 1 ? '🙋 1 ticket is worth a look' : `🙋 ${looks.length} tickets are worth a look`}
          </Text>
          {looks.map(r => (
            <Box key={`a${r.id}`} flexDirection="column" marginTop={1}>
              {ticketLabel(ui, r.id, r.name, w - 4)}
              <Text color={P.text}>{r.attention}</Text>
            </Box>
          ))}
        </Box>
      )}

      {groups.map(g => (
        <Box key={`g${g.name ?? 'all'}`} flexDirection="column" marginTop={1}>
          <Box columnGap={1}>
            <Text bold>{g.name ?? 'Tickets'}</Text>
            <Text color={P.hint}>{String(g.rows.length)}</Text>
          </Box>
          {/* A group is one card; the key of the strips ends the card that draws one. */}
          <Box {...card} gap={1}>
            {g.rows.map(ticket)}
            {g.rows.some(hasStrip) && pic(`hourKey${g.name ?? ''}`, keySvg('Last hour:', HOUR_KEYS, wide))}
          </Box>
        </Box>
      ))}
      {view.focus === '' && (
        <Text color={P.hint}>
          {rows.some(r => r.tab !== null) ? "Select a name to see more, or an id's button to go to its tab." : 'Select a name to see more.'}
        </Text>
      )}

      {next !== undefined && (
        <Box columnGap={1}>
          <Text color={P.hint}>{`Also running: ${board.others.map(o => o.epic).join(', ')}.`}</Text>
          <Button key="switch" plain hotkey="r" onPress={() => view.pick(next.launchId)}>
            <Text color={P.text}>{`show ${next.epic}`}</Text>
          </Button>
        </Box>
      )}
      <Text color={P.hint}>{`Read from ~/.cache/stark-factory at ${clockOf(board.readAt)}.`}</Text>
    </Box>
  )
}

function overview(ui: UI, w: number, board: Board, view: PaneView) {
  if (ui.Svg !== undefined) return deskOverview(ui, ui.Svg, w, board, view)
  const { Box, Button, Text, P } = ui
  const rows = board.rows
  const pics = ui.Image !== undefined
  // One scale for every row's hour, so two rows compare.
  const scale = pics ? hourScale(rows) : 0
  /** A row in progress with an hour to show draws it as a strip under its line. */
  const hasStrip = (r: BoardRow) => pics && r.tone !== 'done' && r.tone !== 'none' && hasHour(r.hour)
  const looks = rows.filter(r => r.attention !== null)
  const groups = groupsOf(rows, view.doneLast)
  const seg = segFor(w)
  // `r` steps through the other runs by launch id, so with three or more each one is reached.
  const others = [...board.others].sort((a, b) => a.launchId.localeCompare(b.launchId))
  const next = others.find(o => o.launchId.localeCompare(board.launchId) > 0) ?? others[0]

  return (
    <Box flexDirection="column" gap={1}>
      {/* The card's answers say the run's name, start and counts, so no line above the graph says them again. */}
      {runCard(ui, board)}

      <Box flexDirection="column">{pics ? progress(ui, w, board) : graph(ui, w, rows)}</Box>

      {looks.length === 0 ? (
        <Text color={P.green}>🌿 Nothing needs you right now.</Text>
      ) : (
        <Box flexDirection="column" borderStyle="round" borderColor={P.amber} paddingX={1}>
          {/* The card above says how many; the box names each one and why. */}
          <Text bold color={P.amber}>
            🙋 Worth a look
          </Text>
          {looks.map(r => (
            <Box key={`a${r.id}`} flexDirection="column" marginTop={1}>
              {ticketLabel(ui, r.id, r.name, w - 4)}
              <Text color={P.text}>{r.attention}</Text>
            </Box>
          ))}
        </Box>
      )}

      <Box flexDirection="column">
        <Text bold>🚇 Where each ticket is</Text>
        <Text mono color={P.hint}>{`  ${stationHeader(seg)}`}</Text>
        {groups.flatMap(g => [
          ...(g.name === null ? [] : [divider(ui, w, g.name, g.rows.length, true)]),
          ...g.rows.map((r, ri) => {
          const isOpen = view.focus === r.id
          const isQuiet = r.tone === 'done' || r.tone === 'none'
          // The next group's line, or the list's gap below, already leaves an empty row: an open last row adds none.
          const isLast = ri === g.rows.length - 1

          return (
            <Box key={`r${r.id}`} flexDirection="column">
              {r.tab !== null ? (
                liveLabel(ui, r, w - 1, { bold: isOpen, dim: isQuiet }, view)
              ) : (
                <Button key={`row-${r.id}`} plain onPress={() => view.setFocus(isOpen ? '' : r.id)}>
                  {ticketLabel(ui, r.id, r.name, w - 1, { bold: isOpen, dim: isQuiet })}
                </Button>
              )}
              {pics ? (
                // The picture has a cell of room at each end, so its stations stand where the text's do.
                <Box columnGap={1} paddingLeft={1}>
                  <Box flexShrink={0}>
                    {picture(ui, `tk${r.id}`, trackPicture(P, seg, r, r.state === 'blocked' ? P.blocked : toneOf(P, r.tone)))}
                  </Box>
                  {stateText(ui, r.state, r.status)}
                </Box>
              ) : (
                <Box columnGap={2} paddingLeft={2}>
                  <Box flexShrink={0}>{line(ui, r, seg)}</Box>
                  {stateText(ui, r.state, r.status)}
                </Box>
              )}
              {!isOpen && hasStrip(r) && r.hour !== null && (
                <Box paddingLeft={2}>{picture(ui, `hr${r.id}`, hourPicture(P, wideFor(w) - 2, 2, r.hour, scale, hourAlt(r.cells)))}</Box>
              )}
              {isOpen && (
                <Box flexDirection="column" paddingLeft={2} marginBottom={isLast ? 0 : 1}>
                  {r.detail.map((words, i) => detailLine(ui, words, `d${i}`, r.tone === 'done'))}
                  {pics && hasHour(r.hour) ? hourChart(ui, w, r, scale) : hour(ui, r.cells)}
                </Box>
              )}
            </Box>
          )
          }),
        ])}
        {rows.some(r => hasStrip(r) || (pics && view.focus === r.id && hasHour(r.hour))) && hourKey(ui)}
        {view.focus === '' && (
          <Text color={P.hint}>
            {rows.some(r => r.tab !== null)
              ? 'Select a name to see more, or a highlighted id to go to its tab.'
              : 'Select a name to see more.'}
          </Text>
        )}
      </Box>

      {next !== undefined && (
        <Box columnGap={1}>
          <Text color={P.hint}>{`Also running: ${board.others.map(o => o.epic).join(', ')}.`}</Text>
          <Button key="switch" plain hotkey="r" onPress={() => view.pick(next.launchId)}>
            <Text color={P.text}>{`show ${next.epic}`}</Text>
          </Button>
        </Box>
      )}
      <Text color={P.hint}>{`Read from ~/.cache/stark-factory at ${clockOf(board.readAt)}.`}</Text>
    </Box>
  )
}

// A setting's value draws in a frame, so it reads as a control: a native button
// on the desktop, `[ ● On ]` in the terminal.

/** A setting's on and off value, which a press, or its `hotkey`, flips. */
export const toggle = (ui: UI, key: string, on: boolean, onPress: () => unknown, hotkey?: string) => {
  const { Button, Text, P } = ui

  return (
    <Button key={`set-${key}`} hotkey={hotkey} onPress={onPress}>
      {on ? <Text color={P.green}>● On</Text> : <Text color={P.gray}>○ Off</Text>}
    </Button>
  )
}

/** A setting's value as words, which a press changes. */
export const choice = (ui: UI, key: string, words: string, onPress: () => unknown) => {
  const { Button, Text, P } = ui

  return (
    <Button key={`set-${key}`} onPress={onPress}>
      <Text color={P.blue}>{words}</Text>
    </Button>
  )
}

/** One setting: its label and control on a line, and what it does below. */
export const settingRow = (ui: UI, w: number, label: string, control: ReturnType<typeof toggle>, about: string) => {
  const { Box, Text, P } = ui

  return (
    <Box flexDirection="column">
      <Box justifyContent="space-between" width={w} columnGap={1}>
        <Text>{label}</Text>
        {control}
      </Box>
      {/* A wrapped line keeps the indent. */}
      <Box paddingLeft={3}>
        <Text color={P.text}>{about}</Text>
      </Box>
    </Box>
  )
}

/** Each tab's hotkey and label. */
const TABS: Record<PaneTab, readonly [string, string]> = {
  overview: ['o', 'Overview'],
  log: ['l', 'Log'],
  stats: ['t', 'Stats'],
  github: ['g', 'GitHub'],
  settings: ['s', 'Settings'],
}

/** The ticket pane's tabs; the Orchestrator pane adds GitHub between Stats and Settings. */
export const TICKET_TABS: readonly PaneTab[] = ['overview', 'log', 'stats', 'settings']

/** The pane's tabs `ids`, in that order, each with its hotkey; `labels` renames a tab on this pane. */
export function tabBar(
  ui: UI,
  tab: PaneTab,
  setTab: (tab: PaneTab) => unknown,
  ids: readonly PaneTab[] = TICKET_TABS,
  labels: Partial<Record<PaneTab, string>> = {},
) {
  const { Box, Button, Text, P, Probe } = ui
  const tabs = ids.map(id => [id, TABS[id][0], labels[id] ?? TABS[id][1]] as const)
  const probe = probePicture()

  return (
    <Box columnGap={3}>
      {tabs.map(([id, hotkey, label]) => (
        <Button key={`tab-${id}`} plain hotkey={hotkey} onPress={() => setTab(id)}>
          {tab === id ? (
            <Text bold underline>
              {label}
            </Text>
          ) : (
            <Text color={P.text}>{label}</Text>
          )}
        </Button>
      ))}
      {Probe !== undefined && <Probe key={PROBE_KEY} source={{ png: probe.png }} columns={probe.columns} rows={probe.rows} alt={probe.alt} />}
    </Box>
  )
}

/**
 * A Log tab: the big steps, newest first, each after its local time. In the
 * Orchestrator pane each step names whose it is (`Orchestrator`, or a ticket's name) on a line
 * above its words. `empty` says who writes the steps, and `files` names the
 * files that hold every step, the older ones the tab leaves out included;
 * null once those files are gone (an ended Supervisor run's kept board).
 * `whose` names the two lines of the steps' picture: the run's own steps, and the others'.
 * `until` is the word under the picture's right end: `now`, or when an ended run's kept board stopped.
 */
export function logTab(
  ui: UI,
  w: number,
  log: LogView,
  empty: string,
  files: string | null,
  now?: number,
  whose: readonly [string, string] = ["Orchestrator's steps", "the tickets' steps"],
  until = 'now',
) {
  const { Box, Text, P } = ui
  const steps = log.days.reduce((n, d) => n + d.entries.length, 0)
  // With pictures and the time, the steps shown draw over the run on one line: Orchestrator's above, the tickets' below.
  const strip =
    ui.Image === undefined || now === undefined
      ? null
      : logPicture(
          P,
          wideFor(w),
          log.days.flatMap(d => d.entries),
          now,
        )

  return (
    <Box flexDirection="column" gap={1}>
      <Box flexDirection="column">
        <Text bold>📜 What got done</Text>
        <Text color={P.text}>
          {steps === 0 ? empty : 'The big steps, newest first, each told in plain words by whoever did it.'}
        </Text>
      </Box>
      {strip !== null && now !== undefined && (
        <Box flexDirection="column">
          {picture(ui, 'log', strip)}
          {under(ui, 0, strip.columns, [sinceOf(strip.start, now), until])}
          {strip.isSplit && (
            <Box columnGap={2}>
              {keyOf(ui, P.blue, '●', whose[0])}
              {keyOf(ui, P.id, '●', whose[1])}
            </Box>
          )}
        </Box>
      )}
      {log.days.map((day, d) => (
        <Box key={`day${d}`} flexDirection="column">
          {day.label !== null && <Text bold>{day.label}</Text>}
          {day.entries.map((s, i) => (
            <Box key={`s${d}-${i}`} columnGap={2}>
              <Box flexShrink={0}>
                {/* Digits of one width, so each step's words start in one column. */}
                <Text tabular color={P.hint}>
                  {s.clock}
                </Text>
              </Box>
              <Box flexDirection="column">
                {s.id !== null
                  ? ticketLabel(ui, s.id, s.who ?? '', w - 7, { dim: true })
                  : s.who !== null && <Text color={s.isRun ? P.blue : P.text}>{cut(s.who, w - 7)}</Text>}
                <Text>{s.text}</Text>
              </Box>
            </Box>
          ))}
        </Box>
      ))}
      {log.older > 0 && (
        <Text color={P.hint}>
          {`${log.older === 1 ? '1 older step is' : `${log.older} older steps are`} not shown.${files === null ? '' : ` Every step is in ${files}.`}`}
        </Text>
      )}
    </Box>
  )
}

// A Stats tab: a table of counts, one column in the ticket pane and two in
// the Orchestrator pane (Orchestrator's own, and the whole run's), then the tools with the most
// calls and each session's model and effort. The model is stats.ts's.

const STAT_LABEL = 'from other sessions  '.length
const STAT_GAP = 2

/** When the counts began: `12:03`, or `Thu 29 Oct 12:03` on an earlier day. */
export const sinceOf = (since: number, now: number) => {
  const day = dayOf(since, now)

  return day === 'Today' ? clockOf(since) : `${day} ${clockOf(since)}`
}

/** When a run started and how long ago: `12:03, 2h10m ago`, or `Sat 31 Oct 12:03, 26h05m ago` on an earlier day. Never a forecast. */
export const startedWords = (started: number, now: number) => `${sinceOf(started, now)}, ${dur(now - started)} ago`

/** The started tickets that wrote no stats, named by id. */
function missingLine(ui: UI, w: number, missing: readonly string[]) {
  const { Box, Text, P } = ui

  return (
    <Box flexDirection="column">
      <Text color={P.hint}>
        {`${missing.length === 1 ? 'One ticket has' : `${missing.length} tickets have`} no stats: a Codex worker, a session without the mod, or no worker in this run.`}
      </Text>
      <Box flexWrap="wrap" columnGap={1} paddingLeft={2}>
        {missing.map(id => (
          <Box key={`x${id}`}>{ticketLabel(ui, id, '', w)}</Box>
        ))}
      </Box>
    </Box>
  )
}

/**
 * A Stats tab. `who` says whose counts these are, `empty` what to read before
 * any stats file exists, and `now` dates when the counts began. `after` draws
 * below the table, above the most used tools.
 */
export function statsTab(
  ui: UI,
  w: number,
  view: StatsView,
  now: number,
  words: { title: string; who: string; empty: string; before?: ReturnType<typeof divider> | null; after?: ReturnType<typeof divider> | null },
) {
  const { Box, Text, P } = ui
  if (view.since === null && view.sessions.length === 0) {
    return (
      <Box flexDirection="column" gap={1}>
        <Text bold>{`📊 ${words.title}`}</Text>
        <Text color={P.text}>{words.empty}</Text>
        {view.missing.length > 0 && missingLine(ui, w, view.missing)}
      </Box>
    )
  }
  // Each column is as wide as its head or its widest value; the values right-align in it.
  const cols = Math.max(view.columns.length, 1)
  const widths = Array.from({ length: cols }, (_, i) =>
    Math.max(view.columns[i]?.length ?? 0, ...view.groups.flatMap(g => g.rows.map(r => r.values[i]?.length ?? 0))),
  )
  const cells = (values: readonly string[]) => values.map((v, i) => v.padStart((widths[i] ?? 0) + STAT_GAP)).join('')

  return (
    <Box flexDirection="column" gap={1}>
      <Box flexDirection="column">
        <Text bold>{`📊 ${words.title}`}</Text>
        <Text color={P.text}>
          {`${words.who}${view.since === null ? '' : ` Counted since ${sinceOf(view.since, now)}.`}`}
        </Text>
      </Box>

      {words.before ?? null}

      <Box flexDirection="column">
        {view.columns.length > 0 && (
          <Text mono bold>
            {`${''.padEnd(STAT_LABEL)}${cells(view.columns)}`}
          </Text>
        )}
        {view.groups.map(g => (
          <Box key={`g${g.title}`} flexDirection="column">
            <Text bold>{g.title}</Text>
            {g.rows.map(r => (
              <Text key={`r${g.title}${r.label}`} mono>
                <Text color={P.text}>{`  ${r.label}`.padEnd(STAT_LABEL)}</Text>
                <Text>{cells(r.values)}</Text>
              </Text>
            ))}
          </Box>
        ))}
      </Box>

      {words.after ?? null}

      {view.tools.length > 0 && (
        <Box flexDirection="column">
          <Text bold>{view.columns.length > 0 ? 'Most used tools, whole run' : 'Most used tools'}</Text>
          {view.tools.map(t => {
            // A long name (an MCP tool's) pushes its count right rather than lose its end too soon.
            const name = `  ${cut(t.name, Math.max(STAT_LABEL - 4, w - 28))}`

            return (
              <Text key={`t${t.name}`} mono>
                <Text color={P.text}>{name.padEnd(Math.max(STAT_LABEL, name.length + STAT_GAP))}</Text>
                <Text>{counted(t.calls, 'call')}</Text>
                {t.fails > 0 && <Text color={P.amber}>{` · ${grouped(t.fails)} failed`}</Text>}
              </Text>
            )
          })}
        </Box>
      )}

      <Box flexDirection="column">
        <Text bold>Model and effort</Text>
        {view.sessions.map(s => (
          // `who` repeats on the Supervisor pane (`1 worker` for each pair of model and effort): its words keep the key apart.
          <Box key={`s${s.id ?? `${s.who ?? 'own'} ${s.words}`}`} columnGap={1} paddingLeft={2}>
            {s.id === null ? (
              <Text color={P.blue}>{s.who ?? (view.columns.length > 0 ? 'Orchestrator' : 'This session')}</Text>
            ) : (
              ticketLabel(ui, s.id, '', w)
            )}
            <Text color={P.text}>{s.words}</Text>
          </Box>
        ))}
        {view.models.map(m => (
          <Text key={`m${m.id}`} color={P.hint}>
            {`  ${m.id}: ${counted(m.requests, 'request')}, ${short(m.output)} output tokens`}
          </Text>
        ))}
      </Box>

      {view.missing.length > 0 && missingLine(ui, w, view.missing)}
    </Box>
  )
}

/**
 * The Stats tab's share bars: for each count, each session's part of the
 * run's whole as one bar, Orchestrator's part first in gray, then the tickets' largest
 * first; the parts past SHARE_PARTS are one, `others`. On the Supervisor pane
 * a part is an epic's, and the gray one is Supervisor's: `how` names both.
 */
export function shares(ui: UI, w: number, list: readonly StatShare[], how: { by: string; own: string } = { by: 'session', own: 'Orchestrator' }) {
  const { Box, Text, P } = ui
  if (list.length === 0) return null

  return (
    <Box flexDirection="column" gap={1}>
      {list.map(share => {
        const total = share.parts.reduce((n, p) => n + p.value, 0)
        const orchestrator = share.parts.filter(p => p.id === null)
        const tickets = share.parts.filter(p => p.id !== null).sort((a, b) => b.value - a.value)
        const named = tickets.slice(0, SHARE_PARTS)
        const rest = tickets.slice(SHARE_PARTS).reduce((n, p) => n + p.value, 0)
        const parts = [
          ...orchestrator.map(p => ({ ...p, ink: P.gray })),
          ...named.map((p, i) => ({ ...p, ink: P[SHARE_INK[i % SHARE_INK.length] ?? 'gray'] })),
          ...(rest > 0 ? [{ id: 'others', value: rest, ink: P.track }] : []),
        ]
        const percent = (v: number) => `${Math.round((v / total) * 100)}%`
        // Off the terminal, the bar and its key are one picture, so each key takes its part's own ink.
        if (ui.Svg !== undefined) {
          const drawn = shareSvg(
            [
              ...orchestrator.map(p => ({ words: how.own, value: p.value, ink: 'todo' as const })),
              ...named.map((p, i) => ({ words: `[${p.id}]`, value: p.value, ink: SHARE_INKS[i % SHARE_INKS.length] ?? 'bar' })),
              ...(rest > 0 ? [{ words: 'others', value: rest, ink: 'bar' as const }] : []),
            ],
            wideOf(w),
          )

          return (
            <Box key={`sh${share.title}`} flexDirection="column">
              <Text bold>{`${share.title}, by ${how.by}`}</Text>
              <ui.Svg source={drawn.source} alt={drawn.alt} />
            </Box>
          )
        }

        return (
          <Box key={`sh${share.title}`} flexDirection="column">
            <Text bold>{`${share.title}, by ${how.by}`}</Text>
            {picture(
              ui,
              `sh${share.title}`,
              sharePicture(
                wideFor(w),
                parts.map(p => p.value),
                parts.map(p => p.ink),
                parts.map(p => `${p.id ?? how.own} ${percent(p.value)}`).join(' · '),
              ),
            )}
            <Box columnGap={2} flexWrap="wrap">
              {parts.map(p => (
                <Text key={`p${p.id ?? 'orchestrator'}`}>
                  <Text color={p.ink}>■ </Text>
                  {p.id === null || p.id === 'others' ? <Text color={P.text}>{p.id ?? how.own}</Text> : <Text color={P.id}>{`[${p.id}]`}</Text>}
                  <Text color={P.text}>{` ${percent(p.value)}`}</Text>
                </Text>
              ))}
            </Box>
          </Box>
        )
      })}
    </Box>
  )
}

/**
 * The Stats tab's clock: the time since the run, or the ticket, started, in
 * seven-segment digits. The pane draws it as of the last poll, and the poll swaps its
 * picture each second (register.tsx), with no redraw of the pane.
 */
function runClock(ui: UI, what: 'run' | 'ticket', started: number, now: number) {
  const { Box, Text, P } = ui
  // Off the terminal the clock is an SVG that counts by itself, in a row so it keeps its own size.
  const drawn = ui.Svg === undefined ? null : clockSvg(now - started)

  return (
    <Box flexDirection="column">
      <Text bold>{what === 'run' ? '⏱ Run time' : '⏱ Ticket time'}</Text>
      {drawn !== null && ui.Svg !== undefined ? (
        <Box>
          <ui.Svg source={drawn.source} alt={drawn.alt} />
        </Box>
      ) : (
        picture(ui, CLOCK_KEY, clockPicture(now - started))
      )}
      <Text color={P.hint}>{`Hours, minutes and seconds since the ${what} started, ${sinceOf(started, now)}.`}</Text>
    </Box>
  )
}

/** The lines of the token board: each label, and the count it shows. */
const TOKEN_LINES = [
  ['IN', 'input'],
  ['OUT', 'output'],
  ['CACHE READ', 'cacheRead'],
  ['CACHE WRITE', 'cacheWrite'],
] as const

/** Token counts as an airport departures board: the whole run's, or the ticket's, as the table's last column counts them. Its title is in the picture. */
function tokenBoard(ui: UI, w: number, tokens: Tokens) {
  const { Box } = ui
  if (ui.Svg !== undefined) {
    const drawn = boardSvg('TOKENS', TOKEN_LINES.map(([label, key]) => [label, tokens[key]] as const), wideOf(w))

    // A row keeps the board at its own size: its tiles have a largest size.
    return (
      <Box>
        <ui.Svg source={drawn.source} alt={drawn.alt} />
      </Box>
    )
  }

  return (
    <Box flexDirection="column">
      {picture(
        ui,
        'board',
        boardPicture(wideFor(w), [
          ['IN', tokens.input],
          ['OUT', tokens.output],
          ['CACHE READ', tokens.cacheRead],
          ['CACHE WRITE', tokens.cacheWrite],
        ]),
      )}
    </Box>
  )
}

/**
 * The pictures over a Stats tab's table: the clock since the run, or the
 * ticket, started, then the token board; null on a pane that draws text, or
 * with neither.
 */
export function statsTop(ui: UI, w: number, what: 'run' | 'ticket', started: number | null, tokens: Tokens | undefined, now: number) {
  const { Box } = ui
  if ((ui.Image === undefined && ui.Svg === undefined) || (started === null && tokens === undefined)) return null

  return (
    <Box flexDirection="column" gap={1}>
      {started !== null && runClock(ui, what, started, now)}
      {tokens !== undefined && tokenBoard(ui, w, tokens)}
    </Box>
  )
}

/** What the Pictures row says while the choice is On: the pictures, or why this terminal draws text and, in tmux, how to show them. */
const PICTURES_ON: Record<'shown' | 'tmux' | 'none', string> = {
  shown: 'In a terminal, the pane draws its graphs as pictures: kitty, Ghostty and iTerm2 show them, also inside tmux with passthrough on. Where a terminal shows no pictures, the pane draws text.',
  tmux: 'tmux holds back the pictures, so the pane draws its graphs as text. To show them, run tmux set -g allow-passthrough on and tmux set -g focus-events on. Then detach and attach tmux, and start Claude Code again.',
  none: 'This terminal shows no pictures, so the pane draws its graphs as text. kitty, Ghostty and iTerm2 show them.',
}

/**
 * The Pictures choice of a pane's Settings: On, the pane draws its graphs as pictures in a terminal that shows them; `p` flips it.
 * Off the terminal each pane draws pictures with the surface's `Svg`: its Stats tab's, a GitHub tab's, and the Overview of a pane that has an SVG one.
 */
export const picturesRow = (ui: UI, w: number, on: boolean, flip: () => unknown) =>
  settingRow(
    ui,
    w,
    'Pictures',
    toggle(ui, 'pictures', on, flip, 'p'),
    !on ? 'The pane draws its graphs as text.' : ui.Svg !== undefined ? 'The pane draws its graphs as pictures.' : PICTURES_ON[ui.held ?? 'shown'],
  )

function settings(ui: UI, w: number, board: Board, view: PaneView) {
  const { Box, Text, P } = ui
  const s = board.settings
  const step = (key: string, sign: string, onPress: () => unknown) => choice(ui, key, sign, onPress)
  const row = (label: string, control: ReturnType<typeof toggle>, about: string) => settingRow(ui, w, label, control, about)

  return (
    <Box flexDirection="column" gap={1}>
      <Box flexDirection="column">
        <Text bold>{`Settings for ${board.epic}`}</Text>
        <Text color={P.text}>Orchestrator reads these before each launch. Select a value to change it.</Text>
      </Box>
      {row(
        'Decide for me',
        toggle(ui, 'decide', s.decideForMe, () => view.set(now => ({ decideForMe: !now.decideForMe }))),
        s.decideForMe
          ? 'Orchestrator splits a ticket across repos and adds a blocking ticket on its own.'
          : 'Orchestrator holds a split or a blocking ticket, and asks you in its report.',
      )}
      {row(
        'Workers at once',
        <Box columnGap={1}>
          {/* A launch above MAX_WORKERS steps down into range, and + never lowers it. */}
          {step('fewer', '−', () => view.set(now => ({ maxWorkers: Math.max(1, Math.min(MAX_WORKERS, now.maxWorkers - 1)) })))}
          <Text>{String(s.maxWorkers)}</Text>
          {step('more', '+', () =>
            view.set(now => ({ maxWorkers: Math.max(now.maxWorkers, Math.min(MAX_WORKERS, now.maxWorkers + 1)) })),
          )}
        </Box>,
        `Orchestrator keeps up to ${s.maxWorkers} Executors alive at once.`,
      )}
      {row(
        'Pick up follow-ups',
        toggle(ui, 'follow-ups', s.followUps, () => view.set(now => ({ followUps: !now.followUps }))),
        s.followUps ? 'A follow-up an Executor files joins this run.' : 'A follow-up waits on the board, named in the report.',
      )}
      {row(
        'Worker type',
        choice(ui, 'agent', s.executorAgent, () => view.set(now => ({ executorAgent: now.executorAgent === 'claude' ? 'codex' : now.executorAgent === 'codex' ? 'agy' : 'claude' }))),
        `Each new Executor runs on ${s.executorAgent}.`,
      )}
      <Box flexDirection="column">
        <Text bold>This pane</Text>
        <Text color={P.text}>Only this pane uses this setting, in every run. Orchestrator does not read it.</Text>
      </Box>
      {row(
        'Done tickets last',
        toggle(ui, 'done-last', view.doneLast, view.flipDoneLast),
        view.doneLast
          ? 'The ticket list shows in progress, then terminated, then to do, then done, each under its own line. The GitHub tab shows open and draft PRs, then merged, then closed.'
          : 'The ticket list and the GitHub tab keep the order of the run.',
      )}
      {picturesRow(ui, w, view.pictures, view.flipPictures)}
    </Box>
  )
}

// The GitHub tab: each ticket's PR, its Actions runs and its commits. The model is github.ts's.

export const MARK_INK: Record<Mark, keyof Palette> = { '✓': 'green', '✕': 'blocked', '●': 'blue', '○': 'gray', '–': 'hint' }
export const PR_INK: Record<GithubPr['state'], keyof Palette> = { OPEN: 'pr', DRAFT: 'gray', MERGED: 'merged', CLOSED: 'blocked' }
const GH_LABEL = 'After merge  '.length

/** A run's duration: `1m43s` once it ended, `running 2m` while it runs, `queued` before it starts; none for a job that ended unstarted. */
function runTime(r: { mark: Mark; started: number | null; ended: number | null }, now: number): string {
  if (r.ended !== null) return r.started === null ? '' : secs(r.ended - r.started)
  if (r.mark === '○' || r.started === null) return 'queued'

  return `running ${dur(now - r.started)}`
}

/** A mark in its color: a different glyph for each state, so none rests on its color alone. */
export function markText(ui: UI, mark: Mark, key: string) {
  const { Text, P } = ui

  return (
    <Text key={key} color={P[MARK_INK[mark]]}>
      {mark}
    </Text>
  )
}

/** One labeled line of a PR: `Checks       ✓ ci #1278 1m43s  ✓ secret-scan #580 15s`. */
function runsLine(ui: UI, label: string, runs: readonly GithubRun[], now: number, key: string) {
  const { Box, Text, P } = ui

  return (
    <Box key={key} paddingLeft={2}>
      <Box flexShrink={0} width={GH_LABEL}>
        <Text color={P.hint}>{label}</Text>
      </Box>
      <Box flexWrap="wrap" columnGap={2}>
        {runs.map((r, i) => (
          <Text key={`${key}${i}`}>
            {markText(ui, r.mark, `${key}m${i}`)}
            <Text color={P.text}>{` ${r.name} `}</Text>
            <Text color={P.hint}>{`#${r.number} ${runTime(r, now)}`.trimEnd()}</Text>
          </Text>
        ))}
      </Box>
    </Box>
  )
}

/** A PR's detail, opened: each run's jobs with their times, and the newest commits. */
function prDetail(ui: UI, w: number, pr: GithubPr, now: number) {
  const { Box, Text, P } = ui
  const runs = [...pr.runs.map(r => ({ r, after: false })), ...pr.mergeRuns.map(r => ({ r, after: true }))]

  return (
    <Box flexDirection="column" paddingLeft={4}>
      {runs.map(({ r, after }, i) => (
        <Box key={`run${i}`} flexDirection="column">
          <Text>
            {markText(ui, r.mark, `rm${i}`)}
            <Text>{` ${r.name} `}</Text>
            <Text color={P.hint}>{`#${r.number}${after ? ', after merge' : ''} ${runTime(r, now)}`.trimEnd()}</Text>
          </Text>
          {r.jobs.map((j, k) => (
            <Text key={`job${i}-${k}`}>
              {'  '}
              {markText(ui, j.mark, `jm${i}-${k}`)}
              <Text color={P.text}>{` ${j.name} `}</Text>
              <Text color={P.hint}>{runTime(j, now)}</Text>
            </Text>
          ))}
        </Box>
      ))}
      <Text bold>{pr.commitCount > pr.commits.length ? `Newest ${pr.commits.length} of ${pr.commitCount} commits` : 'Commits'}</Text>
      {pr.commits.map((c, i) => {
        const when = ` ${c.at === null ? '' : sinceOf(c.at, now)} `
        // One line each: the headline takes what the indent, the mark, the time and the id leave.
        const room = w - 4 - 1 - when.length - c.oid.length - 1

        return (
          <Text key={`c${i}`}>
            {c.mark === null ? ' ' : markText(ui, c.mark, `cm${i}`)}
            <Text color={P.hint} tabular>
              {when}
            </Text>
            <Text color={P.id}>{c.oid}</Text>
            <Text color={P.text}>{` ${cut(c.headline, Math.max(room, 2))}`}</Text>
          </Text>
        )
      })}
    </Box>
  )
}

/**
 * Counts as `8 merged · 0 open`: each count above 0 bold in its own color,
 * each 0 in the hint's, so the eye goes to what is there. Bold keeps a draft's
 * gray apart from a 0's hint, two grays close in tone.
 */
export function countsText(ui: UI, lead: string, counts: readonly (readonly [number, string, keyof Palette])[]) {
  const { Text, P } = ui

  return (
    <Text color={P.text}>
      {lead}
      {counts.map(([n, word, ink], i) => (
        <Text key={`c${word}`}>
          {i > 0 && <Text color={P.hint}>{' · '}</Text>}
          <Text bold={n > 0} color={n > 0 ? P[ink] : P.hint}>{`${n} ${word}`}</Text>
        </Text>
      ))}
    </Text>
  )
}

/** One ticket's PR on the GitHub tab: its name, the PR, its runs and its commits, and its detail when open. */
export function prCard(ui: UI, w: number, item: GithubView['prs'][number], now: number, view: Pick<PaneView, 'ghFocus' | 'setGhFocus'>) {
  const { Box, Button, Text, P } = ui
  const { id, name, pr } = item
  const isOpen = view.ghFocus === id
  const end = pr.merged ?? pr.closed
  const times = [
    `opened ${sinceOf(pr.created, now)}`,
    ...(pr.merged !== null ? [`merged ${sinceOf(pr.merged, now)}`] : pr.closed !== null ? [`closed ${sinceOf(pr.closed, now)}`] : []),
    `open ${dur((end ?? now) - pr.created)}`,
  ]
  const newest = pr.commits[0]
  // One line: the headline takes what the indent, the label and the words before it leave.
  const lead = newest === undefined ? '' : `${pr.commitCount} · last ${newest.at === null ? '' : `${sinceOf(newest.at, now)} `}`
  const room = newest === undefined ? 0 : w - 2 - GH_LABEL - lead.length - newest.oid.length - 1
  // Off the terminal: the state's tag, and the time line as wide as the card's row.
  const stateTag = ui.Svg === undefined ? null : tagSvg(PR_INKS[pr.state], pr.state)
  const line = ui.Svg === undefined ? null : prSvg(pr, now, wideOf(w - 2))

  return (
    <Box key={`gh${id}`} flexDirection="column">
      <Button key={`gh-${id}`} plain onPress={() => view.setGhFocus(isOpen ? '' : id)}>
        {ticketLabel(ui, id, name, w - 1, { bold: isOpen })}
      </Button>
      {ui.Svg !== undefined && stateTag !== null ? (
        // Off the terminal the state is a tag in its time line's ink: a theme key can draw another color there.
        <Box paddingLeft={2} columnGap={1} alignItems="center" flexWrap="wrap">
          <Text>{`PR #${pr.number}`}</Text>
          <ui.Svg source={stateTag.source} alt={stateTag.alt} />
          <Text>
            <Text color={P.text}>{`${times.join(' · ')} · `}</Text>
            <Text color={P.green}>{`+${grouped(pr.additions)}`}</Text>
            <Text color={P.blocked}>{` −${grouped(pr.deletions)}`}</Text>
          </Text>
        </Box>
      ) : (
        <Box paddingLeft={2}>
          <Text>
            <Text>{`PR #${pr.number} `}</Text>
            {badge(ui, pr.state, PR_INK[pr.state])}
            <Text color={P.text}>{` · ${times.join(' · ')} · `}</Text>
            {/* GitHub's own colors for a diff's size: lines added in green, lines removed in red. */}
            <Text color={P.green}>{`+${grouped(pr.additions)}`}</Text>
            <Text color={P.blocked}>{` −${grouped(pr.deletions)}`}</Text>
          </Text>
        </Box>
      )}
      {/* The PR's life on one line: its commits as dots, its merge as a ring, its runs as bars under them. */}
      {ui.Svg !== undefined && line !== null && (
        <Box paddingLeft={2} flexDirection="column">
          <ui.Svg source={line.source} alt={line.alt} />
        </Box>
      )}
      {ui.Image !== undefined && (
        <Box paddingLeft={2}>
          {picture(
            ui,
            `pt${id}`,
            prPicture(P, wideFor(w) - 2, pr, now, {
              state: P[PR_INK[pr.state]],
              marks: { '✓': P[MARK_INK['✓']], '✕': P[MARK_INK['✕']], '●': P[MARK_INK['●']], '○': P[MARK_INK['○']], '–': P[MARK_INK['–']] },
              plain: P.text,
            }),
          )}
        </Box>
      )}
      {runsLine(ui, 'Checks', pr.runs, now, `rk${id}`)}
      {pr.mergeRuns.length > 0 && runsLine(ui, 'After merge', pr.mergeRuns, now, `ra${id}`)}
      <Box paddingLeft={2}>
        <Box flexShrink={0} width={GH_LABEL}>
          <Text color={P.hint}>Commits</Text>
        </Box>
        {newest === undefined ? (
          <Text color={P.text}>{String(pr.commitCount)}</Text>
        ) : (
          <Text color={P.text}>
            {lead}
            <Text color={P.id}>{newest.oid}</Text>
            {` ${cut(newest.headline, Math.max(room, 2))}`}
          </Text>
        )}
      </Box>
      {isOpen && prDetail(ui, w, pr, now)}
    </Box>
  )
}

/**
 * The head of a GitHub tab: its title, the PRs by state, their head runs, `size`
 * when given, when GitHub answered and what the tab asks next (`asks`), and each error.
 */
export function githubHead(ui: UI, gh: GithubView, title: string, asks: string, size: ReturnType<typeof countsText> | null = null) {
  const { Box, Text, P } = ui
  const c = gh.counts

  return (
    <Box flexDirection="column">
      <Text bold>{title}</Text>
      {c.prs === 0 ? (
        <Text color={P.text}>
          {gh.waiting.length > 0 ? 'Asking GitHub for the PRs.' : 'No ticket of this run has a PR yet.'}
        </Text>
      ) : (
        countsText(ui, `${c.prs === 1 ? '1 PR' : `${c.prs} PRs`}: `, [
          [c.merged, 'merged', 'merged'],
          [c.open, 'open', 'pr'],
          [c.draft, 'draft', 'gray'],
          [c.closed, 'closed', 'blocked'],
        ])
      )}
      {c.prs > 0 &&
        countsText(ui, 'runs: ', [
          [c.passed, 'passed', 'green'],
          [c.failing, 'failing', 'blocked'],
          [c.running, 'running', 'blue'],
          [c.queued, 'queued', 'gray'],
        ])}
      {c.prs > 0 && size}
      {gh.readAt !== null && <Text color={P.hint}>{`Read from GitHub at ${clockOf(gh.readAt)}. ${asks}`}</Text>}
      {gh.errors.map((e, i) => (
        <Text key={`e${i}`} color={P.amber}>
          {e}
        </Text>
      ))}
    </Box>
  )
}

/** The foot of a GitHub tab: the tickets GitHub has not answered for yet, and the tickets with no PR; null with neither. */
export function githubFoot(ui: UI, w: number, gh: GithubView) {
  const { Box, Text, P } = ui
  const ids = (lead: string, key: string, list: readonly string[]) => (
    <Box flexDirection="column">
      <Text color={P.hint}>{lead}</Text>
      <Box flexWrap="wrap" columnGap={1} paddingLeft={2}>
        {list.map(id => (
          <Box key={`${key}${id}`}>{ticketLabel(ui, id, '', w)}</Box>
        ))}
      </Box>
    </Box>
  )
  if (gh.waiting.length === 0 && gh.noPr.length === 0) return null

  return (
    <Box flexDirection="column" gap={1}>
      {gh.waiting.length > 0 && ids('Waiting for GitHub:', 'w', gh.waiting)}
      {gh.noPr.length > 0 && ids('No PR yet:', 'n', gh.noPr)}
    </Box>
  )
}

/** The PR groups while done tickets go last: open and draft PRs first, then merged, then closed, each in run order. */
const PR_GROUPS: readonly (readonly [string, readonly GithubPr['state'][]])[] = [
  ['Open', ['OPEN', 'DRAFT']],
  ['Merged', ['MERGED']],
  ['Closed', ['CLOSED']],
]

/** The GitHub tab: the counts, then each ticket's PR in run order or in groups, then the tickets with no PR. */
export function githubTab(
  ui: UI,
  w: number,
  gh: GithubView,
  now: number,
  view: Pick<PaneView, 'ghFocus' | 'setGhFocus' | 'doneLast'>,
) {
  const { Box, Text, P } = ui
  const groups: { name: string | null; prs: GithubView['prs'] }[] = view.doneLast
    ? PR_GROUPS.map(([name, states]) => ({ name, prs: gh.prs.filter(p => states.includes(p.pr.state)) })).filter(
        g => g.prs.length > 0,
      )
    : [{ name: null, prs: gh.prs }]

  return (
    <Box flexDirection="column" gap={1}>
      {githubHead(ui, gh, '🐙 GitHub', 'The tab asks again each minute while it is open.')}

      {/* An empty row between two PRs, and above and below each group's line. */}
      {gh.prs.length > 0 && (
        <Box flexDirection="column" gap={1}>
          {groups.flatMap(g => [
            ...(g.name === null ? [] : [divider(ui, w, g.name, g.prs.length)]),
            ...g.prs.map(item => prCard(ui, w, item, now, view)),
          ])}
          {view.ghFocus === '' && <Text color={P.hint}>Select a name to see each job and the newest commits.</Text>}
        </Box>
      )}

      {githubFoot(ui, w, gh)}
    </Box>
  )
}

export function drawPane(ui: UI, w: number, view: PaneView) {
  const { Box, Text, P } = ui
  const board = view.board
  if (board === null) {
    // Orchestrator's tab whose run file Orchestrator deleted at the end: it names its own run, never another one.
    return view.ended === '' ? (
      <Box flexDirection="column" gap={1}>
        <Text bold>No Orchestrator run yet</Text>
        <Text color={P.text}>The board shows a run once its file is in ~/.cache/stark-factory.</Text>
      </Box>
    ) : (
      <Box flexDirection="column" gap={1}>
        <Text bold color={P.amber}>{`The run ${view.ended} ended`}</Text>
        <Text color={P.text}>
          Orchestrator removed its run file at the end. /orchestrator-board shows another run when one has a file in ~/.cache/stark-factory.
        </Text>
      </Box>
    )
  }

  return (
    <Box flexDirection="column" gap={1}>
      {tabBar(ui, view.tab, view.setTab, ['overview', 'log', 'stats', 'github', 'settings'])}
      {view.tab === 'settings'
        ? settings(ui, w, board, view)
        : view.tab === 'github'
          ? githubTab(ui, w, board.github, board.readAt, view)
          : view.tab === 'log'
          ? logTab(
              ui,
              w,
              board.log,
              'No step yet. Orchestrator and each worker add one line here at each big step.',
              `~/.cache/stark-factory/run-${board.launchId}.log.jsonl and each ticket's .log.jsonl`,
              board.readAt,
            )
          : view.tab === 'stats'
            ? statsTab(ui, w, board.stats, board.readAt, {
                title: `Stats for ${board.epic}`,
                who: `Orchestrator's own counts, and the whole run's: Orchestrator's and each ticket's, added.${
                  // With no log, the start is when the counts began, which `Counted since` already says.
                  board.started === null || board.started === board.stats.since
                    ? ''
                    : ` The run started ${startedWords(board.started, board.readAt)}.`
                }`,
                empty: "No stats yet. The mod counts in Orchestrator's tab and in each worker's tab, once each has the mod.",
                before: statsTop(ui, w, 'run', board.started, board.stats.tokens, Math.max(view.now, board.readAt)),
                after: ui.Image === undefined && ui.Svg === undefined ? null : shares(ui, w, board.stats.shares ?? []),
              })
            : overview(ui, w, board, view)}
    </Box>
  )
}
