import type { SavedRead } from '../../model/savedRead.js'
import { lastFinish, TRACKER_PERIODS } from './queryRead.js'
import {
  calendarDayIn,
  endsOf,
  finishesPerPeriod,
  sideBySide,
  wholePeriods,
  type ComparableWorkEnds,
  type DatedCounts,
  type ReadCalendar,
  type SavedPaceReads,
  type SideBySide,
} from './periodCounts.js'

// The pace window of a basis, worked out here alone: the pace in use's, the milestone's own, and a candidate's or a
// pick's. Its saying, the reading's lines and the problem with none counted, is paceWindowLines.ts's.

/**
 * What bounds the tracker's window: it is `full`, at `TRACKER_PERIODS`; or shorter, as the periods the reads reach run
 * out (`reach`), or as the quiet periods before the first finished ticket are left out (`firstFinished`); or empty,
 * with every period the reads reach skipped (`everySkipped`), with every one that finished something skipped
 * (`everyFinishedSkipped`), or with `nothingFinished` in any of them.
 */
export type TrackerWindowBound = 'full' | 'reach' | 'firstFinished' | 'nothingFinished' | 'everySkipped' | 'everyFinishedSkipped'

/**
 * The pace window of a basis (the milestone's own, comparable work, or a candidate for it), which every pace the app
 * shows of it is over: the periods counted, the skipped ones it reaches back past, and what bounds it; with it ending
 * at an ended basis's last finished ticket, that ticket's day; and where it starts and ends.
 */
export interface TrackerWindow {
  /** The periods counted, oldest first, with the tickets finished in each. */
  periods: DatedCounts
  skipped: DatedCounts
  bound: TrackerWindowBound
  /** With an ended basis's window ending at its last finished ticket, that ticket's calendar day; none otherwise. */
  endsOn: string | undefined
  /** The first day of its first period counted; none with none counted. */
  start: string | undefined
  /** The first day of its last period counted; none with none counted. */
  end: string | undefined
}

/**
 * The tracker's periods the pace counts, oldest first: of `pace` (every whole period its reads reach, the current one
 * left out), up to the `TRACKER_PERIODS` most recent, quiet ones 0, leaving out the quiet periods before the first
 * with a ticket finished in `pace`'s own read: with pace from comparable work, the milestone query's earlier finished
 * tickets don't start it (#509). With pace from a basis that has no open tickets, it ends at the period of its last
 * finished ticket (`ends`), leaving out those after: nothing comparable was left to finish (#411). A period the EM
 * skipped (its start in `skipped`) isn't counted: the window reaches back past it, so the one before counts instead.
 * And what bounds it.
 */
export function trackerWindow(pace: DatedCounts, ends: ComparableWorkEnds | undefined, skipped: readonly string[]): TrackerWindow {
  const { counts, starts } = pace
  const endsIn = ends && starts.includes(ends.start) ? ends : undefined
  const last = endsIn ? starts.indexOf(endsIn.start) : counts.length - 1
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
  if (first < 0) {
    const bound = passed.length > 0 && passed.length === last + 1 ? 'everySkipped' : passed.some(finishedIn) ? 'everyFinishedSkipped' : 'nothingFinished'
    return { periods: dated([]), skipped: skips, bound, endsOn: undefined, start: undefined, end: undefined }
  }
  const bound = kept.length === TRACKER_PERIODS ? 'full' : first > 0 ? 'firstFinished' : 'reach'
  const periods = dated(kept)
  return { periods, skipped: skips, bound, endsOn: endsIn?.day, start: periods.starts[0], end: periods.starts.at(-1) }
}

/**
 * The reads side by side as pace uses them (`sideBySide`): from comparable work only when its window counts at least as
 * many periods as the milestone's own would, so finished tickets the milestone has are never left out for a shorter
 * basis (#636); passed over, how many it counts is said beside the milestone's own.
 */
export function inUseSides(saved: SavedPaceReads, of: ReadCalendar): { counts: DatedCounts; sides: SideBySide } | undefined {
  const comparable = sideBySide(saved, of)
  if (comparable?.sides.from !== 'comparableWork') return comparable
  const own = sideBySide(saved, of, 'milestone')
  if (own?.sides.from !== 'milestone') return comparable
  const skipped = of.paceWindow.skippedPeriods
  const comparablePeriods = trackerWindow(comparable.counts, comparable.sides.comparableWorkEnds, skipped).periods.counts.length
  const ownPeriods = trackerWindow(own.counts, undefined, skipped).periods.counts.length
  return comparablePeriods >= ownPeriods ? comparable : { ...own, sides: { ...own.sides, comparableWorkPeriods: comparablePeriods } }
}

/** The window of the basis pace is in use from (`sideBySide`'s `counts`), as the reads side by side end it. */
export function inUseWindow(counts: DatedCounts, sides: Pick<SideBySide, 'comparableWorkEnds'>, skipped: readonly string[]): TrackerWindow {
  return trackerWindow(counts, sides.comparableWorkEnds, skipped)
}

/**
 * The milestone's own pace window, from the team's saved reads: over the periods its read reaches, whatever its start
 * date (#636), as when pace is its own, whichever read pace comes from. None while the milestone query's
 * read is incomplete, or before the milestone has a start date.
 */
export function milestoneOwnWindow(saved: SavedPaceReads, of: ReadCalendar): TrackerWindow | undefined {
  const sides = sideBySide(saved, of)?.sides
  if (!sides?.milestone) return undefined
  // in the periods its read reaches
  const own = { counts: sides.milestone.counts.slice(sides.unread), starts: sides.milestone.starts.slice(sides.unread) }
  return trackerWindow(own, undefined, of.paceWindow.skippedPeriods)
}

/** A candidate's or a pick's pace window: with the ids of the tickets it counts, and the day it last finished one. */
export interface ReadWindow extends TrackerWindow {
  /** The ids of the read's finished tickets in the periods the window counts. */
  ids: string[]
  /** The calendar day, in the EM's time zone, the read last finished a ticket; none when it finished none. */
  lastFinished: string | undefined
}

/**
 * A candidate's or a pick's pace window, as comparable work's would be: every whole period its read reaches, laid
 * from today before the milestone has a start date, from its first finished ticket, to its last once it has ended,
 * passing over the milestone's skipped periods; each finish placed in its period once, so its count and the ids it
 * counts agree.
 */
export function readWindow(read: SavedRead, of: ReadCalendar): ReadWindow {
  const laid = { ...of, startDate: of.startDate ?? of.today }
  const periods = { ...laid, ...wholePeriods([read], laid) }
  const { ids, starts } = finishesPerPeriod(read, periods)
  const window = trackerWindow({ counts: ids.map((each) => each.length), starts }, endsOf(read, periods), of.paceWindow.skippedPeriods)
  const counted = new Set(window.periods.starts)
  const last = lastFinish(read)
  return {
    ...window,
    ids: starts.flatMap((start, period) => (counted.has(start) ? ids[period]! : [])),
    lastFinished: last && calendarDayIn(of.timeZone)(last.at),
  }
}
