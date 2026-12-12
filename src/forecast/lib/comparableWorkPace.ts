import type { MilestoneInputs } from '../../model/milestoneInputs.js'
import type { TeamQueries } from '../../storage/storage.js'
import { periodName } from './cadence.js'
import type { PeriodName } from './cadence.js'
import {
  finishedInWindow,
  milestoneOwnWindow,
  paceCalendar,
  paceOf,
  savedPaceReads,
  type PaceClock,
  type PaceFrom,
  type ReadCalendar,
  type SavedPaceReads,
} from './pace.js'
import { completeRead } from './queryRead.js'
import type { TrackerWindow } from './trackerWindow.js'
import { COMPARABLE_WORK } from './stepQuery.js'
import { cadenceOverLimit } from './paceInUse.js'
import { medianOf, paceVersusMilestoneOwn, type PaceVersus } from './paceVersusOwn.js'

/** The pace in use: where it comes from, and its median and range a period. */
export interface PaceInUse {
  from: PaceFrom
  median: number
  low: number
  high: number
}

/** One period, as the step pairs it: the milestone's own finished tickets beside comparable work's, if it has a query. */
export interface PairedPeriod {
  /** The period's first day. */
  start: string
  /** None while the milestone query's read is incomplete, or in a period it doesn't reach (`milestoneUnread`). */
  milestone?: number
  /** The milestone query's read doesn't reach the period, laid from comparable work's reaching further back. */
  milestoneUnread?: true
  /** None with no comparable-work query, or no complete read of it. */
  comparableWork?: number
  /** The period comes before the milestone's start date, so its own count isn't its pace. */
  beforeStart: boolean
  /** The EM skipped it: the pace window reaches back past it, and it shows as a gap. */
  skipped?: true
}

/** One of comparable work's picks, by its own read: what its chip shows. */
export interface PickPace {
  /** The pick's query, which names it among the picks. */
  query: string
  /** Its finished tickets in each period of its own pace window, oldest first, as its candidate chip showed them. */
  strip: number[]
  /** How many it finished in that window. */
  finished: number
  /** With several picks, how many of those no other pick's read has; none while any pick has no complete read. */
  onlyHere?: number
}

/** How many periods the step pairs, the most recent, with nothing finished in them: no pace window to pair. */
export const PAIRED_PERIODS = 8

/** How the pace in use compares with the milestone's own so far: `versus` it, over how many periods of its own, at what median. */
export interface OwnComparison {
  versus: PaceVersus
  ownPeriods: number
  /** None when the milestone has no period of its own yet. */
  ownMedian?: number
}

/**
 * What the Comparable work step leads with: the pace in use, and how far it is from the milestone's own so far, each
 * also as the step says it.
 */
export interface ComparableWorkPace {
  /** None until pace has a period to count. */
  inUse?: PaceInUse
  /** How the pace in use compares with the milestone's own; none when it is the milestone's own, or that is unknown. */
  comparison?: OwnComparison
  /**
   * The pace window's periods, and the skipped ones it reaches back past, oldest first, as the Inputs screen's bars show
   * them; with nothing finished, and so no window, the last `PAIRED_PERIODS` whole periods the reads reach.
   */
  periods: PairedPeriod[]
  /**
   * Why comparable work's query isn't used, beside its read: its complete read finished nothing in the whole periods
   * read. None when it is used, or has no complete read.
   */
  flag?: string
  /** A cadence saved over the limit, as the Inputs screen says it beside pace (`cadenceOverLimit`); none within it. */
  overLimit?: string
  /** Comparable work's picks, in the order picked, each that has a complete read of its own. */
  picks: PickPace[]
  said: {
    /** "2 a week". */
    inUse?: string
    /** "pace, from comparable work, range 1–2". */
    from?: string
    /** "↓ 1.5 a week slower than the milestone’s own so far (3.5 a week)". */
    comparison?: string
  }
}

/**
 * The Comparable work step's pace, which its view leads with (`queryStepView`), from the team's saved reads in the
 * target `queries` keeps them in (`paceOf`), asking the tracker nothing, for the milestone's `inputs` on its clock. None
 * before the milestone has a start date and a complete read of its query.
 */
export function comparableWorkPace(
  queries: TeamQueries,
  inputs: MilestoneInputs | undefined,
  teamId: string,
  { today, timeZone }: PaceClock,
): ComparableWorkPace | undefined {
  if (!inputs) return undefined
  const saved = savedPaceReads(queries, teamId)
  const calendar = { ...paceCalendar(inputs, today), timeZone }
  const { window, sideBySide: reads } = paceOf({ ...calendar, reads: { saved } })
  if (!window || !reads) return undefined
  const period = periodName(inputs.cadenceDays)
  const overLimit = cadenceOverLimit(inputs.cadenceDays)
  // the pace window, as the Inputs screen and the forecast take it
  const { counts } = window.window
  const inUse: PaceInUse | undefined =
    counts.length === 0 ? undefined : { from: reads.from, median: medianOf(counts), low: Math.min(...counts), high: Math.max(...counts) }
  // the milestone's own over its own window, as its pace would be
  const own = milestoneOwnWindow(reads, inputs.paceWindow.skippedPeriods)?.window.counts ?? []
  const comparison: OwnComparison | undefined =
    inUse && reads.from === 'comparableWork' && reads.milestone
      ? { versus: paceVersusMilestoneOwn(inUse.median, own), ownPeriods: own.length, ...(own.length > 0 && { ownMedian: medianOf(own) }) }
      : undefined
  const { milestone, comparableWork, beforeStart, unread } = reads
  // the read pace comes from lays out the periods; both reads are laid the same
  const laid = reads.from === 'milestone' ? reads.milestone : reads.comparableWork
  const periods = laid.starts.map((start, at) => ({
    start,
    ...(milestone && (at < unread ? { milestoneUnread: true as const } : { milestone: milestone.counts[at]! })),
    ...(comparableWork && { comparableWork: comparableWork.counts[at]! }),
    beforeStart: at < beforeStart,
  }))
  return {
    ...(inUse && { inUse }),
    ...(comparison && { comparison }),
    ...(comparableWork && reads.from === 'milestone' && { flag: notUsedFlag(periods.length, period) }),
    ...(overLimit && { overLimit }),
    periods: inWindow(periods, window),
    picks: picksPace(saved, calendar),
    said: {
      ...(inUse && { inUse: perPeriod(inUse.median, period), from: `pace, from ${FROM_SAID[inUse.from]}, range ${range(inUse)}` }),
      ...(comparison && { comparison: comparisonSaid(comparison, period) }),
    },
  }
}

/**
 * The periods `window` counts and the skipped ones it reaches back past, each skipped one marked; with none, the last
 * `PAIRED_PERIODS` of `periods`.
 */
function inWindow(periods: PairedPeriod[], { window, skipped }: TrackerWindow): PairedPeriod[] {
  const passed = new Set(skipped.starts)
  const shown = new Set([...window.starts, ...passed])
  if (shown.size === 0) return periods.slice(-PAIRED_PERIODS)
  return periods.filter(({ start }) => shown.has(start)).map((period) => (passed.has(period.start) ? { ...period, skipped: true } : period))
}

/** The comparison as the step says it: "↓ 1.5 a week slower than the milestone’s own so far (3.5 a week)". */
function comparisonSaid({ versus, ownPeriods, ownMedian = 0 }: OwnComparison, period: PeriodName): string {
  switch (versus.kind) {
    case 'tooFewToCompare':
      return `The milestone has ${ownPeriods} ${period}${ownPeriods === 1 ? '' : 's'} of its own so far: too few to compare.`
    case 'aboutTheSame':
      return `About the same as the milestone’s own so far (${perPeriod(ownMedian, period)}).`
    default:
      return `${versus.kind === 'faster' ? '↑' : '↓'} ${perPeriod(versus.by, period)} ${versus.kind} than the milestone’s own so far (${perPeriod(ownMedian, period)})`
  }
}

/** Why comparable work's query isn't used: "…nothing finished in the 25 whole weeks read…". */
function notUsedFlag(periods: number, period: PeriodName): string {
  const counted = `${periods} whole ${period}${periods === 1 ? '' : 's'}`
  return `This query matches nothing finished in the ${counted} read, so pace comes from the milestone’s own tickets. Check it picks out ${COMPARABLE_WORK.picksOut}.`
}

/** A number of tickets a period, to one decimal place: "1.5 a week". */
function perPeriod(tickets: number, period: PeriodName): string {
  return `${Math.round(tickets * 10) / 10} a ${period}`
}

const FROM_SAID: Readonly<Record<PaceFrom, string>> = { comparableWork: 'comparable work', milestone: 'the milestone’s own tickets' }

/** "1–2", or "2" when the range is one count. */
function range({ low, high }: PaceInUse): string {
  return low === high ? `${low}` : `${low}–${high}`
}

/**
 * Each of comparable work's picks with a complete read of its own, counted over its own pace window as its candidate
 * chip was (`finishedInWindow`), so picking it changes none of its numbers. With several picks, each one's only-here
 * count needs every other pick's read: with any unread, it is unknown for all of them, as a ticket the unread pick
 * shares would count as only here.
 */
function picksPace({ picks }: SavedPaceReads, calendar: ReadCalendar): PickPace[] {
  const read = picks.flatMap(({ query, read: saved }) => {
    const complete = completeRead(saved)
    return complete ? [{ query, read: complete }] : []
  })
  const comparing = picks.length > 1 && read.length === picks.length
  return read.map(({ query, read: own }) => {
    const elsewhere = new Set(read.filter((other) => other.query !== query).flatMap((other) => other.read.tickets.map((ticket) => ticket.id)))
    const { window } = paceOf({ ...calendar, reads: { candidate: own } })
    const finished = finishedInWindow(own, window, calendar)
    return {
      query,
      strip: window?.window.counts ?? [],
      finished: finished.length,
      ...(comparing && { onlyHere: finished.filter((id) => !elsewhere.has(id)).length }),
    }
  })
}
