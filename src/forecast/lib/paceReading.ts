import type { SavedRead } from '../../model/savedRead.js'
import { periodName, type PeriodName } from './cadence.js'
import { dayMonth, readOn } from './calendarDate.js'
import { counted } from './counted.js'
import {
  calendarDayIn,
  currentPeriod,
  type CurrentPeriod,
  type DatedCounts,
  type PaceFrom,
  type QueryReads,
  type ReadCalendar,
  type SavedPaceReads,
  type SideBySide,
} from './periodCounts.js'
import { completeRead } from './queryRead.js'
import { inUseSides, inUseWindow, type TrackerWindow, type TrackerWindowBound } from './paceWindow.js'
import { paceWindowLines, skippedLine, type WindowLines } from './paceWindowLines.js'
import { pairedPeriods, type PairedPeriod } from './pairedPeriods.js'

// The tracker's reading of pace, from the reads side by side, and the pace the latest read replaced.

/**
 * The tracker's reading of pace: up to the 8 most recent whole periods its reads reach, at the milestone's cadence,
 * the current one left out and quiet ones 0, leaving out the quiet periods before the first finished ticket.
 */
export interface PaceReading {
  /** The finished tickets in each period counted, oldest first; empty with nothing finished in any period read. */
  window: DatedCounts
  /** The periods the EM skipped that the window reaches back past, oldest first, with what each finished. */
  skipped: DatedCounts
  /** What bounds the window: its reach, the first finished ticket, or, empty, nothing finished or every period skipped. */
  bound: TrackerWindowBound
  /** Whose finished tickets they are: comparable work's, or the milestone's own. */
  from: PaceFrom
  /**
   * With comparable work finishing no tickets in the periods read (#521), or giving fewer periods than the milestone's
   * own (#636), that pace is the milestone's own instead, and why: "Pace is the milestone’s own: comparable work (spike)
   * finished no tickets in the 8 weeks read, so its pace can’t be the basis.", "Pace is the milestone’s own: comparable
   * work (spike) gives 2 weeks, fewer than its own 8."; none otherwise.
   */
  fellBack: string | undefined
  /** With pace from comparable work, what is said of it when it gives too few periods; none with the milestone's own (#636). */
  comparableWork: ComparableWorkBasis | undefined
  /** Every period the reads reach whole, oldest first, the milestone's own beside comparable work's, each labelled once. */
  paired: PairedPeriod[]
  /** What the window's bound says of it: its periods, and with none counted, what stops a forecast. */
  said: WindowLines
  /**
   * With periods skipped, which, and what the window counts instead: "2 skipped (12 Oct, 19 Oct), reaching back to
   * w/c 31 Aug"; none with none skipped.
   */
  skippedLine: string | undefined
  /**
   * The current period, left out of pace until it ends, with the tickets the read pace comes from finished in it so
   * far: "This week, from 9 Nov, counts once it ends: 2 finished so far." Read before it began, that the periods
   * since count only what finished by then (#390).
   */
  current: string
  /** When the read pace comes from was read, in the EM's time zone: "4 Nov 09:12". */
  readOn: string
  /** The same instant in UTC, as the EM's opening of the reading is kept by (`SeenReads`). */
  readAt: string
  /**
   * The counts pace showed before the latest read replaced the one before it, on the day that one was read; none
   * before a second read, nor when the read changed nothing.
   */
  was: WasPace | undefined
}

/** Comparable work as pace's basis: as it is named, "comparable work (spike)", and whether adding the milestone to it would count more. */
export interface ComparableWorkBasis {
  named: string
  /** Whether the milestone query's read finished tickets that comparable work's doesn't hold. */
  leavesOutOwn: boolean
}

/** The pace the latest read replaced: "was 5, 6, 8 on 28 Oct 09:05". */
export interface WasPace {
  counts: number[]
  /** When the read it came from was made, in the EM's time zone: "28 Oct 09:05". */
  readOn: string
}

/** The tracker's reading of pace, from the reads side by side and the pace window cut from them: the periods it counts and how they are bounded. */
export function readingOf(
  saved: SavedPaceReads,
  { counts, sides, window: cut }: { counts: DatedCounts; sides: SideBySide; window: TrackerWindow },
  tracker: string,
  of: ReadCalendar,
): PaceReading | undefined {
  const fromReads = sides.from === 'milestone' ? saved.milestone : saved.comparableWork
  const paceRead = fromReads?.latest
  if (!paceRead || of.startDate === undefined) return undefined
  const { periods: window, skipped, bound, endsOn } = cut
  const period = periodName(of.cadence)
  return {
    window,
    skipped,
    bound,
    from: sides.from,
    fellBack: fellBackSaid(sides, saved.picks, period, window.counts.length),
    comparableWork: sides.from === 'comparableWork' ? { named: comparableWorkNamed(saved.picks), leavesOutOwn: leavesOutOwn(saved, paceRead) } : undefined,
    paired: pairedPeriods(sides),
    said: paceWindowLines(bound, { tracker, period, window, sides, counts }, endsOn),
    skippedLine: skippedLine(skipped, { window, bound }, period, tracker),
    current: currentSaid(currentPeriod(paceRead, windowReads(saved), { ...of, startDate: of.startDate }), period),
    readOn: readOn(paceRead.readAt, of.timeZone),
    readAt: paceRead.readAt,
    was: fromReads && wasPace(saved, fromReads, sides.from, window.counts, of),
  }
}

/**
 * That pace fell back to the milestone's own, comparable work finishing no tickets in the periods both reads reach
 * (`sideBySide`), or giving fewer than the `own` periods counted (`inUseSides`), naming comparable work by its picks;
 * none when pace is comparable work's, or there is none to fall back from.
 */
function fellBackSaid(sides: SideBySide, picks: SavedPaceReads['picks'], period: PeriodName, own: number): string | undefined {
  const periods = sides.comparableWork?.counts.length ?? 0
  if (sides.from !== 'milestone' || periods === 0) return undefined
  if (sides.comparableWorkPeriods !== undefined) {
    return `Pace is the milestone’s own: ${comparableWorkNamed(picks)} gives ${counted(sides.comparableWorkPeriods, period)}, fewer than its own ${own}.`
  }
  return `Pace is the milestone’s own: ${comparableWorkNamed(picks)} finished no tickets in the ${counted(periods, period)} read, so its pace can’t be the basis.`
}

/** Comparable work, named by its picks: "comparable work (spike, bugs)"; by none with its query edited by hand. */
function comparableWorkNamed(picks: SavedPaceReads['picks']): string {
  return picks.length === 0 ? 'comparable work' : `comparable work (${picks.map(({ name }) => name).join(', ')})`
}

/** Whether the milestone query's latest read, if complete, finished tickets that comparable work's read (`comparable`) doesn't hold. */
function leavesOutOwn({ milestone }: SavedPaceReads, comparable: SavedRead): boolean {
  const held = new Set(comparable.tickets.map(({ id }) => id))
  return completeRead(milestone?.latest)?.tickets.some(({ id, finishedAt }) => finishedAt !== undefined && !held.has(id)) ?? false
}

/**
 * The current period, as the reading's line says it: "This sprint, from 9 Nov, counts once it ends: none finished so
 * far."; read before it began, the periods waiting for a read.
 */
function currentSaid(current: CurrentPeriod, period: PeriodName): string {
  const counts = `This ${period}, from ${dayMonth(current.start)}, counts once it ends`
  if (!('waiting' in current)) return `${counts}: ${current.finished === 0 ? 'none' : current.finished} finished so far.`
  const { from, periods, readOn } = current.waiting
  const [which, they] = periods === 1 ? [`The ${period} of`, 'it'] : [`The ${period}s from`, 'they']
  return `${counts}. ${which} ${dayMonth(from)} count${periods === 1 ? 's' : ''} once read again: the last read, on ${dayMonth(readOn)}, came before ${they} ended.`
}

/** The reads the window ends at, the oldest's period left out: the complete latest reads of the milestone query and comparable work. */
function windowReads({ milestone, comparableWork }: SavedPaceReads): SavedRead[] {
  return [completeRead(milestone?.latest), completeRead(comparableWork?.latest)].filter((read) => read !== undefined)
}

/** The same counts, in the same order; never with none to compare. */
export function sameCounts(some: readonly number[], others: readonly number[] | undefined): boolean {
  return others !== undefined && some.length === others.length && some.every((count, period) => count === others[period])
}

/**
 * The counts pace showed before its query's latest read: from the read that one replaced, as pace counted them on the
 * day it was made. None when they are the counts pace shows, nor when the latest read, on its own day, counts the same:
 * the read changed nothing. Pace that came from the other query then gives none.
 */
function wasPace(saved: SavedPaceReads, { query, latest, previous }: QueryReads, from: PaceFrom, counts: number[], of: ReadCalendar): WasPace | undefined {
  if (!latest || !previous) return undefined
  const was = countsAsThen(saved, query, previous, from, of)
  if (!was || sameCounts(was, counts) || sameCounts(was, countsAsThen(saved, query, latest, from, of))) return undefined
  return { counts: was, readOn: readOn(previous.readAt, of.timeZone) }
}

/** The counts pace showed with `read` as the query's, on the day it was made; none had pace come from the other query. */
function countsAsThen(saved: SavedPaceReads, query: string, read: SavedRead, from: PaceFrom, of: ReadCalendar): number[] | undefined {
  const asThen = (reads: QueryReads | undefined) => reads && (reads.query === query ? { ...reads, latest: read } : reads)
  const then = inUseSides(
    { ...saved, milestone: asThen(saved.milestone), comparableWork: asThen(saved.comparableWork) },
    { ...of, today: calendarDayIn(of.timeZone)(read.readAt) },
  )
  return then && then.sides.from === from ? inUseWindow(then.counts, then.sides, of.paceWindow.skippedPeriods).periods.counts : undefined
}
