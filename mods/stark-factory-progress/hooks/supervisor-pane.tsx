import type { BoardState, EpicGithub, EpicStats, GithubEvent, PaneTab, SupervisorBoard, SupervisorRow, SupervisorSettings, SupervisorState } from '../types'
import { clockOf, MAX_WORKERS } from './board'
import { supervisorLogName } from './log'
import {
  ASK_NOW,
  ASK_WORK,
  askFrame,
  askHead,
  badge,
  CARD_COLUMNS,
  choice,
  countsText,
  cut,
  divider,
  githubFoot,
  githubHead,
  hangingTitle,
  keyOf,
  logTab,
  markText,
  picture,
  picturesRow,
  PR_INK,
  prCard,
  settingRow,
  shares,
  sinceOf,
  startedWords,
  statsTab,
  statsTop,
  tabBar,
  ticketLabel,
  TITLE_MIN,
  toggle,
  under,
  wideFor,
} from './pane'
import type { Palette, UI } from './pane'
import { EPIC_INK, epicLinePicture, EPICS_BOARD_MAX, epicsBoardPicture, fanShape, fanSlices, lanePictures, sharePicture } from './pictures'
import type { FanLine } from './pictures'
import { counted, grouped, short } from './stats'
import { supervisorSummaryOf } from './supervisor'
import { epicsSvg, epicSvg, lanesSvg, stopsKeySvg } from './supervisor-vectors'
import { pillSvg, wideOf } from './vectors'
import { bar, dur } from './view'

// The Supervisor pane, in Supervisor's own tab: the epics in groups by state,
// with the blocked tickets worth a look (Overview), the steps of Supervisor
// and of each Orchestrator (Log), the counts of the whole run (Mega stats), the PR
// activity of every epic (GitHub), and the run's settings (Settings). The
// model is supervisor.ts's. Each tab fits a pane of 64 columns, the width of a
// docked pane on a laptop, with no count cut. In a terminal that draws
// pictures, the Overview is a metro map: Supervisor's station, and a line for
// each epic with a stop for each of its tickets (pictures.ts). Off the
// terminal, the Overview draws its graphs as SVG (supervisor-vectors.ts).

/** The Supervisor pane's tabs, in order; its Stats tab is `Mega stats`. */
export const SUPERVISOR_TABS: readonly PaneTab[] = ['overview', 'log', 'stats', 'github', 'settings']

export type SupervisorPaneView = {
  board: SupervisorBoard | null
  tab: PaneTab
  setTab: (tab: PaneTab) => unknown
  /** The ticket whose PR is open on the GitHub tab, or ''. */
  ghFocus: string
  setGhFocus: (id: string) => unknown
  /** A change made from the settings as they are when it is written, so two quick presses both count. */
  set: (change: (s: SupervisorSettings) => Partial<SupervisorSettings>) => unknown
  /** The panes' own choice: their graphs as pictures, in a terminal. */
  pictures: boolean
  flipPictures: () => unknown
  /** The time of the last poll: the run clock on the Mega stats tab starts from it, and a blit moves it on each second. */
  now: number
}

/** The Overview's groups, in order: the state each one holds, and its name. */
const GROUPS: readonly (readonly [SupervisorState, string])[] = [
  ['blocked', 'Blocked'],
  ['in work', 'In work'],
  ['waiting', 'Waiting'],
  ['done', 'Done'],
]

/** The widest bar of an epic's tickets done, and the narrowest a narrow pane leaves it. */
const BAR_MAX = 24
const BAR_MIN = 8

/**
 * The words after an epic's bar: `10 of 12 done`, its blocked count, and its
 * Orchestrator's state as `orchestratorTail` draws it, its badge's spaces included, so they
 * measure the cells the words take; null with no ticket list.
 */
const progressWords = (r: SupervisorRow) =>
  r.total === null
    ? null
    : { done: `${r.done ?? 0} of ${r.total} done`, blocked: r.blocked > 0 ? ` · ${r.blocked} blocked` : '', orchestrator: ` · Orchestrator  ${r.orchestratorState} ` }

/**
 * The ink of an Orchestrator's state on its badge: `ended` in amber, as the run's own.
 * `live` takes the starting state's blue, never `blue`: off the terminal that
 * is the id's color, and an id never reads as a state.
 */
export const ORCHESTRATOR_INK: Record<SupervisorRow['orchestratorState'], keyof Palette> = { queued: 'gray', live: 'starting', reported: 'green', ended: 'amber' }

/** ` · Orchestrator `, then the Orchestrator's state on a badge. */
function orchestratorTail(ui: UI, r: SupervisorRow) {
  const { Text, P } = ui

  return (
    <Text>
      <Text color={P.text}>{' · Orchestrator '}</Text>
      {badge(ui, r.orchestratorState, ORCHESTRATOR_INK[r.orchestratorState])}
    </Text>
  )
}

/**
 * An epic in work or blocked: a bar of its tickets done of its total, then
 * the words. Every bar of the Overview has one width, so two bars compare.
 */
function progress(ui: UI, r: SupervisorRow, barWidth: number) {
  const { Text, P } = ui
  const words = progressWords(r)
  if (words === null) {
    return (
      <Text>
        <Text color={P.text}>no ticket list yet</Text>
        {orchestratorTail(ui, r)}
      </Text>
    )
  }
  const filled = bar(r.done ?? 0, r.total ?? 0, barWidth)

  return (
    <Text mono wrap="truncate-end">
      <Text color={P.green}>{filled}</Text>
      <Text color={P.track}>{'─'.repeat(Math.max(barWidth - [...filled].length, 0))}</Text>
      <Text color={P.text}>{`  ${words.done}`}</Text>
      {words.blocked !== '' && (
        <Text bold color={P.blocked}>
          {words.blocked}
        </Text>
      )}
      {orchestratorTail(ui, r)}
    </Text>
  )
}

/** A waiting or done epic: one line, with no bar. */
const isQuietRow = (r: SupervisorRow) => r.state === 'waiting' || r.state === 'done'

/**
 * One epic: `[STARK-n] <title>`, its id padded so every title starts in one
 * column, the whole title in as many rows as it needs, each under its first
 * letter. An epic in work or blocked adds its bar below; a waiting or done
 * one has no bar, and its title is in the dim text.
 */
function epicRow(ui: UI, w: number, r: SupervisorRow, idWidth: number, barWidth: number) {
  const { Box, Text, P } = ui
  const isQuiet = isQuietRow(r)
  const title = r.title === null ? '' : hangingTitle(ui, r.title, idWidth, w)

  return (
    <Box key={`e-${r.epic}`} flexDirection="column">
      <Text>
        <Text color={P.id}>{`[${r.epic}]`.padEnd(idWidth)}</Text>
        {title !== '' && <Text color={isQuiet ? P.text : undefined}>{` ${title}`}</Text>}
      </Text>
      {!isQuiet && <Box paddingLeft={2}>{progress(ui, r, barWidth)}</Box>}
    </Box>
  )
}

/**
 * The card the Overview opens on, on every surface: what the run works on,
 * and what happens now, each with a short answer in sentences. An ended run
 * says `ended`, and how long it ran.
 */
function runCard(ui: UI, b: SupervisorBoard) {
  const { Box, Text, P } = ui
  const sum = supervisorSummaryOf(b)
  // An ended run's clock stands at its end: it says how long the run ran, never an `ago` counted to its end.
  const started =
    b.started === null
      ? ''
      : b.endedAt === null
        ? `started ${startedWords(b.started, b.readAt)}`
        : `started ${sinceOf(b.started, b.endedAt)}, ran ${dur(Math.max(b.endedAt - b.started, 0))}`

  return (
    <Box {...askFrame(ui)}>
      <Box flexDirection="column">
        <Box justifyContent="space-between" columnGap={1}>
          {askHead(ui, ASK_WORK)}
          {b.endedAt === null ? badge(ui, '● this run', 'green') : badge(ui, 'ended', 'amber')}
        </Box>
        <Text bold>{sum.work}</Text>
        {(sum.where !== '' || started !== '') && <Text color={P.hint}>{[sum.where, started].filter(words => words !== '').join(' · ')}</Text>}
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

function overview(ui: UI, w: number, b: SupervisorBoard) {
  const { Box, Text, P } = ui
  const byState = new Map(GROUPS.map(([state]) => [state, b.rows.filter(r => r.state === state)]))
  // `[` and `]` around the widest id.
  const idWidth = Math.max(...b.rows.map(r => r.epic.length + 2), 6)
  // The bar takes what the longest words of a drawn bar leave after the indent and the gap, BAR_MIN to BAR_MAX cells.
  const longest = Math.max(
    0,
    ...b.rows
      .filter(r => !isQuietRow(r))
      .map(progressWords)
      .map(p => (p === null ? 0 : p.done.length + p.blocked.length + p.orchestrator.length)),
  )
  const barWidth = Math.max(BAR_MIN, Math.min(BAR_MAX, w - 2 - 2 - longest))

  return (
    <Box flexDirection="column" gap={1}>
      {/* One column with no gap: each group's line brings its own empty row above and below it. The card's answers say the run's name and counts. */}
      <Box flexDirection="column">
        {runCard(ui, b)}
        {GROUPS.flatMap(([state, name]) => {
          const rows = byState.get(state) ?? []

          return rows.length === 0
            ? []
            : [divider(ui, w, name, rows.length, true), ...rows.map(r => epicRow(ui, w, r, idWidth, barWidth))]
        })}
      </Box>
      {looks(ui, b)}
      <Text color={P.hint}>{`Read from ~/.cache/stark-factory at ${clockOf(b.readAt)}.`}</Text>
    </Box>
  )
}

/** The blocked tickets worth a look, each with what it waits on; with none, that nothing needs the person. */
function looks(ui: UI, b: SupervisorBoard) {
  const { Box, Text, P } = ui

  return b.looks.length === 0 ? (
    <Text color={P.green}>🌿 Nothing needs you right now.</Text>
  ) : (
    <Box flexDirection="column" borderStyle="round" borderColor={P.amber} paddingX={1}>
      <Text bold color={P.amber}>
        🙋 Worth a look
      </Text>
      {b.looks.map(l => (
        <Text key={`l-${l.epic}-${l.id}`}>{`${l.id} (${l.epic}) is blocked: ${l.waits}`}</Text>
      ))}
    </Box>
  )
}

/** The widest line of an epic on the map, in cells, and the narrowest a narrow pane leaves it. */
const LINE_MAX = 28
const LINE_MIN = 10

/** The states of the map's bar and its counts, in the order the bar draws them. */
const BAR_STATES: readonly SupervisorState[] = ['done', 'in work', 'blocked', 'waiting']

/** The most rows of a map: the trunk is a picture a row, and a longer list draws as text. */
const MAP_ROWS_MAX = 120

/**
 * The Overview as a metro map, in a terminal that draws pictures. Supervisor's
 * station stands beside the run's name, and one line for each epic runs down
 * from it in one trunk at the pane's left. Each line leaves the trunk on its
 * epic's row: an epic in work or blocked has its own line under its name, with
 * a stop for each of its tickets; one that waits or is done ends beside its
 * name. Every word stays text, at the right of the trunk. Each row beside
 * the trunk is one cell high and never wraps: a long title is broken into
 * rows here, and each one counts. The trunk is a picture for each row, so
 * each line meets its row. Null when the list is too long, or when the pane
 * leaves a title fewer than TITLE_MIN cells beside the trunk: a row would be
 * cut there, and the text Overview cuts none.
 */
function mapOverview(ui: UI, w: number, b: SupervisorBoard) {
  const { Box, Text, P } = ui
  const shape = fanShape(b.rows.length)
  const room = w - shape.columns
  const byState = new Map(GROUPS.map(([state]) => [state, b.rows.filter(r => r.state === state)]))
  const count = (state: SupervisorState) => byState.get(state)?.length ?? 0
  const shown = BAR_STATES.filter(state => count(state) > 0)
  // `[` and `]` around the widest id.
  const idWidth = Math.max(...b.rows.map(r => r.epic.length + 2), 6)
  if (room - idWidth - 1 < TITLE_MIN) return null
  // A line takes what the longest words after a line leave, LINE_MIN to LINE_MAX cells: all are one width, so two lines compare.
  const longest = Math.max(
    0,
    ...b.rows
      .filter(r => !isQuietRow(r))
      .map(progressWords)
      .map(p => (p === null ? 'no ticket list yet · Orchestrator  reported '.length : p.done.length + p.blocked.length + p.orchestrator.length)),
  )
  const lineCells = Math.max(LINE_MIN, Math.min(LINE_MAX, room - 2 - longest))
  const lines: FanLine[] = []
  // The rows above the groups: the run's name, its counts and its bar.
  let at = 3
  const groups = GROUPS.flatMap(([state, name]) => {
    const rows = byState.get(state) ?? []
    if (rows.length === 0) return []
    // A group's line brings an empty row above and below it.
    at += 3

    return [
      divider(ui, room, name, rows.length, true),
      ...rows.map(r => {
        const isQuiet = isQuietRow(r)
        // The whole title, its rows each under its first letter: every row is no wider than the room, so none wraps.
        const title = r.title === null ? '' : hangingTitle(ui, r.title, idWidth, room)
        const titleRows = title === '' ? 1 : title.split('\n').length
        const label = (
          <Text wrap="truncate-end">
            <Text color={P.id}>{`[${r.epic}]`.padEnd(idWidth)}</Text>
            {title !== '' && <Text color={isQuiet ? P.text : undefined}>{` ${title}`}</Text>}
          </Text>
        )
        if (isQuiet) {
          // The line ends beside the title's first row; the trunk runs on past its other rows.
          lines.push({ row: at, state: r.state, isOpen: false })
          at += titleRows

          return <Box key={`e-${r.epic}`}>{label}</Box>
        }
        lines.push({ row: at + titleRows, state: r.state, isOpen: true })
        at += titleRows + 1
        const words = progressWords(r)

        return (
          <Box key={`e-${r.epic}`} flexDirection="column">
            {label}
            <Box>
              {picture(ui, `ln-${r.epic}`, epicLinePicture(P, lineCells, r.stops, r.state, shape.width))}
              <Text wrap="truncate-end">
                <Text color={P.text}>{`  ${words === null ? 'no ticket list yet' : words.done}`}</Text>
                {words !== null && words.blocked !== '' && (
                  <Text bold color={P.blocked}>
                    {words.blocked}
                  </Text>
                )}
                {orchestratorTail(ui, r)}
              </Text>
            </Box>
          </Box>
        )
      }),
    ]
  })
  if (at > MAP_ROWS_MAX) return null
  const hasStops = b.rows.some(r => !isQuietRow(r) && r.stops.length > 0)

  return (
    <Box flexDirection="column" gap={1}>
      {/* The map keeps the run's name and its counts: they label Supervisor's station and key the bar. */}
      {runCard(ui, b)}
      <Box flexDirection="column">
        <Box>
          <Box flexDirection="column" width={shape.columns} flexShrink={0}>
            {fanSlices(P, at, lines).map((slice, i) => picture(ui, `fan-${i}`, slice))}
          </Box>
          <Box flexDirection="column" width={room}>
            <Text bold wrap="truncate-end">{`Supervisor · ${b.launchId}`}</Text>
            <Text wrap="truncate-end">
              {shown.length === 0 && <Text color={P.text}>No epic yet.</Text>}
              {shown.map((state, i) => (
                <Text key={`c-${state}`}>
                  <Text color={P[EPIC_INK[state]]}>{`${i === 0 ? '' : '  '}■ `}</Text>
                  <Text color={P.text}>{state === 'done' ? `${count('done')} of ${b.rows.length} epics done` : `${count(state)} ${state}`}</Text>
                </Text>
              ))}
            </Text>
            {picture(
              ui,
              'epics',
              sharePicture(
                Math.max(8, Math.min(room - 1, 58)),
                shown.map(count),
                shown.map(state => P[EPIC_INK[state]]),
                // The counts over the bar say the same in words: a terminal with no pictures draws only this space.
                ' ',
              ),
            )}
            {groups}
          </Box>
        </Box>
        {hasStops && (
          <Box columnGap={2} flexWrap="wrap" paddingLeft={shape.columns} marginTop={1}>
            <Text color={P.hint}>Each stop is a ticket:</Text>
            {keyOf(ui, P.text, '●', 'done')}
            {keyOf(ui, P.text, '◉', 'in work')}
            {keyOf(ui, P.blocked, '✕', 'blocked')}
            {keyOf(ui, P.track, '○', 'not started')}
          </Box>
        )}
      </Box>
      {runSoFar(ui, w, b)}
      {looks(ui, b)}
      <Text color={P.hint}>{`Read from ~/.cache/stark-factory at ${clockOf(b.readAt)}.`}</Text>
    </Box>
  )
}

/**
 * `📅 The run so far`: a lane for each epic whose Orchestrator started, the first to
 * start at the top, from the run's start to now (to its end, once it ended).
 * Each lane is a picture of its own, on the row of its epic's id.
 */
function runSoFar(ui: UI, w: number, b: SupervisorBoard) {
  const { Box, Text, P } = ui
  if (b.started === null) return null
  const lanes = b.rows.flatMap(r => (r.started === null ? [] : [{ ...r, started: r.started }])).sort((x, y) => x.started - y.started)
  const idWidth = Math.max(0, ...lanes.map(l => l.epic.length)) + 2
  const now = b.endedAt ?? b.readAt
  // A lane keeps 8 cells at the least: a canvas of no cells cannot be drawn, and a very long id would leave none.
  const columns = Math.max(8, wideFor(w) - idWidth - 1)
  const drawn = lanePictures(P, columns, lanes, b.started, now)
  if (drawn === null) return null

  return (
    <Box flexDirection="column">
      <Text bold>📅 The run so far</Text>
      <Box columnGap={2} flexWrap="wrap">
        {keyOf(ui, P.blue, '━', 'an epic, from its start')}
        {keyOf(ui, P.text, '●', 'a ticket closed')}
        {keyOf(ui, P.blocked, '✕', 'a ticket blocked')}
      </Box>
      {lanes.map((l, i) => {
        const lane = drawn.lanes[i]

        return (
          <Box key={`la-${l.epic}`} columnGap={1}>
            <Box width={idWidth} flexShrink={0}>
              <Text color={P.id}>{`[${l.epic}]`}</Text>
            </Box>
            {lane !== undefined && picture(ui, `lane-${l.epic}`, lane)}
          </Box>
        )
      })}
      {under(ui, idWidth + 1, columns, [sinceOf(drawn.start, now), b.endedAt === null ? 'now' : sinceOf(now, now)])}
    </Box>
  )
}

/** Each group's state as its pill draws it: the state of vectors.ts whose ink is the epics' lines' (supervisor-vectors.ts's EPIC_INKS), and its word. */
const PILLS: Record<SupervisorState, readonly [BoardState, string]> = {
  blocked: ['blocked', 'BLOCKED'],
  'in work': ['starting', 'IN WORK'],
  waiting: ['todo', 'WAITING'],
  done: ['done', 'DONE'],
}

/**
 * The Overview on a surface with an `Svg` element (the desktop app, VS Code,
 * mobile). It opens on two questions and a short answer to each. Then the
 * run in one card: a ring of the epics by state, and the run so far, a lane
 * for each started epic. Then the blocked tickets worth a look, and each
 * group of epics in a card of its own, under its state's pill. An epic in
 * work or blocked draws its metro line, a stop for each ticket; one that
 * waits or is done is one line. Each id and title stays text. Each picture
 * is drawn as wide as its card holds.
 */
function deskOverview(ui: UI, Svg: NonNullable<UI['Svg']>, w: number, b: SupervisorBoard) {
  const { Box, Text, P } = ui
  // A card's frame and its padding of two columns a side take the room of about five columns.
  const wide = wideOf(w - CARD_COLUMNS)
  const now = b.endedAt ?? b.readAt
  // In a column, the surface fits a picture to the card's width; drawn that wide, it keeps the size of its words.
  const pic = (key: string, p: { source: string; alt: string }) => (
    <Box flexDirection="column">
      <Svg key={key} source={p.source} alt={p.alt} />
    </Box>
  )
  const card = { flexDirection: 'column', borderStyle: 'round', borderColor: P.track, paddingX: 2, paddingY: 1 } as const
  const lanes = b.rows.flatMap(r => (r.started === null ? [] : [{ ...r, started: r.started }])).sort((x, y) => x.started - y.started)
  const soFar = b.started === null ? null : lanesSvg(lanes, b.started, now, b.endedAt !== null, wide)

  const epic = (r: SupervisorRow) => {
    const label = (
      <Text>
        <Text color={P.id}>{`[${r.epic}]`}</Text>
        {r.title !== null && ' '}
        {r.title !== null && (
          <Text bold={!isQuietRow(r)} color={isQuietRow(r) ? P.text : undefined}>
            {r.title}
          </Text>
        )}
      </Text>
    )
    if (isQuietRow(r)) {
      // An epic that waits or is done: one line, a ring or a check before it.
      const isDone = r.state === 'done'

      return (
        <Box key={`e-${r.epic}`} justifyContent="space-between" columnGap={2}>
          <Box columnGap={1}>
            <Text color={isDone ? P.green : P.track}>{isDone ? '✓' : '○'}</Text>
            {label}
          </Box>
          <Box flexShrink={0}>
            {badge(ui, !isDone ? 'waiting' : r.total === null ? 'done' : `${r.done ?? 0} of ${r.total} done`, isDone ? 'green' : 'gray')}
          </Box>
        </Box>
      )
    }
    const words = progressWords(r)

    return (
      <Box key={`e-${r.epic}`} flexDirection="column">
        <Box justifyContent="space-between" columnGap={2}>
          {label}
          <Box flexShrink={0}>
            <Text color={P.hint}>
              {words === null ? 'no ticket list yet' : words.done}
              {words !== null && words.blocked !== '' && (
                <Text bold color={P.blocked}>
                  {words.blocked}
                </Text>
              )}
              {orchestratorTail(ui, r)}
            </Text>
          </Box>
        </Box>
        <Box flexDirection="column" marginTop={1}>
          {pic(`ln-${r.epic}`, epicSvg(r, wide))}
        </Box>
      </Box>
    )
  }

  return (
    <Box flexDirection="column" gap={1}>
      {runCard(ui, b)}

      <Box {...card} gap={1}>
        {pic('epics', epicsSvg(b.rows, wide))}
        {soFar !== null && (
          <Box flexDirection="column" marginTop={1}>
            <Text bold>The run so far</Text>
            {pic('lanes', soFar)}
          </Box>
        )}
      </Box>

      {b.looks.length === 0 ? (
        <Text color={P.green}>🌿 Nothing needs you right now.</Text>
      ) : (
        <Box flexDirection="column" borderStyle="round" borderColor={P.amber} paddingX={2} paddingY={1}>
          <Text bold color={P.amber}>
            {b.looks.length === 1 ? '🙋 1 blocked ticket is worth a look' : `🙋 ${b.looks.length} blocked tickets are worth a look`}
          </Text>
          {b.looks.map(l => (
            <Box key={`l-${l.epic}-${l.id}`} flexDirection="column" marginTop={1}>
              <Text>
                <Text color={P.id}>{`[${l.id}]`}</Text>
                <Text color={P.hint}>{` in ${l.epic}`}</Text>
              </Text>
              <Text color={P.text}>{l.waits}</Text>
            </Box>
          ))}
        </Box>
      )}

      {GROUPS.map(([state]) => {
        const rows = b.rows.filter(r => r.state === state)
        if (rows.length === 0) return null
        const pill = pillSvg(...PILLS[state])

        return (
          <Box key={`g-${state}`} flexDirection="column" marginTop={1}>
            {/* In a row, a picture keeps its own size: the pill stands before its group's count. */}
            <Box columnGap={1} alignItems="center">
              <Svg key={`pill-${state}`} source={pill.source} alt={pill.alt} />
              <Text color={P.hint}>{String(rows.length)}</Text>
            </Box>
            {/* A group is one card; the key of the stops ends the card that draws one. */}
            <Box {...card} gap={1}>
              {rows.map(epic)}
              {rows.some(r => !isQuietRow(r) && r.stops.length > 0) && pic(`stops-${state}`, stopsKeySvg(wide))}
            </Box>
          </Box>
        )
      })}

      <Text color={P.hint}>{`Read from ~/.cache/stark-factory at ${clockOf(b.readAt)}.`}</Text>
    </Box>
  )
}

/** The heads of the Mega stats tab's `By epic` table. */
const EPIC_HEADS = ['done', 'working', 'output', 'calls', 'lines', 'PRs merged'] as const

/** The columns of the `By epic` table a narrow pane drops, in order: `calls`, then `output`. */
const EPIC_DROPS = [3, 2] as const

/**
 * One row for each epic with an Orchestrator: its tickets done, and its Orchestrator's and its
 * workers' counts, added. A table wider than the pane drops EPIC_DROPS' columns.
 */
function epicTable(ui: UI, w: number, rows: readonly EpicStats[]) {
  const { Box, Text, P } = ui
  if (rows.length === 0) return null
  // An epic with no ticket list and no Orchestrator counts (an Orchestrator that ended before this tab kept its files) knows
  // nothing: `—`, never a 0. One with Orchestrator counts but no ticket list yet shows them, with `—` done.
  const isKnown = (r: EpicStats) => r.total !== null || r.busyMs > 0 || r.output > 0 || r.calls > 0
  const cells = rows.map(r => !isKnown(r) ? EPIC_HEADS.map(() => '—') : [
    r.total === null ? '—' : `${r.done ?? 0}/${r.total}`,
    dur(r.busyMs),
    short(r.output),
    short(r.calls),
    r.added === 0 && r.removed === 0 ? '0' : `+${short(r.added)} −${short(r.removed)}`,
    `${r.merged}/${r.prs}`,
  ])
  const idWidth = Math.max(...rows.map(r => r.epic.length)) + 2
  // Each column is as wide as its head or its widest value; the values right-align in it.
  const widths = EPIC_HEADS.map((h, i) => Math.max(h.length, ...cells.map(c => c[i]?.length ?? 0)))
  const wide = (cols: readonly number[]) => 2 + idWidth + cols.reduce((n, i) => n + (widths[i] ?? 0) + 2, 0)
  let cols: readonly number[] = EPIC_HEADS.map((_, i) => i)
  for (const drop of EPIC_DROPS) if (wide(cols) > w) cols = cols.filter(i => i !== drop)
  const line = (values: readonly string[]) => cols.map(i => (values[i] ?? '').padStart((widths[i] ?? 0) + 2)).join('')

  return (
    <Box flexDirection="column">
      <Text bold>By epic</Text>
      <Text mono color={P.hint} wrap="truncate-end">{`  ${''.padEnd(idWidth)}${line(EPIC_HEADS)}`}</Text>
      {rows.map((r, i) => (
        <Text key={`ep${r.epic}`} mono wrap="truncate-end">
          <Text bold>{`  ${r.epic.padEnd(idWidth)}`}</Text>
          <Text>{line(cells[i] ?? [])}</Text>
        </Text>
      ))}
    </Box>
  )
}

/**
 * The epics whose Orchestrator started. An epic with no Orchestrator yet has, as a rule, no
 * counts and no PR to draw; one whose epic has a run file left from an
 * earlier run still shows, as the totals count it.
 */
const startedOf = (b: SupervisorBoard) => new Set(b.rows.filter(r => r.orchestratorState !== 'queued').map(r => r.epic))

/**
 * The Mega stats tab: the Orchestrator pane's Stats table in four columns, then one row for each epic with an Orchestrator or a ticket list.
 * With pictures: the run's clock and its token board over the table; under it the epics as a departures board, over
 * their table, and each epic's share of the run's output tokens and working time.
 */
function megaStats(ui: UI, w: number, b: SupervisorBoard, now: number) {
  const { Box, Text, P } = ui
  const started = startedOf(b)
  const table = epicTable(ui, w, b.epicStats.filter(e => started.has(e.epic) || e.total !== null))
  const hasPictures = ui.Image !== undefined
  const board = !hasPictures || b.rows.length === 0 ? null : (
    <Box flexDirection="column">
      {picture(ui, 'epics-board', epicsBoardPicture(P, wideFor(w), b.rows))}
      {b.rows.length > EPICS_BOARD_MAX && (
        <Text color={P.hint}>{`The board shows the first ${EPICS_BOARD_MAX} of ${b.rows.length} epics. The Overview names each one.`}</Text>
      )}
    </Box>
  )
  const bars = hasPictures ? shares(ui, w, b.stats.shares ?? [], { by: 'epic', own: 'Supervisor' }) : null

  return statsTab(ui, w, b.stats, b.readAt, {
    title: `Mega stats for ${b.launchId}`,
    who: `Supervisor's own counts, its Orchestrators', its workers', and the whole run's: ${counted(b.rows.length, 'epic')}, ${counted(b.tickets, 'ticket')}.`,
    empty: "No stats yet. The mod counts in Supervisor's tab, in each Orchestrator's tab and in each worker's tab, once each has the mod.",
    before: statsTop(ui, w, 'run', b.started, b.stats.tokens, now),
    after:
      board === null && table === null && bars === null ? null : (
        <Box flexDirection="column" gap={1}>
          {board}
          {table}
          {bars}
        </Box>
      ),
  })
}

/** A PR event's word, in its state's color. */
const PR_WORD: Record<'opened' | 'merged' | 'closed', readonly [string, keyof typeof PR_INK]> = {
  opened: ['OPENED', 'OPEN'],
  merged: ['MERGED', 'MERGED'],
  closed: ['CLOSED', 'CLOSED'],
}

/** `Latest activity`: each event's time, its ticket's id, then what happened. */
function activity(ui: UI, w: number, events: readonly GithubEvent[], now: number) {
  const { Box, Text, P } = ui
  const times = events.map(e => sinceOf(e.at, now))
  const timeWidth = Math.max(...times.map(t => t.length))
  const idWidth = Math.max(...events.map(e => e.id.length)) + 2

  return (
    <Box flexDirection="column">
      <Text bold>⚡ Latest activity</Text>
      {events.map((e, i) => {
        const lead = `  ${(times[i] ?? '').padEnd(timeWidth)}  `
        // A commit's headline takes what the time, the id, the mark and the short id leave.
        const room = w - lead.length - idWidth - 1 - 2 - e.head.length - 1
        const body =
          e.kind === 'commit' ? (
            <Text>
              {e.mark !== null && markText(ui, e.mark, `am${i}`)}
              {e.mark !== null && ' '}
              <Text color={P.id}>{e.head}</Text>
              <Text color={P.text}>{` ${cut(e.tail, Math.max(room, 2))}`}</Text>
            </Text>
          ) : e.kind === 'run' ? (
            <Text>
              {e.mark !== null && markText(ui, e.mark, `am${i}`)}
              <Text>{` ${e.head} `}</Text>
              <Text color={P.hint}>{e.tail}</Text>
            </Text>
          ) : (
            <Text>
              <Text>{`${e.head} `}</Text>
              <Text bold color={P[PR_INK[PR_WORD[e.kind][1]]]}>
                {PR_WORD[e.kind][0]}
              </Text>
            </Text>
          )

        return (
          <Text key={`a${i}`} wrap="truncate-end">
            <Text color={P.hint}>{lead}</Text>
            <Text color={P.id}>{`[${e.id}]`.padEnd(idWidth)}</Text>
            {' '}
            {body}
          </Text>
        )
      })}
    </Box>
  )
}

/** An epic's PR counts in the order the GitHub tab names them, each with its word and its color. */
const epicCounts = (e: EpicGithub) =>
  [
    [e.merged, 'merged', 'merged'],
    [e.open, 'open', 'pr'],
    [e.draft, 'draft', 'gray'],
    [e.closed, 'closed', 'blocked'],
  ] as const

/**
 * One epic's line under `By epic`: its PRs by state, with no count of 0, then
 * their size and its failing count. A line wider than the pane puts the size
 * and the failing count on a second line, under the counts.
 */
function epicPrs(ui: UI, w: number, e: EpicGithub, idWidth: number, isListed: boolean) {
  const { Box, Text, P } = ui
  const lead = `  ${e.epic.padEnd(idWidth)}`
  if (e.ids.length === 0) {
    // An epic with no ticket list (its Orchestrator ended before this tab kept its files) may have PRs: never `no PR yet`.
    return (
      <Text key={`ge${e.epic}`} wrap="truncate-end">
        <Text bold>{lead}</Text>
        <Text color={P.hint}>{!isListed ? 'no ticket list' : e.waiting > 0 ? 'waiting for GitHub' : 'no PR yet'}</Text>
      </Text>
    )
  }
  const counts = epicCounts(e).filter(([n]) => n > 0)
  const prs = `${e.ids.length === 1 ? '1 PR' : `${e.ids.length} PRs`}: `
  const size = `+${grouped(e.added)} −${grouped(e.removed)}`
  const failing = e.failing > 0 ? ` · ✕ ${e.failing} failing` : ''
  // The counts as countsText draws them: `<n> <word>`, joined by ` · `.
  const countsLine = `${prs}${counts.map(([n, word]) => `${n} ${word}`).join(' · ')}`
  const isSplit = lead.length + countsLine.length + 2 + size.length + failing.length > w
  const tail = (
    <Text>
      <Text color={P.green}>{`+${grouped(e.added)}`}</Text>
      <Text color={P.blocked}>{` −${grouped(e.removed)}`}</Text>
      {failing !== '' && (
        <Text bold color={P.blocked}>
          {failing}
        </Text>
      )}
    </Text>
  )

  return (
    <Box key={`ge${e.epic}`} flexDirection="column">
      <Text wrap="truncate-end">
        <Text bold>{lead}</Text>
        {countsText(ui, prs, counts)}
        {!isSplit && '  '}
        {!isSplit && tail}
      </Text>
      {isSplit && (
        <Text wrap="truncate-end">
          {' '.repeat(lead.length)}
          {tail}
        </Text>
      )}
    </Box>
  )
}

/**
 * The GitHub tab: the counts of all PRs and their size, each epic's PRs, the
 * open PRs with a failing check, the newest activity, then each PR's card,
 * grouped by epic.
 */
function github(ui: UI, w: number, b: SupervisorBoard, view: SupervisorPaneView) {
  const { Box, Text, P } = ui
  const g = b.github
  const gh = g.view
  const c = gh.counts
  const started = startedOf(b)
  const unlisted = new Set(b.rows.filter(r => r.total === null).map(r => r.epic))
  // Each epic with an Orchestrator, or with a PR the totals above count.
  const byEpic = g.epics.filter(e => started.has(e.epic) || e.ids.length > 0)
  const idWidth = Math.max(...byEpic.map(e => e.epic.length), 4) + 2
  const size = (
    <Text color={P.text}>
      <Text color={P.green}>{`+${grouped(g.added)}`}</Text>
      <Text color={P.blocked}>{` −${grouped(g.removed)}`}</Text>
      {` in ${counted(g.commits, 'commit')}`}
    </Text>
  )

  return (
    <Box flexDirection="column" gap={1}>
      {githubHead(
        ui,
        gh,
        '🐙 GitHub activity',
        b.endedAt === null ? 'The tab asks again each minute while it is open.' : 'The run ended: the tab asks no more.',
        size,
      )}

      {c.prs > 0 && (
        <Box flexDirection="column">
          <Text bold>By epic</Text>
          {byEpic.map(e => epicPrs(ui, w, e, idWidth, !unlisted.has(e.epic)))}
        </Box>
      )}

      {c.prs > 0 &&
        (g.failing.length === 0 ? (
          <Text color={P.green}>🌿 No open PR has a failing check.</Text>
        ) : (
          <Box flexDirection="column" borderStyle="round" borderColor={P.amber} paddingX={1}>
            <Text bold color={P.amber}>
              🙋 Failing checks
            </Text>
            {g.failing.map(f => (
              <Box key={`f${f.id}`} flexDirection="column">
                {ticketLabel(ui, f.id, f.name, w - 4)}
                <Text color={P.text}>
                  {`  PR #${f.number}: `}
                  <Text color={P.blocked}>{f.runs.map(r => `✕ ${r}`).join('  ')}</Text>
                </Text>
              </Box>
            ))}
          </Box>
        ))}

      {g.activity.length > 0 && activity(ui, w, g.activity, b.readAt)}

      {/* Each epic's PRs under its own line, with an empty row between two PRs. */}
      {gh.prs.length > 0 && (
        <Box flexDirection="column" gap={1}>
          {g.epics
            .filter(e => e.ids.length > 0)
            .flatMap(e => [
              divider(ui, w, e.epic, e.ids.length),
              ...gh.prs.filter(p => e.ids.includes(p.id)).map(item => prCard(ui, w, item, b.readAt, view)),
            ])}
          {view.ghFocus === '' && <Text color={P.hint}>Select a name to see each job and the newest commits.</Text>}
        </Box>
      )}

      {githubFoot(ui, w, gh)}
    </Box>
  )
}

function settings(ui: UI, w: number, b: SupervisorBoard, view: SupervisorPaneView) {
  const { Box, Text, P } = ui
  const s = b.settings
  const row = (label: string, control: ReturnType<typeof toggle>, about: string) => settingRow(ui, w, label, control, about)
  // A launch above MAX_WORKERS steps down into range, and + never lowers it.
  const stepper = (key: 'maxWorkers' | 'parallel') => (
    <Box columnGap={1}>
      {choice(ui, `${key}-fewer`, '−', () =>
        view.set(now => ({ [key]: Math.max(1, Math.min(MAX_WORKERS, now[key] - 1)) })),
      )}
      <Text>{String(s[key])}</Text>
      {choice(ui, `${key}-more`, '+', () =>
        view.set(now => ({ [key]: Math.max(now[key], Math.min(MAX_WORKERS, now[key] + 1)) })),
      )}
    </Box>
  )

  return (
    <Box flexDirection="column" gap={1}>
      <Box flexDirection="column">
        <Text bold>{`Settings for ${b.launchId}`}</Text>
        <Text color={P.text}>Supervisor reads these before it starts each Orchestrator. Select a value to change it.</Text>
      </Box>
      {row('Workers at once', stepper('maxWorkers'), `Each Orchestrator keeps up to ${s.maxWorkers} Executors alive at once.`)}
      {row('Orchestrators at once', stepper('parallel'), `Supervisor runs up to ${s.parallel} Orchestrator${s.parallel === 1 ? '' : 's'} at once.`)}
      {row(
        'Pick up follow-ups',
        toggle(ui, 'follow-ups', s.followUps, () => view.set(now => ({ followUps: !now.followUps }))),
        s.followUps ? 'A follow-up an Executor files joins its epic.' : 'A follow-up waits, named in the report.',
      )}
      {row(
        'Decide for me',
        toggle(ui, 'decide', s.decideForMe, () => view.set(now => ({ decideForMe: !now.decideForMe }))),
        s.decideForMe
          ? 'Each Orchestrator splits a ticket or adds a blocking ticket on its own.'
          : 'Each Orchestrator holds a split or a blocking ticket, and asks in its report.',
      )}
      {thisPane(ui, w, view)}
    </Box>
  )
}

/** The panes' own choice, under the run's settings: Supervisor reads none of it. */
function thisPane(ui: UI, w: number, view: SupervisorPaneView) {
  const { Box, Text, P } = ui

  return (
    <Box flexDirection="column" gap={1}>
      <Box flexDirection="column">
        <Text bold>This pane</Text>
        <Text color={P.text}>Only the panes use this setting, in every run. Supervisor does not read it.</Text>
      </Box>
      {picturesRow(ui, w, view.pictures, view.flipPictures)}
    </Box>
  )
}

/** The line that says the run ended: the pane keeps the last board Supervisor left. */
function endedLine(ui: UI, b: SupervisorBoard) {
  const { Text, P } = ui

  return b.endedAt === null ? null : (
    <Text bold color={P.amber}>{`The run ended at ${clockOf(b.endedAt)}. The pane keeps its last counts; it reads no more.`}</Text>
  )
}

export function drawSupervisorPane(ui: UI, w: number, view: SupervisorPaneView) {
  const { Box, Text, P } = ui
  const b = view.board
  if (b === null) {
    return (
      <Box flexDirection="column" gap={1}>
        <Text bold>No Supervisor run</Text>
        <Text color={P.text}>The board shows a run once its supervisor file is in ~/.cache/stark-factory.</Text>
      </Box>
    )
  }

  // An ended run's clock and pictures stand at its end; a live run's follow the last poll.
  const now = b.endedAt ?? Math.max(view.now, b.readAt)

  return (
    <Box flexDirection="column" gap={1}>
      {tabBar(ui, view.tab, view.setTab, SUPERVISOR_TABS, { stats: 'Mega stats' })}
      {endedLine(ui, b)}
      {view.tab === 'settings'
        ? b.endedAt !== null
          ? (
              <Box flexDirection="column" gap={1}>
                <Text color={P.text}>The run ended, and Supervisor removed its settings file. Nothing reads a change now.</Text>
                {thisPane(ui, w, view)}
              </Box>
            )
          : settings(ui, w, b, view)
        : view.tab === 'log'
          ? logTab(
              ui,
              w,
              b.log,
              "No steps yet. Supervisor writes its own steps, and each Orchestrator writes its run's.",
              // An ended run's logs are gone: Supervisor and each Orchestrator deleted theirs at their end.
              b.endedAt === null ? `~/.cache/stark-factory/${supervisorLogName(b.launchId)} and each live Orchestrator's run log` : null,
              now,
              ["Supervisor's steps", "the Orchestrators' steps"],
              // An ended run's steps stop at its end, which can be hours before now.
              b.endedAt === null ? 'now' : sinceOf(now, now),
            )
          : view.tab === 'stats'
            ? megaStats(ui, w, b, now)
            : view.tab === 'github'
              ? github(ui, w, b, view)
              : ui.Svg !== undefined
                ? deskOverview(ui, ui.Svg, w, b)
                : ((ui.Image === undefined ? null : mapOverview(ui, w, b)) ?? overview(ui, w, b))}
    </Box>
  )
}
