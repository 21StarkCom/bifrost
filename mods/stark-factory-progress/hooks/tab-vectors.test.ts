import { expect, test } from 'claude-code/testing'

import type { GithubPr } from '../types'
import { boardSvg, CLOCK_RED, clockSvg, MARK_INKS, PR_INKS, prSvg, SHARE_INKS, shareSvg } from './tab-vectors'
import { tagSvg } from './vectors'

const T0 = Date.parse('2026-10-29T12:00:00Z')
const MIN = 60_000
const WIDE = 700

/** The opacity of each segment of the clock's digits, in the order drawn: 7 for each digit. */
const segmentsOf = (source: string) => [...source.matchAll(/<polygon points="[^"]+" fill="#ff4d42" opacity="([\d.]+)"/g)].map(m => Number(m[1]))

/** The lit segments of each digit, of `abcdefg`, as the clock draws them. */
const LIT = ['abcdef', 'bc', 'abged', 'abgcd', 'fgbc', 'afgcd', 'afgecd', 'abc', 'abcdefg', 'abcdfg']

test('the clock draws the time so far in seven-segment digits, red on a dark panel, and counts by itself', () => {
  const { source, alt } = clockSvg(3 * 3_600_000 + 7 * MIN + 42_000)
  expect(alt).toBe('03:07:42')
  expect(CLOCK_RED).toBe('#ff4d42')
  expect(source).toContain('fill="#131314"')
  // Six digits of seven segments each; a lit one is whole, the others faint.
  const drawn = segmentsOf(source)
  expect(drawn).toHaveLength(42)
  const digits = [...'030742'].map(Number)
  for (const [d, digit] of digits.entries()) {
    const lit = [...'abcdefg'].map(name => ((LIT[digit] ?? '').includes(name) ? 1 : 0.1))
    expect(drawn.slice(d * 7, d * 7 + 7)).toEqual(lit)
  }
  // Two colons of two dots.
  expect(source.match(/width="7" height="7" rx="1"/g)).toHaveLength(4)

  // Each digit turns on its own wheel: the seconds each second, their tens each 10, and so on to the hours' tens.
  const wheels = [...source.matchAll(/animation:t(\d+)a (\d+)s step-end (-?[\d.]+)s infinite/g)].map(m => [Number(m[1]), Number(m[2]), Number(m[3])])
  expect(wheels).toEqual([
    [10, 360_000, -11_262],
    [10, 36_000, -11_262],
    [6, 3600, -462],
    [10, 600, -462],
    [6, 60, -42],
    [10, 10, -2],
  ])
  // A wheel of ten figures has a step for each, and its first again at the end; `a` is dark for 1 and 4.
  expect(source).toContain('@keyframes t10a{0%{opacity:1}10%{opacity:0.1}20%{opacity:1}30%{opacity:1}40%{opacity:0.1}50%{opacity:1}60%{opacity:1}70%{opacity:1}80%{opacity:1}90%{opacity:1}100%{opacity:1}}')
  // A wheel of six figures, for the tens of the seconds and of the minutes.
  expect(source).toContain('@keyframes t6b{0%{opacity:1}16.6667%{opacity:1}33.3333%{opacity:1}50%{opacity:1}66.6667%{opacity:1}83.3333%{opacity:0.1}100%{opacity:1}}')

  // Past 99 hours a third digit stands at the left, with no wheel of its own.
  const long = clockSvg(123 * 3_600_000)
  expect(long.alt).toBe('123:00:00')
  expect(segmentsOf(long.source)).toHaveLength(49)
  expect(long.source.match(/animation:t\d+a /g)).toHaveLength(6)
  // A time before the start reads as zero.
  expect(clockSvg(-5).alt).toBe('00:00:00')
})

test('the token board draws each count on split-flap tiles, with commas, at a tile size that fits its room', () => {
  const lines = [
    ['IN', 1_284_330],
    ['OUT', 2_420_000],
    ['CACHE READ', 187_442_019],
    ['CACHE WRITE', 9_310_400],
  ] as const
  const board = boardSvg('TOKENS', lines, WIDE)
  expect(board.alt).toBe('TOKENS: IN 1,284,330 · OUT 2,420,000 · CACHE READ 187,442,019 · CACHE WRITE 9,310,400')
  // 11 tiles of label and 13 of count for each line, each with its split.
  expect(board.source.match(/height="1.2" fill="#0a0a0a"/g)).toHaveLength(4 * 24)
  // A character for each tile that is not blank: the letters of each label, and the figures and commas of each count.
  const chars = [...board.source.matchAll(/font-weight="700" text-anchor="middle" fill="#f4f4f4"[^>]*>([^<])<\/text>/g)].map(m => m[1]).join('')
  expect(chars).toBe('IN1,284,330OUT2,420,000CACHEREAD187,442,019CACHEWRITE9,310,400')
  expect(board.source).toContain('>TOKENS</text>')
  // The tiles are at their largest in a wide room: the board takes less than the room.
  expect(board.source.startsWith('<svg xmlns="http://www.w3.org/2000/svg" width="624" ')).toBe(true)
  // In a narrow room the tiles are smaller, down to a least size.
  expect(boardSvg('TOKENS', lines, 400).source.startsWith('<svg xmlns="http://www.w3.org/2000/svg" width="390" ')).toBe(true)
  expect(boardSvg('TOKENS', lines, 100).source.startsWith('<svg xmlns="http://www.w3.org/2000/svg" width="312" ')).toBe(true)
  // A count too long for its tiles with commas shows its digits alone.
  expect(boardSvg('TOKENS', [['IN', 1_234_567_890_123]], WIDE).alt).toBe('TOKENS: IN 1234567890123')
})

test('a share bar draws each part as wide as its share, with a key of each part and its percent, on as many lines as it needs', () => {
  const parts = [
    { words: 'Orchestrator', value: 10, ink: 'todo' as const },
    { words: '[STARK-2]', value: 60, ink: SHARE_INKS[0] ?? 'done' },
    { words: '[STARK-3]', value: 30, ink: SHARE_INKS[1] ?? 'review' },
    { words: '[STARK-4]', value: 0, ink: SHARE_INKS[2] ?? 'amber' },
  ]
  const share = shareSvg(parts, WIDE)
  expect(share.alt).toBe('Orchestrator 10% · [STARK-2] 60% · [STARK-3] 30% · [STARK-4] 0%')
  const bars = [...share.source.matchAll(/<rect x="[\d.]+" y="0" width="([\d.]+)" height="14" class="f-(\w+)"\/>/g)].map(m => ({ width: Number(m[1]), ink: m[2] }))
  // A part of nothing draws no bar and no key.
  expect(bars.map(b => b.ink)).toEqual(['todo', 'done', 'review'])
  expect(Math.abs((bars[1]?.width ?? 0) - 2 * (bars[2]?.width ?? 0))).toBeLessThan(0.2)
  expect([...share.source.matchAll(/<tspan dx="5" class="f-label">([^<]+)<\/tspan>/g)].map(m => m[1])).toEqual(['Orchestrator 10%', '[STARK-2] 60%', '[STARK-3] 30%'])
  expect(share.source.match(/<text /g)).toHaveLength(1)

  // Eight parts do not fit one line of a narrow picture: the key goes on.
  const many = shareSvg(Array.from({ length: 8 }, (_, i) => ({ words: `[STARK-8888${i}]`, value: 1, ink: 'done' as const })), 420)
  expect(many.source.match(/<text /g)?.length).toBeGreaterThan(2)
  expect(many.source.match(/<tspan dx="5"/g)).toHaveLength(8)

  // Nothing counted yet: an empty track, and no key.
  const none = shareSvg([{ words: 'Orchestrator', value: 0, ink: 'todo' }], WIDE)
  expect(none.source).toContain('class="f-track"')
  expect(none.source).not.toContain('<tspan')
  expect(none.alt).toBe('Orchestrator 0%')
})

/** A PR opened 120 minutes ago, with a commit before it, three after, and runs on them. */
const pr = (over: Partial<GithubPr> = {}): GithubPr => ({
  number: 449,
  title: 'a PR',
  url: '',
  state: 'OPEN',
  created: T0 - 120 * MIN,
  merged: null,
  closed: null,
  additions: 1,
  deletions: 1,
  commitCount: 4,
  commits: [
    { oid: 'a4', headline: 'h', at: T0 - 25 * MIN, mark: '●' },
    { oid: 'a3', headline: 'h', at: T0 - 50 * MIN, mark: '✓' },
    { oid: 'a2', headline: 'h', at: T0 - 90 * MIN, mark: '✕' },
    { oid: 'a1', headline: 'h', at: T0 - 130 * MIN, mark: null },
  ],
  runs: [
    { name: 'ci', mark: '✓', started: T0 - 49 * MIN, ended: T0 - 41 * MIN },
    { name: 'scan', mark: '✓', started: T0 - 48 * MIN, ended: T0 - 46 * MIN },
    { name: 'ci', mark: '●', started: T0 - 24 * MIN, ended: null },
  ] as unknown as GithubPr['runs'],
  mergeRuns: [],
  ...over,
})

test("a PR's time line draws its commits as dots in their checks' inks, its runs as bars in two lanes, and a ring at its merge", () => {
  const open = prSvg(pr(), T0, WIDE)
  expect(open.alt).toBe('4 commits, 3 runs.')
  // A dashed line from the first commit to the opening, then the PR's own line in its state's ink.
  expect(open.source.match(/class="s-todo" stroke-width="2" stroke-dasharray="4 4"/g)).toHaveLength(1)
  expect(open.source).toContain(`class="s-${PR_INKS.OPEN}" stroke-width="3"`)
  // A dot for each commit: running, passed, failed, and one with no checks.
  expect([...open.source.matchAll(/r="4.5" class="f-(\w+)"/g)].map(m => m[1])).toEqual([MARK_INKS['●'], MARK_INKS['✓'], MARK_INKS['✕'], 'label'])
  // The second run starts while the first still draws: it takes the second lane.
  const bars = [...open.source.matchAll(/<rect x="[\d.]+" y="(\d+)" width="[\d.]+" height="5" rx="2.5" class="f-(\w+)"\/>/g)].map(m => [Number(m[1]), m[2]])
  expect(bars).toEqual([
    [22, 'done'],
    [30, 'done'],
    [22, 'starting'],
  ])
  // An open PR has no ring.
  expect(open.source).not.toContain('r="6.5"')

  const merged = prSvg(pr({ state: 'MERGED', merged: T0 - 10 * MIN }), T0, WIDE)
  expect(merged.source).toContain('r="6.5" fill="none" class="s-merged" stroke-width="3"')
  expect(merged.source).toContain('class="s-merged" stroke-width="3" stroke-linecap="round"')
  expect(prSvg(pr({ state: 'CLOSED', closed: T0 - 10 * MIN }), T0, WIDE).source).toContain('class="s-blocked" stroke-width="3"')

  // A PR with one commit and no run still draws its line, a minute long at the least.
  const bare = prSvg(pr({ commits: [], runs: [], commitCount: 1, created: T0 }), T0, WIDE)
  expect(bare.alt).toBe('1 commit, 0 runs.')
  expect(bare.source).toContain('<line ')
  expect(bare.source).not.toContain('NaN')
})

test("a tag is a soft pill of any ink, and a gray one takes the label's gray for its word", () => {
  expect(tagSvg('merged', 'MERGED').source).toContain('class="t-merged">MERGED</text>')
  expect(tagSvg('todo', 'DRAFT').source).toContain('class="t-label">DRAFT</text>')
  expect(tagSvg('todo', 'DRAFT').alt).toBe('DRAFT')
})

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

test("the clock's figures and the board's characters read at 4.5:1 or more on their own grounds", () => {
  const clock = clockSvg(0).source
  const panel = /<rect width="[\d.]+" height="\d+" rx="10" fill="(#[0-9a-f]{6})"\/>/.exec(clock)?.[1] ?? ''
  expect(contrast(CLOCK_RED, panel)).toBeGreaterThanOrEqual(4.5)

  const board = boardSvg('TOKENS', [['IN', 1]], WIDE).source
  const ink = /font-weight="700" text-anchor="middle" fill="(#[0-9a-f]{6})"/.exec(board)?.[1] ?? ''
  // A character stands on both halves of its tile.
  const halves = [...new Set([...board.matchAll(/rx="2" fill="(#[0-9a-f]{6})"\/>/g)].map(m => m[1] ?? ''))]
  expect(halves).toHaveLength(2)
  for (const half of halves) expect(contrast(ink, half)).toBeGreaterThanOrEqual(4.5)
  // The title and the heads stand on the panel.
  const ground = /<rect width="[\d.]+" height="[\d.]+" rx="8" fill="(#[0-9a-f]{6})"\/>/.exec(board)?.[1] ?? ''
  for (const words of [...board.matchAll(/letter-spacing="[\d.]+"(?: text-anchor="\w+")? fill="(#[0-9a-f]{6})"/g)].map(m => m[1] ?? ''))
    expect(contrast(words, ground)).toBeGreaterThanOrEqual(4.5)
})

test("a share bar's key keeps a name with a character of XML well formed", () => {
  const share = shareSvg([{ words: 'R&D <1>', value: 1, ink: 'done' }], WIDE)
  expect(share.source).toContain('R&amp;D &lt;1&gt; 100%')
  expect(share.alt).toBe('R&D <1> 100%')
})
