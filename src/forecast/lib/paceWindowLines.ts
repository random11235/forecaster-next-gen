import type { PeriodName } from './cadence.js'
import { dayMonth } from './calendarDate.js'
import { counted } from './counted.js'
import { REACH_DAYS, TRACKER_PERIODS } from './queryRead.js'
import type { DatedCounts, SideBySide } from './periodCounts.js'
import type { TrackerWindow, TrackerWindowBound } from './paceWindow.js'

// What the tracker's pace window (paceWindow.ts) says of itself: the reading's lines, and what its bound says.

/**
 * What a bound says of the window: its periods, as the reading's line says them; whether they are bars to show; with
 * the quiet periods before the first finished ticket left out, from when; and with none counted, the problem that
 * stops a forecast; with finished comparable work ending it, to when.
 */
export interface WindowLines {
  periods: string
  bars: boolean
  firstFinished?: string
  /** With finished comparable work ending the window, where: "To the last finished ticket, 15 Nov: comparable work has no open tickets." */
  lastFinished?: string
  problem?: string
}

/** What a bound is said from: the tracker, the milestone's period, the window, the reads side by side and the counts pace comes from. */
export interface BoundFacts {
  tracker: string
  period: PeriodName
  window: DatedCounts
  sides: SideBySide
  counts: DatedCounts
}

/**
 * What the window says of itself: what its bound says (`BOUND_LINES`), and, ending at finished comparable work's last
 * ticket on `endsOn`, that it stops there, its periods no longer the last.
 */
export function paceWindowLines(bound: TrackerWindowBound, facts: BoundFacts, endsOn: string | undefined): WindowLines {
  const said = BOUND_LINES[bound](facts)
  if (endsOn === undefined) return said
  const periods = bound === 'full' ? counted(TRACKER_PERIODS, facts.period) : said.periods
  return { ...said, periods, lastFinished: `To the last finished ticket, ${dayMonth(endsOn)}: comparable work has no open tickets.` }
}

/** What each bound says of the window, in one place: the reading's line, and the problem when it leaves no pace. */
const BOUND_LINES: Record<TrackerWindowBound, (facts: BoundFacts) => WindowLines> = {
  full: ({ period }) => ({ periods: `last ${counted(TRACKER_PERIODS, period)}`, bars: true }),
  firstFinished: ({ period, window }) => ({
    periods: counted(window.counts.length, period),
    bars: true,
    firstFinished: `From the first finished ticket, ${dayMonth(window.starts[0]!)}.`,
  }),
  // the fixed reach, not the tracker's history, bounds it: skips reach the window past it (#516)
  reach: ({ period, window }) => ({
    periods: `${counted(window.counts.length, period)} · the read reaches back to ${periodOf(period, window.starts[0]!)}`,
    bars: true,
  }),
  // with nothing finished there are no bars
  nothingFinished: ({ tracker, period, counts }) => ({
    periods: `nothing finished in the ${counted(counts.counts.length, period)} ${tracker} reads`,
    bars: false,
    problem: `${tracker} has no finished tickets in the ${period}s it read, so there is no pace. Type counts, or switch pace to the range.`,
  }),
  // with every period skipped, the bars show the gaps to count again
  everySkipped: ({ tracker, period }) => ({
    periods: `every ${period} skipped`,
    bars: true,
    problem: `Every ${period} is skipped, so ${tracker} gives no pace. Count a ${period} again, or use typed counts or the range.`,
  }),
  everyFinishedSkipped: ({ tracker, period }) => ({
    periods: `every ${period} that finished something skipped`,
    bars: true,
    problem: `Every ${period} that finished something is skipped, so ${tracker} gives no pace. Count a ${period} again, or use typed counts or the range.`,
  }),
}

/**
 * The skipped periods the window reaches back past, and what it counts instead: "2 skipped (12 Oct, 19 Oct), reaching
 * back to w/c 31 Aug"; short of 8 as they reach it past the fixed reach (`reach`, not the start date), the shortfall:
 * "…, reaching past the 26 weeks read, so pace counts 6 of 8", or else "…, and GitHub has no earlier weeks to count
 * instead"; "…, so no weeks count".
 */
export function skippedLine(
  skipped: DatedCounts,
  { window, bound }: Pick<TrackerWindow, 'bound'> & { window: DatedCounts },
  period: PeriodName,
  tracker: string,
): string | undefined {
  if (skipped.starts.length === 0) return undefined
  const which = `${skipped.starts.length} skipped (${skipped.starts.map(dayMonth).join(', ')})`
  const first = window.starts[0]
  if (first === undefined) return `${which}, so no ${period}s count`
  const short = window.starts.length < TRACKER_PERIODS
  if (short && bound === 'reach') {
    return `${which}, reaching past the ${counted(REACH_DAYS / 7, 'week')} read, so pace counts ${window.starts.length} of ${TRACKER_PERIODS}`
  }
  if (short) return `${which}, and ${tracker} has no earlier ${period}s to count instead`
  return `${which}, reaching back to ${periodOf(period, first)}`
}

/** The period starting on `start`, as the reading's lines name it: "w/c 31 Aug", "the sprint of 31 Aug". */
function periodOf(period: PeriodName, start: string): string {
  return `${period === 'week' ? 'w/c' : 'the sprint of'} ${dayMonth(start)}`
}
