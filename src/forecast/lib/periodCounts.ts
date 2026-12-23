import type { MilestoneInputs, PaceWindow } from '../../model/milestoneInputs.js'
import type { SavedRead } from '../../model/savedRead.js'
import type { TeamQueries } from '../../storage/storage.js'
import { addDays, daysBetween } from './calendarDate.js'
import { completeRead, lastFinish } from './queryRead.js'

// Pace's saved reads, and their finished tickets counted per period side by side, on the EM's calendar days.

/** Counts, oldest first, each period starting on the date at the same place in `starts`. */
export interface DatedCounts {
  counts: number[]
  starts: string[]
}

/** When pace is counted: today, and the EM's time zone (an IANA name) each finish is counted on its calendar day in. */
export interface PaceClock {
  today: string
  timeZone: string
}

/** When the tracker is read: the UTC instant (`readAt`), and pace's clock, today in the EM's time zone. */
export interface ReadClock extends PaceClock {
  readAt: string
}

/**
 * The milestone's calendar pace is counted on: its pace window (its skipped periods and the pace action applied), its
 * cadence in days, its start date (a candidate is laid from today without one), and today. Without a time zone: where
 * a read is counted, it is a `ReadCalendar`.
 */
export interface PaceCalendar {
  paceWindow: PaceWindow
  cadence: number
  startDate: string | undefined
  today: string
}

/** The milestone's calendar pace is counted on, from its inputs, on `today`. */
export function paceCalendar(
  { paceWindow, cadenceDays, startDate }: Pick<MilestoneInputs, 'paceWindow' | 'cadenceDays' | 'startDate'>,
  today: string,
): PaceCalendar {
  return { paceWindow, cadence: cadenceDays, startDate, today }
}

/** The calendar a read's finishes are counted on, on the clock's calendar days. */
export type ReadCalendar = PaceCalendar & PaceClock

/** One of the team's queries, with its latest saved read and the one that read replaced. */
export interface QueryReads {
  query: string
  latest: SavedRead | undefined
  previous: SavedRead | undefined
}

/**
 * The team's saved reads pace is measured from: the milestone query's and comparable work's, side by side (none with
 * no query), and each of comparable work's picks' own.
 */
export interface SavedPaceReads {
  milestone: QueryReads | undefined
  comparableWork: QueryReads | undefined
  /** Comparable work's picks, each by its name and query, with its own read. */
  picks: { name: string; query: string; read: SavedRead | undefined }[]
}

/** Where pace's finished tickets come from: comparable work's read, or the milestone query's. */
export type PaceFrom = 'comparableWork' | 'milestone'

/**
 * The team's two reads as pace counts them, per period, side by side: the periods both reads reach whole, oldest
 * first, the current one left out, laid on the milestone's cadence from its start date.
 */
export type SideBySide = SideBySideReads &
  (
    | { from: 'comparableWork'; comparableWork: DatedCounts }
    | {
        from: 'milestone'
        milestone: DatedCounts
        /** Comparable work's periods counted, when it was passed over for giving fewer than the milestone's own (#636); none otherwise. */
        comparableWorkPeriods?: number
      }
  )

/** The reads side by side, whichever pace comes from: the read it comes from is never missing (`SideBySide`). */
interface SideBySideReads {
  from: PaceFrom
  /** The milestone's own finished tickets in each period, before its start date too (#636); none while its read is incomplete. */
  milestone: DatedCounts | undefined
  /**
   * How many of those periods, the first ones, the milestone query's read doesn't reach whole, laid from comparable
   * work's reaching further back (#516): its counts there say nothing, not that it finished none.
   */
  unread: number
  /** Comparable work's finished tickets in each period; none with no query, or no complete read of it. */
  comparableWork: DatedCounts | undefined
  /** Each of comparable work's picks with a complete read, its own finished tickets in the same periods, in the order picked. */
  picks: { query: string; counts: DatedCounts }[]
  /**
   * With pace from comparable work with no open tickets in its read, where it ends: the period its last ticket finished
   * in, and that ticket's day; none with one open, with its last ticket finished in the last of the periods or after
   * them, or with pace from the milestone's own.
   */
  comparableWorkEnds: ComparableWorkEnds | undefined
}

/** Where finished comparable work ends: the start of the period its last ticket finished in, and that ticket's day. */
export interface ComparableWorkEnds {
  start: string
  day: string
}

/** The team's saved reads pace is measured from, from the target `queries` keeps them in; it asks the tracker nothing. */
export function savedPaceReads({ milestoneQueries, reads }: TeamQueries, teamId: string): SavedPaceReads {
  const readsOf = (query: string | undefined): QueryReads | undefined =>
    query === undefined ? undefined : { query, latest: reads.savedRead({ teamId, query }), previous: reads.previousRead({ teamId, query }) }
  const comparableWork = milestoneQueries.comparableWorkQuery(teamId)
  return {
    milestone: readsOf(milestoneQueries.milestoneQuery(teamId)?.query),
    comparableWork: readsOf(comparableWork?.query),
    picks: (comparableWork?.picks ?? []).map(({ name, query }) => ({ name, query, read: reads.savedRead({ teamId, query }) })),
  }
}

/** The calendar day, `YYYY-MM-DD`, a UTC instant falls on in `timeZone`. */
export function calendarDayIn(timeZone: string): (instant: string) => string {
  // en-CA writes dates as YYYY-MM-DD
  const format = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' })
  return (instant) => format.format(new Date(instant))
}

/** The period a calendar day falls in, counted from the start date (negative before it). */
function periodOn(day: string, { startDate, cadence }: { startDate: string; cadence: number }): number {
  return Math.floor(daysBetween(startDate, day) / cadence)
}

/** The whole periods a read's finishes are placed in: laid from the start date, the `first` of them and how many. */
export type LaidPeriods = Pick<ReadCalendar, 'cadence' | 'timeZone'> & { startDate: string; first: number; periods: number }

/**
 * The tickets the read finished in each of the `periods` from the `first` (`wholePeriods`), oldest first, by id, each
 * finish placed on its calendar day in the EM's time zone: the one placement of finishes into periods. A quiet period
 * has none.
 */
export function finishesPerPeriod(read: SavedRead, { startDate, cadence, timeZone, first, periods }: LaidPeriods): { ids: string[][]; starts: string[] } {
  const ids = Array.from({ length: periods }, (): string[] => [])
  const dayOf = calendarDayIn(timeZone)
  for (const { id, finishedAt } of read.tickets) {
    if (finishedAt === undefined) continue
    const period = periodOn(dayOf(finishedAt), { startDate, cadence }) - first
    if (period >= 0 && period < periods) ids[period]!.push(id)
  }
  return { ids, starts: ids.map((_, period) => addDays(startDate, (first + period) * cadence)) }
}

/** The tickets the read finished in each of the `periods` (`finishesPerPeriod`), counted. A quiet period counts 0. */
export function finishedPerPeriod(read: SavedRead, periods: LaidPeriods): DatedCounts {
  const { ids, starts } = finishesPerPeriod(read, periods)
  return { counts: ids.map((each) => each.length), starts }
}

/**
 * The current period, the one holding today, which pace leaves out until it ends: the date it starts on, and the
 * tickets the read finished in it so far, each counted on its calendar day in the EM's time zone. Read before it
 * began, the read finished none it can see: instead, the periods waiting for a read, which pace leaves out too
 * (`wholePeriods`), from the oldest of it and the other reads the window ends at (`windowReads`).
 */
export function currentPeriod(read: SavedRead, windowReads: readonly SavedRead[], of: ReadCalendar & { startDate: string }): CurrentPeriod {
  const { startDate, cadence, today, timeZone } = of
  const current = periodOn(today, of)
  const start = addDays(startDate, current * cadence)
  const dayOf = calendarDayIn(timeZone)
  // the window ends at the oldest of the reads
  const readOn = [read, ...windowReads].map(({ readAt }) => dayOf(readAt)).reduce((oldest, day) => (day < oldest ? day : oldest))
  const readIn = periodOn(readOn, of)
  if (readIn < current) return { start, waiting: { from: addDays(startDate, readIn * cadence), periods: current - readIn, readOn } }
  return { start, finished: read.tickets.filter(({ finishedAt }) => finishedAt !== undefined && daysBetween(start, dayOf(finishedAt)) >= 0).length }
}

/**
 * The current period: the date it starts on; and the tickets the read finished in it so far, or, read before it began,
 * the periods waiting for a read: from the one it was read in, how many, up to the current one, and the day it was read on.
 */
export type CurrentPeriod = { start: string } & ({ finished: number } | { waiting: { from: string; periods: number; readOn: string } })

/**
 * The periods the reads reach whole: the `first`, counted from the start date (negative before it), the first the
 * read pace comes from (`from`, by default each of them) reaches whole, and how many (`periods`), up to the current
 * one, which is left out, or the earlier one any of the reads was made in, which it reaches only part of. A period a
 * read reaches only part of would pass for a quieter one: laid from one read (`from`), the others' periods before
 * their own reach are said to be unread (`SideBySideReads.unread`).
 */
export function wholePeriods(
  reads: readonly SavedRead[],
  of: ReadCalendar & { startDate: string },
  from: readonly SavedRead[] = reads,
): { first: number; periods: number } {
  const dayOf = calendarDayIn(of.timeZone)
  const last = Math.min(periodOn(of.today, of), ...reads.map((read) => periodOn(dayOf(read.readAt), of)))
  const first = Math.max(...from.map((read) => Math.ceil((daysBetween(of.startDate, dayOf(read.finishedSince)) + 1) / of.cadence)))
  return { first, periods: Math.max(0, last - first) }
}

/** Whether the latest read of the milestone query, or of comparable work, is incomplete. */
export function latestIncomplete({ milestone, comparableWork }: SavedPaceReads): boolean {
  return [milestone, comparableWork].some((reads) => reads?.latest?.incomplete === true)
}

/**
 * The saved reads side by side, and the counts pace comes from (comparable work's, unless it finished nothing, or
 * `from` asks for the milestone's own); none before the milestone has a start date, nor without a complete read to
 * take pace from. Both are laid from where the read pace comes from reaches whole: each
 * read reaches its own way back, comparable work's from its last finished ticket once it has ended (#516).
 */
export function sideBySide(
  { milestone: milestoneReads, comparableWork: comparableReads, picks }: SavedPaceReads,
  of: ReadCalendar,
  from?: 'milestone',
): { counts: DatedCounts; sides: SideBySide } | undefined {
  const { startDate } = of
  if (startDate === undefined) return undefined
  const milestoneRead = completeRead(milestoneReads?.latest)
  const comparableRead = completeRead(comparableReads?.latest)
  const reads = [milestoneRead, comparableRead].filter((read) => read !== undefined)
  if (reads.length === 0) return undefined
  const laid = { ...of, startDate }
  const sidesFrom = (from: SavedRead): SidesLaid => {
    const periods = { ...laid, ...wholePeriods(reads, laid, [from]) }
    const counted = (read: SavedRead): DatedCounts => finishedPerPeriod(read, periods)
    const ends = comparableRead && endsOf(comparableRead, periods)
    return { ...periods, counted, ends }
  }
  const fromComparable = from === undefined && comparableRead ? sidesFrom(comparableRead) : undefined
  // comparable work that finished nothing in the periods read can't be the basis, so pace falls back to the milestone's own
  const usesComparable =
    fromComparable !== undefined && comparableRead !== undefined && fromComparable.counted(comparableRead).counts.some((count) => count > 0)
  const sides = (usesComparable ? fromComparable : undefined) ?? (milestoneRead && sidesFrom(milestoneRead))
  if (sides === undefined) return undefined
  const { first, periods, counted, ends } = sides
  const milestone = milestoneRead && counted(milestoneRead)
  const comparableWork = comparableRead && counted(comparableRead)
  const unread = milestoneRead ? Math.min(periods, Math.max(0, wholePeriods(reads, laid, [milestoneRead]).first - first)) : 0
  const picked = picks.flatMap(({ query, read }) => {
    const own = completeRead(read)
    return own ? [{ query, counts: counted(own) }] : []
  })
  const both = { milestone, unread, comparableWork, picks: picked, comparableWorkEnds: undefined }
  if (usesComparable && comparableWork) {
    return { counts: comparableWork, sides: { ...both, from: 'comparableWork', comparableWork, comparableWorkEnds: ends } }
  }
  if (milestone === undefined) return undefined
  return {
    counts: milestone,
    sides: { ...both, from: 'milestone', milestone },
  }
}

/** The whole periods laid from one read, a read's finishes counted in them, and where comparable work ends among them. */
interface SidesLaid {
  first: number
  periods: number
  counted: (read: SavedRead) => DatedCounts
  ends: ComparableWorkEnds | undefined
}

/**
 * Where a read with no open tickets ends (`ComparableWorkEnds`, by `lastFinish`), among the `periods` from the
 * `first`: none with a ticket open, or with its last ticket finished in the last of them or after.
 */
export function endsOf(read: SavedRead, of: LaidPeriods): ComparableWorkEnds | undefined {
  const last = lastFinish(read)
  if (!last?.ended) return undefined
  const day = calendarDayIn(of.timeZone)(last.at)
  const period = periodOn(day, of) - of.first
  if (period < 0 || period >= of.periods - 1) return undefined
  return { start: addDays(of.startDate, (of.first + period) * of.cadence), day }
}
