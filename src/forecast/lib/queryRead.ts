import type { Connector, Failure } from '../../connectors/connector.js'
import type { MilestoneInputs } from '../../model/milestoneInputs.js'
import type { SavedRead } from '../../model/savedRead.js'
import { DAY_MS } from '../../model/time.js'
import type { SavedReadStorage, TeamQueries } from '../../storage/storage.js'
import { addDays, daysBetween } from './calendarDate.js'

// Reading a query, as far back as pace needs, and what a read says: tickets remaining, weeks read.

/** The most periods the tracker's pace counts: how far back a query is read. */
export const TRACKER_PERIODS = 8

/** The read, when it has all its tickets: an incomplete one is never counted as if whole. */
export const completeRead = (read: SavedRead | undefined): SavedRead | undefined => (read && !read.incomplete ? read : undefined)

/**
 * The UTC instant a read made at `readAt` counts finished tickets from: far enough back, in whole weeks, for the
 * `TRACKER_PERIODS` whole periods at the milestone's cadence the tracker's pace counts, the periods the EM skipped among
 * them, and the current one. Weekly with nothing skipped, 9 weeks. With no milestone yet, as weekly.
 */
export function finishedSinceFor(readAt: string, inputs?: Pick<MilestoneInputs, 'cadenceDays' | 'paceWindow'>): string {
  const cadenceDays = inputs?.cadenceDays ?? 7
  const skipped = inputs?.paceWindow.skippedPeriods ?? []
  // a skip counts while it could be in the window: within the reach with every skip counted
  const furthest = addDays(readAt.slice(0, 10), -(TRACKER_PERIODS + skipped.length + 1) * cadenceDays)
  const skips = skipped.filter((start) => start >= furthest).length
  const weeks = Math.ceil(((TRACKER_PERIODS + skips + 1) * cadenceDays) / 7)
  return new Date(Date.parse(readAt) - weeks * 7 * DAY_MS).toISOString()
}

/**
 * How far back the pace's queries are read, as at `readAt`: as `finishedSinceFor`, unless the team's comparable work
 * has ended in its saved read in `queries`, no ticket open and its last finished before the last whole period. The
 * window then ends at that ticket's period (#411), so they are read as far back from it as from a read made then
 * (#424): the milestone query's too, as pace counts only the periods both reads reach.
 */
export function paceReachFor(
  { milestoneQueries, reads }: TeamQueries,
  teamId: string,
  readAt: string,
  inputs: Pick<MilestoneInputs, 'cadenceDays' | 'paceWindow' | 'startDate'> | undefined,
): string {
  const query = milestoneQueries.comparableWorkQuery(teamId)?.query
  const last = query === undefined ? undefined : lastFinished(reads.savedRead({ teamId, query }))
  return finishedSinceFor(last !== undefined && inputs && endsBefore(last, readAt, inputs) ? last : readAt, inputs)
}

/** How far back each of the team's queries is read, by which it is: the milestone query's, comparable work's. */
export type QueryReaches = Record<'milestoneQuery' | 'comparableWork', string>

/**
 * How far back each of the team's queries is read, as at `readAt`: both as the pace needs (`paceReachFor`); the
 * milestone query's, where its read reaches its start date (`reachesStart`, with a costing, for spent so far), from the
 * start date (`startReach`) when that is earlier. Every read of the milestone query or comparable work's reaches as this says.
 */
export function queryReachesFor(
  queries: TeamQueries,
  teamId: string,
  readAt: string,
  inputs: Pick<MilestoneInputs, 'cadenceDays' | 'paceWindow' | 'startDate'> | undefined,
  { reachesStart = false }: { reachesStart?: boolean | undefined },
): QueryReaches {
  const pace = paceReachFor(queries, teamId, readAt, inputs)
  const start = reachesStart && inputs?.startDate !== undefined ? startReach(inputs.startDate) : undefined
  return { milestoneQuery: start !== undefined && reachesFurther(start, pace) ? start : pace, comparableWork: pace }
}

/** Whether a read from `finishedSince` reaches further back than one from `than`. */
export const reachesFurther = (finishedSince: string, than: string): boolean => Date.parse(finishedSince) < Date.parse(than)

/**
 * The UTC instant a read reaching the start date `startDate` reads from: midnight UTC the day before, so a ticket
 * finished on the start date in any time zone is read.
 */
export const startReach = (startDate: string): string => `${addDays(startDate, -1)}T00:00:00.000Z`

/** The instant of the last ticket a complete read finished, with none open; none with one open, or none finished. */
function lastFinished(read: SavedRead | undefined): string | undefined {
  const whole = completeRead(read)
  if (!whole || whole.tickets.some(({ finishedAt }) => finishedAt === undefined)) return undefined
  const finishes = whole.tickets.flatMap(({ finishedAt }) => (finishedAt === undefined ? [] : [Date.parse(finishedAt)]))
  return finishes.length === 0 ? undefined : new Date(Math.max(...finishes)).toISOString()
}

/**
 * Whether `last` may fall before the last whole period at `readAt`, the milestone's periods laid from its start date:
 * the window ending there is then short of what a read reaching back from `readAt` gives it. Pace lays them on the EM's
 * calendar days, which may be a day either side of UTC's, so each is taken at the day that reads it as early, or as
 * late, as can be: reaching back further than needed costs nothing the window counts.
 */
function endsBefore(last: string, readAt: string, { startDate, cadenceDays }: Pick<MilestoneInputs, 'cadenceDays' | 'startDate'>): boolean {
  if (startDate === undefined) return false
  const period = (instant: string, days: number): number => Math.floor(daysBetween(startDate, addDays(instant.slice(0, 10), days)) / cadenceDays)
  return period(last, -1) <= period(readAt, 1) - 2
}

/** How many weeks back the read counts finished tickets: "finished in the last 9 weeks". */
export function weeksRead({ readAt, finishedSince }: Pick<SavedRead, 'readAt' | 'finishedSince'>): number {
  return Math.round((Date.parse(readAt) - Date.parse(finishedSince)) / (7 * DAY_MS))
}

/** A query read and saved; or a failed read, with the read saved before it, which is kept (none if it was never read). */
export type QueryRead = { ok: true; read: SavedRead } | ({ ok: false; saved: SavedRead | undefined } & Failure)

/** A read of one of a team's queries: its tickets open, or finished at or after `finishedSince` (`finishedSinceFor`), read at `readAt`. */
export interface QueryReading {
  teamId: string
  query: string
  /** A UTC instant. */
  finishedSince: string
  /** The UTC instant the read is made. */
  readAt: string
}

/**
 * Reads the query through the connector, open tickets and those finished at or after `finishedSince`, and saves the
 * read as made at `readAt`, each ticket once by id, replacing the query's last one. A failed read saves nothing, so
 * the last saved read stays in use.
 */
export async function readQuery(connector: Connector, reads: SavedReadStorage, { teamId, query, finishedSince, readAt }: QueryReading): Promise<QueryRead> {
  const teamQuery = { teamId, query }
  const result = await connector.read(query, finishedSince)
  if (!result.ok) {
    const { ok: _, ...failure } = result
    return { ok: false, ...failure, saved: reads.savedRead(teamQuery) }
  }
  // only ids and finish times are kept, each ticket once however many parts of the query match it
  const byId = new Map(result.tickets.map(({ id, finishedAt }) => [id, finishedAt === undefined ? { id } : { id, finishedAt }]))
  const tickets = [...byId.values()]
  const read: SavedRead = { tickets, incomplete: result.incomplete, readAt, finishedSince }
  reads.saveRead(teamQuery, read)
  return { ok: true, read }
}

/** A query's tickets remaining: its open tickets when it was read. */
export function ticketsRemaining(read: SavedRead): number {
  return read.tickets.filter((ticket) => ticket.finishedAt === undefined).length
}
