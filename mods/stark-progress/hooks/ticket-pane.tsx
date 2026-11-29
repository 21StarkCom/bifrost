import type { Hold, PaneTab, TicketBoard, TicketSettings } from '../types'
import { clockOf } from './board'
import {
  CARD_COLUMNS,
  choice,
  hour,
  hourChart,
  hourKey,
  HOUR_KEYS,
  line,
  logTab,
  picture,
  picturesRow,
  segFor,
  settingRow,
  startedWords,
  statePill,
  stateText,
  stationHeader,
  statsTab,
  statsTop,
  tabBar,
  ticketLabel,
  toggle,
  toneOf,
} from './pane'
import type { UI } from './pane'
import { hasHour, hourScale, trackPicture } from './pictures'
import { ticketSummaryOf } from './ticket'
import { hourSvg, keySvg, rowSvg, wideOf } from './vectors'

// The ticket pane, in a Minion's or Agnes's own tab: one ticket, all of it at
// once (Overview), and the settings its worker reads before its review, its
// merge and its release (Settings). The model is ticket.ts's.

export type TicketPaneView = {
  ticket: TicketBoard | null
  /** This tab's ticket, once its file was found, else '': with no ticket, that ticket ended. */
  ended: string
  tab: PaneTab
  setTab: (tab: PaneTab) => unknown
  /** A change made from the settings as they are when it is written, so two quick presses both count. */
  set: (change: (s: TicketSettings) => Partial<TicketSettings>) => unknown
  /** The panes' own choice: their graphs as pictures, in a terminal. */
  pictures: boolean
  flipPictures: () => unknown
  /** The time of the last poll: the clock on the Stats tab starts from it, and a blit moves it on each second. */
  now: number
}

/** What clears a hold, said where the hold is. */
const CLEARS: Record<Hold, string> = {
  merge: 'Set Merge when checks pass to On in Settings, and the worker merges.',
  release: 'Set Release to run the chain in Settings, and the worker publishes.',
}

/**
 * The Overview on a surface with an `Svg` element (the desktop app, VS Code,
 * mobile), in the Gru pane's look there: a card of two questions and a short
 * answer to each, the ticket's state as a pill over its metro line, then its
 * activity with its last hour as a chart. Each picture is drawn as wide as
 * its card holds. The pane holds one ticket, so nothing here opens or closes.
 */
function deskOverview(ui: UI, Svg: NonNullable<UI['Svg']>, w: number, t: TicketBoard) {
  const { Box, Text, P } = ui
  const sum = ticketSummaryOf(t)
  // A card's frame and its padding of two columns a side take the room of about five columns.
  const wide = wideOf(w - CARD_COLUMNS)
  const scale = hourScale([t])
  // In a column, the surface fits a picture to the card's width; drawn that wide, it keeps the size of its words.
  const pic = (key: string, p: { source: string; alt: string }) => (
    <Box flexDirection="column">
      <Svg key={key} source={p.source} alt={p.alt} />
    </Box>
  )
  const card = { flexDirection: 'column', borderStyle: 'round', borderColor: P.track, paddingX: 2, paddingY: 1 } as const
  const started = t.started === null ? '' : `started ${startedWords(t.started, t.readAt)}`
  const about = [sum.where, started].filter(words => words !== '').join(' · ')

  return (
    <Box flexDirection="column" gap={1}>
      {/* The pane opens on two questions and a short answer to each: what the worker works on, and where the ticket is now. */}
      <Box {...card} gap={1}>
        <Box flexDirection="column">
          <Text color={P.hint}>What are we working on?</Text>
          <Text bold>{sum.work}</Text>
          {about !== '' && <Text color={P.hint}>{about}</Text>}
          {sum.epic !== null && <Text color={P.hint}>{sum.epic}</Text>}
        </Box>
        <Box flexDirection="column">
          <Text color={P.hint}>What is the current status?</Text>
          <Text bold>{sum.status}</Text>
          {sum.look === null ? <Text color={P.green}>🌿 Nothing needs you right now.</Text> : <Text color={P.amber}>{sum.look}</Text>}
          {t.hold !== null && <Text color={P.text}>{CLEARS[t.hold]}</Text>}
          {sum.next !== null && <Text>{sum.next}</Text>}
          {sum.latest !== null && <Text color={P.hint}>{sum.latest}</Text>}
        </Box>
      </Box>

      <Box flexDirection="column">
        <Text bold>Where it is</Text>
        <Box {...card} gap={1}>
          <Box>{statePill(ui, Svg, t.id, t.state, t.status)}</Box>
          {pic('track', rowSvg(t, null, scale, wide))}
        </Box>
      </Box>

      <Box flexDirection="column">
        <Text bold>Activity</Text>
        <Box {...card}>
          {t.activity.map((words, i) => (
            <Text key={`a${i}`} color={P.text}>
              {words}
            </Text>
          ))}
          {hasHour(t.hour) ? (
            <Box flexDirection="column" marginTop={1}>
              <Text color={P.hint}>Last hour, calls a minute</Text>
              {pic('hour', hourSvg(t.hour, scale, wide))}
              {/* The key of the chart's marks ends the card, in the inks the chart draws with. */}
              <Box flexDirection="column" marginTop={1}>
                {pic('hourKey', keySvg('Last hour:', HOUR_KEYS, wide))}
              </Box>
            </Box>
          ) : (
            hour(ui, t.cells)
          )}
        </Box>
      </Box>
      <Text color={P.hint}>{`Read from ~/.cache/stark-progress at ${clockOf(t.readAt)}.`}</Text>
    </Box>
  )
}

function overview(ui: UI, w: number, t: TicketBoard) {
  if (ui.Svg !== undefined) return deskOverview(ui, ui.Svg, w, t)
  const { Box, Text, P } = ui
  const seg = segFor(w)
  const started = t.started === null ? null : `started ${startedWords(t.started, t.readAt)}`
  const about = [t.repo, t.slice, started].filter((words): words is string => words !== null).join(' · ')
  const part = 'Part of '

  return (
    <Box flexDirection="column" gap={1}>
      <Box flexDirection="column">
        {ticketLabel(ui, t.id, t.name, w, { bold: true })}
        {about !== '' && <Text color={P.text}>{about}</Text>}
        {t.epic !== null &&
          (t.epicTitle === null ? (
            <Text color={P.text}>{`${part}${t.epic}`}</Text>
          ) : (
            <Text color={P.text}>
              {part}
              {ticketLabel(ui, t.epic, t.epicTitle, w - part.length)}
            </Text>
          ))}
      </Box>

      <Box flexDirection="column">
        <Text bold>🚇 Where it is</Text>
        <Text mono color={P.hint}>{`  ${stationHeader(seg)}`}</Text>
        {ui.Image === undefined ? (
          <Box columnGap={2} paddingLeft={2}>
            <Box flexShrink={0}>{line(ui, t, seg)}</Box>
            {stateText(ui, t.state, t.status)}
          </Box>
        ) : (
          // As the Gru pane's row: the picture has a cell of room at each end, so its stations stand where the text's do.
          <Box columnGap={1} paddingLeft={1}>
            <Box flexShrink={0}>{picture(ui, 'track', trackPicture(P, seg, t, t.state === 'blocked' ? P.blocked : toneOf(P, t.tone)))}</Box>
            {stateText(ui, t.state, t.status)}
          </Box>
        )}
      </Box>

      {t.attention === null ? (
        <Text color={P.green}>🌿 Nothing needs you right now.</Text>
      ) : (
        <Box flexDirection="column" borderStyle="round" borderColor={P.amber} paddingX={1}>
          <Text bold color={P.amber}>
            🙋 Worth a look
          </Text>
          <Text>{t.attention}</Text>
          {t.hold !== null && <Text color={P.text}>{CLEARS[t.hold]}</Text>}
        </Box>
      )}

      <Box flexDirection="column">
        <Text bold>🔧 Activity</Text>
        {t.activity.map((words, i) => (
          <Text key={`a${i}`} color={P.text}>
            {words}
          </Text>
        ))}
        {ui.Image !== undefined && hasHour(t.hour) ? hourChart(ui, w, t, hourScale([t]), 0) : hour(ui, t.cells)}
        {ui.Image !== undefined && hasHour(t.hour) && hourKey(ui)}
      </Box>

      {t.next !== null && (
        <Box flexDirection="column">
          <Text bold>👉 Up next</Text>
          <Text>{t.next}</Text>
        </Box>
      )}
      <Text color={P.hint}>{`Read from ~/.cache/stark-progress at ${clockOf(t.readAt)}.`}</Text>
    </Box>
  )
}

function settings(ui: UI, w: number, t: TicketBoard, view: TicketPaneView) {
  const { Box, Text, P } = ui
  const s = t.settings

  return (
    <Box flexDirection="column" gap={1}>
      <Box flexDirection="column">
        <Text bold>{`Settings for ${t.id}`}</Text>
        <Text color={P.text}>
          The worker reads these before its review, its merge and its release. Select a value to change it.
        </Text>
      </Box>
      {settingRow(
        ui,
        w,
        'Merge when checks pass',
        toggle(ui, 'merge', s.mergeOnGreen, () => view.set(now => ({ mergeOnGreen: !now.mergeOnGreen }))),
        s.mergeOnGreen
          ? 'The worker merges once the review and the checks pass.'
          : 'The worker holds the merge, and waits until you set this On.',
      )}
      {settingRow(
        ui,
        w,
        'Review depth',
        choice(ui, 'review', s.reviewDepth === 'deep' ? 'deep' : 'by what the PR changes', () =>
          view.set(now => ({ reviewDepth: now.reviewDepth === 'deep' ? 'by-change' : 'deep' })),
        ),
        s.reviewDepth === 'deep'
          ? 'A code PR gets /code-review xhigh, even after a live run.'
          : 'The review follows what the PR changes, as the worker spine says.',
      )}
      {settingRow(
        ui,
        w,
        'Release',
        choice(ui, 'release', s.release === 'stop' ? 'stop before publish' : 'run the chain', () =>
          view.set(now => ({ release: now.release === 'stop' ? 'run' : 'stop' })),
        ),
        s.release === 'stop'
          ? 'The worker stops before the release publishes, and waits until you set run the chain.'
          : "The worker runs the repo's release chain after the merge.",
      )}
      <Box flexDirection="column">
        <Text bold>This pane</Text>
        <Text color={P.text}>Only the panes use this setting, in every run. The worker does not read it.</Text>
      </Box>
      {picturesRow(ui, w, view.pictures, view.flipPictures)}
    </Box>
  )
}

export function drawTicketPane(ui: UI, w: number, view: TicketPaneView) {
  const { Box, Text, P } = ui
  const t = view.ticket
  if (t === null) {
    // A ticket whose file this tab found, and whose worker removed it at the end (Agnes, at stand-down).
    return view.ended === '' ? (
      <Box flexDirection="column" gap={1}>
        <Text bold>No ticket file yet</Text>
        <Text color={P.text}>The pane shows this tab's ticket once its file is in ~/.cache/stark-progress.</Text>
      </Box>
    ) : (
      <Box flexDirection="column" gap={1}>
        <Text bold>{`The ticket ${view.ended} ended`}</Text>
        <Text color={P.text}>Its file is gone from ~/.cache/stark-progress.</Text>
      </Box>
    )
  }

  return (
    <Box flexDirection="column" gap={1}>
      {tabBar(ui, view.tab, view.setTab)}
      {view.tab === 'settings'
        ? settings(ui, w, t, view)
        : view.tab === 'log'
          ? logTab(
              ui,
              w,
              t.log,
              'No step yet. The worker adds one line here at each big step.',
              `~/.cache/stark-progress/${t.id}.log.jsonl`,
              t.readAt,
            )
          : view.tab === 'stats'
            ? statsTab(ui, w, t.stats, t.readAt, {
                title: `Stats for ${t.id}`,
                who: `The counts of this ticket's worker sessions.${
                  // With no log, the start is when the counts began, which `Counted since` already says.
                  t.started === null || t.started === t.stats.since ? '' : ` The ticket started ${startedWords(t.started, t.readAt)}.`
                }`,
                empty: "No stats file yet. This tab writes one within a few seconds, if the worker's session has the mod.",
                before: statsTop(ui, w, 'ticket', t.started, t.stats.tokens, Math.max(view.now, t.readAt)),
              })
            : overview(ui, w, t)}
    </Box>
  )
}
