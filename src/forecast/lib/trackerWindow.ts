import type { PeriodName } from './cadence.js'
import { dayMonth } from './calendarDate.js'
import { counted } from './counted.js'
import { REACH_DAYS, TRACKER_PERIODS } from './queryRead.js'
import type { DatedCounts, SideBySide } from './periodCounts.js'

// The tracker's pace window: the periods it counts, the skipped ones it reaches back past, and what its bound says.

/**
 * What bounds the tracker's window: it is `full`, at `TRACKER_PERIODS`; or shorter, as the periods the reads reach run
 * out (`reach`), or as the quiet periods before the first finished ticket are left out (`firstFinished`); or empty,
 * with every period the reads reach skipped (`everySkipped`), with every one that finished something skipped
 * (`everyFinishedSkipped`), or with `nothingFinished` in any of them.
 */
export type TrackerWindowBound = 'full' | 'reach' | 'firstFinished' | 'nothingFinished' | 'everySkipped' | 'everyFinishedSkipped'

/**
 * What a bound says of the window: its periods, as the reading's line says them; whether they are bars to show; with
 * the quiet periods before the first finished ticket left out, from when; and with none counted, the problem that
 * stops a forecast; with finished comparable work ending it, to when.
 */
export interface BoundSaid {
  periods: string
  bars: boolean
  firstFinished?: string
  /** With finished comparable work ending the window, where: "To the last finished ticket, 15 Nov: comparable work has no open tickets." */
  lastFinished?: string
  problem?: string
}

/**
 * The pace window of a basis (the milestone's own, comparable work, or a candidate for it), which every pace the app
 * shows of it is over: the periods counted, the skipped ones it reaches back past, and what bounds it; with it ending
 * at an ended basis's last finished ticket, that ticket's day; and where it starts, ends and reaches back to.
 */
export interface TrackerWindow {
  window: DatedCounts
  skipped: DatedCounts
  bound: TrackerWindowBound
  lastFinished: string | undefined
  /** The first day of its first period counted; none with none counted. */
  start: string | undefined
  /** The first day of its last period counted; none with none counted. */
  end: string | undefined
  /** The first day of the earliest whole period the reads reach, which it can reach back to; none with none read. */
  reach: string | undefined
}

/**
 * The tracker's periods the pace counts, oldest first: of `pace` (every whole period its reads reach, the current one
 * left out), up to the `TRACKER_PERIODS` most recent, quiet ones 0, leaving out the quiet periods before the first
 * with a ticket finished in `pace`'s own read: with pace from comparable work, the milestone query's earlier finished
 * tickets don't start it (#509). With pace from comparable work that has no open tickets, it ends at the period of its last finished ticket (`comparableWorkEnds`), leaving out those after:
 * nothing comparable was left to finish (#411). A period the EM skipped (its start in `skipped`) isn't counted: the
 * window reaches back past it, so the one before counts instead. And what bounds it.
 */
export function trackerWindow(pace: DatedCounts, { comparableWorkEnds }: Pick<SideBySide, 'comparableWorkEnds'>, skipped: readonly string[]): TrackerWindow {
  const { counts, starts } = pace
  const ends = comparableWorkEnds && starts.includes(comparableWorkEnds.start) ? comparableWorkEnds : undefined
  const last = ends ? starts.indexOf(ends.start) : counts.length - 1
  const isSkipped = (period: number): boolean => skipped.includes(starts[period]!)
  const finishedIn = (period: number): boolean => counts[period]! > 0
  const first = starts.findIndex((_, period) => period <= last && finishedIn(period) && !isSkipped(period))
  const passed: number[] = []
  const kept: number[] = []
  // the most recent first, back to the first finished ticket's period, passing over skipped ones
  for (let period = last; period >= Math.max(first, 0) && kept.length < TRACKER_PERIODS; period--) {
    if (isSkipped(period)) passed.unshift(period)
    else if (first >= 0) kept.unshift(period)
  }
  const dated = (periods: number[]): DatedCounts => ({ counts: periods.map((period) => counts[period]!), starts: periods.map((period) => starts[period]!) })
  const skips = dated(passed)
  const reach = starts[0]
  if (first < 0) {
    const bound = passed.length > 0 && passed.length === last + 1 ? 'everySkipped' : passed.some(finishedIn) ? 'everyFinishedSkipped' : 'nothingFinished'
    return { window: dated([]), skipped: skips, bound, lastFinished: undefined, start: undefined, end: undefined, reach }
  }
  const bound = kept.length === TRACKER_PERIODS ? 'full' : first > 0 ? 'firstFinished' : 'reach'
  const window = dated(kept)
  return { window, skipped: skips, bound, lastFinished: ends?.day, start: window.starts[0], end: window.starts.at(-1), reach }
}

/**
 * The milestone's own pace window, beside the reads (`sides`): over the periods since its start date, as when pace is
 * its own, whichever read pace comes from. None while the milestone query's read is incomplete.
 */
export function milestoneOwnWindow(
  { milestone, beforeStart, unread }: Pick<SideBySide, 'milestone' | 'beforeStart' | 'unread'>,
  skipped: readonly string[],
): TrackerWindow | undefined {
  if (!milestone) return undefined
  // since its start date, in the periods its read reaches
  const from = Math.max(beforeStart, unread)
  const own = { counts: milestone.counts.slice(from), starts: milestone.starts.slice(from) }
  return trackerWindow(own, { comparableWorkEnds: undefined }, skipped)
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
 * What the window says of itself: what its bound says (`BOUND_SAID`), and, ending at finished comparable work's last
 * ticket on `lastFinished`, that it stops there, its periods no longer the last.
 */
export function windowSaid(bound: TrackerWindowBound, facts: BoundFacts, lastFinished: string | undefined): BoundSaid {
  const said = BOUND_SAID[bound](facts)
  if (lastFinished === undefined) return said
  const periods = bound === 'full' ? counted(TRACKER_PERIODS, facts.period) : said.periods
  return { ...said, periods, lastFinished: `To the last finished ticket, ${dayMonth(lastFinished)}: comparable work has no open tickets.` }
}

/** What each bound says of the window, in one place: the reading's line, and the problem when it leaves no pace. */
const BOUND_SAID: Record<TrackerWindowBound, (facts: BoundFacts) => BoundSaid> = {
  full: ({ period }) => ({ periods: `last ${counted(TRACKER_PERIODS, period)}`, bars: true }),
  firstFinished: ({ period, window }) => ({
    periods: counted(window.counts.length, period),
    bars: true,
    firstFinished: `From the first finished ticket, ${dayMonth(window.starts[0]!)}.`,
  }),
  // the fixed reach, not the tracker's history, bounds it: skips reach the window past it (#516)
  reach: ({ period, window, sides }) => {
    const periods = counted(window.counts.length, period)
    if (finishedBeforeStart(sides) !== undefined) return { periods: `${periods} · since the start date`, bars: true }
    return { periods: `${periods} · the read reaches back to ${periodOf(period, window.starts[0]!)}`, bars: true }
  },
  // with nothing finished there are no bars
  nothingFinished: ({ tracker, period, counts, sides }) => {
    const before = finishedBeforeStart(sides)
    if (before === undefined) {
      return {
        periods: `nothing finished in the ${counted(counts.counts.length, period)} ${tracker} reads`,
        bars: false,
        problem: `${tracker} has no finished tickets in the ${period}s it read, so there is no pace. Type counts, or switch pace to the range.`,
      }
    }
    // what finished before the start date is said, not hidden: it isn't that the tracker finished nothing (#405)
    const ended = counts.counts.length > 0
    const finishedBefore = before === 0 ? '' : `: the ${counted(before, 'ticket')} ${tracker} finished before it ${before === 1 ? 'doesn’t' : 'don’t'} count`
    // comparable work that finished nothing is already added, so it isn't offered again
    const advice = `${sides.comparableWork === undefined ? 'Add comparable work, type counts' : 'Type counts'}, or switch pace to the range.`
    return {
      periods: `${ended ? `nothing finished in the ${counted(counts.counts.length, period)} since the start date` : `no ${period} since the start date has ended`} · ${tracker} finished ${before === 0 ? 'none' : before} before it`,
      bars: false,
      problem: `The milestone’s own pace counts only the ${period}s since its start date, and ${ended ? 'nothing finished in them' : 'none has ended yet'}${finishedBefore}. ${advice}`,
    }
  },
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
 * With the milestone's own pace, which counts only the periods since its start date, the tickets its read finished in
 * the periods it reaches before that date; none when pace is comparable work's, or the read reaches none before it.
 */
function finishedBeforeStart(sides: SideBySide): number | undefined {
  if (sides.from !== 'milestone' || sides.beforeStart === 0) return undefined
  return sides.milestone.counts.slice(0, sides.beforeStart).reduce((sum, count) => sum + count, 0)
}

/**
 * The skipped periods the window reaches back past, and what it counts instead: "2 skipped (12 Oct, 19 Oct), reaching
 * back to w/c 31 Aug"; short of 8 as they reach it past the fixed reach (`reach`, not the start date), the shortfall:
 * "…, reaching past the 26 weeks read, so pace counts 6 of 8", or else "…, and GitHub has no earlier weeks to count
 * instead"; "…, so no weeks count".
 */
export function skippedLine(
  skipped: DatedCounts,
  { window, bound, sides }: Pick<TrackerWindow, 'window' | 'bound'> & { sides: SideBySide },
  period: PeriodName,
  tracker: string,
): string | undefined {
  if (skipped.starts.length === 0) return undefined
  const which = `${skipped.starts.length} skipped (${skipped.starts.map(dayMonth).join(', ')})`
  const first = window.starts[0]
  if (first === undefined) return `${which}, so no ${period}s count`
  const short = window.starts.length < TRACKER_PERIODS
  if (short && bound === 'reach' && finishedBeforeStart(sides) === undefined) {
    return `${which}, reaching past the ${counted(REACH_DAYS / 7, 'week')} read, so pace counts ${window.starts.length} of ${TRACKER_PERIODS}`
  }
  if (short) return `${which}, and ${tracker} has no earlier ${period}s to count instead`
  return `${which}, reaching back to ${periodOf(period, first)}`
}

/** The period starting on `start`, as the reading's lines name it: "w/c 31 Aug", "the sprint of 31 Aug". */
function periodOf(period: PeriodName, start: string): string {
  return `${period === 'week' ? 'w/c' : 'the sprint of'} ${dayMonth(start)}`
}
