import type { Connector, Failure, Ticket } from '../../connectors/connector.js'
import type { SavedRead } from '../../model/savedRead.js'
import { DAY_MS } from '../../model/time.js'
import type { Storage, TeamQueries } from '../../storage/storage.js'
import { addDays } from './calendarDate.js'
import { MAX_CADENCE_DAYS } from './cadence.js'

// Reading a query, as far back as pace needs, and what a read says: tickets remaining, weeks read.

/** The most periods the tracker's pace counts: how far back a query is read. */
export const TRACKER_PERIODS = 8

/** The read, when it has all its tickets: an incomplete one is never counted as if whole. */
export const completeRead = (read: SavedRead | undefined): SavedRead | undefined => (read && !read.incomplete ? read : undefined)

/** The most skips the fixed reach holds whole at the longest cadence; more reach the window past it (shortfall, #516). */
const SKIPS_WITHIN_REACH = 4

/**
 * How far back every read of a query reaches, in days, whatever the cadence or skips (#516): 16 weeks, or enough for
 * the `TRACKER_PERIODS` periods at the longest cadence allowed, the current one and `SKIPS_WITHIN_REACH` skips, if
 * longer. At 14 days, 182: 26 weeks. No change of cadence or skip ever needs a read further back.
 */
export const REACH_DAYS = Math.max(16 * 7, MAX_CADENCE_DAYS * (TRACKER_PERIODS + 1 + SKIPS_WITHIN_REACH))

/** The UTC instant `REACH_DAYS` before `instant`. */
const reachBefore = (instant: string): string => new Date(Date.parse(instant) - REACH_DAYS * DAY_MS).toISOString()

/**
 * How far back a read of a query made at `readAt` reaches: `REACH_DAYS` from when it is made; or, where what is held of
 * it (`held`) has ended, no ticket open, its last finished ticket over a longest period before, from that ticket, as
 * pace's window ends at its period, which its history doesn't move past (#424); and with `startDate` (with a costing,
 * the milestone query's), from the start date too, if earlier, for spent so far.
 */
function reachOf(readAt: string, held: SavedRead | undefined, startDate: string | undefined): string {
  const whole = completeRead(held)
  const last = whole && lastFinish(whole)
  // ended within a longest period, its window ends in the last whole period anyway: as if open
  const endedAt = last?.ended && Date.parse(readAt) - Date.parse(last.at) > MAX_CADENCE_DAYS * DAY_MS ? last.at : undefined
  const reach = reachBefore(endedAt ?? readAt)
  const start = startDate === undefined ? undefined : startReach(startDate)
  return start !== undefined && reachesFurther(start, reach) ? start : reach
}

/** What a read's reach back to the milestone's start date is decided by: its inputs, and whether there is a costing. */
export interface StartDateReaching {
  milestoneInputs: Pick<Storage, 'milestoneInputs'>
  /** With a costing, the milestone query's reads reach back to the start date, for spent so far. */
  reachesStart?: boolean
}

/** The start date the milestone query's reads reach back to, with a costing, for spent so far; none without one. */
export function startDateReached({ milestoneInputs, reachesStart }: StartDateReaching, teamId: string): string | undefined {
  return reachesStart ? milestoneInputs.milestoneInputs(teamId)?.startDate : undefined
}

/**
 * The start date a read of `query` reaches back to: the milestone's, with a costing (`startDateReached`), where `query`
 * is the milestone query `reading` holds, however it is read (as the query, a pick or a candidate), or is read as it
 * (`asMilestoneQuery`), so no read of it replaces the saved one with one stopping short of the start date; none for
 * any other query.
 */
function startDateFor(reading: QueriesRead, { teamId, query, asMilestoneQuery }: QueryReading): string | undefined {
  const milestoneQuery = asMilestoneQuery || query === reading.milestoneQueries.milestoneQuery(teamId)?.query
  return milestoneQuery ? startDateReached(reading, teamId) : undefined
}

/** What a read of a team's query is made with: its saved reads, its milestone query, and what its start date reach is decided by. */
export type QueriesRead = StartDateReaching & Pick<TeamQueries, 'milestoneQueries' | 'reads'>

/** Whether a read from `finishedSince` reaches further back than one from `than`. */
export const reachesFurther = (finishedSince: string, than: string): boolean => Date.parse(finishedSince) < Date.parse(than)

/**
 * The UTC instant a read reaching the start date `startDate` reads from: midnight UTC the day before, so a ticket
 * finished on the start date in any time zone is read.
 */
export const startReach = (startDate: string): string => `${addDays(startDate, -1)}T00:00:00.000Z`

/**
 * Where a read's finished tickets end, the one rule for a query having ended: the instant its last ticket finished,
 * and whether it has `ended`, no ticket open. None with none finished.
 */
export function lastFinish(read: SavedRead): { at: string; ended: boolean } | undefined {
  const finishes = read.tickets.flatMap(({ finishedAt }) => (finishedAt === undefined ? [] : [Date.parse(finishedAt)]))
  if (finishes.length === 0) return undefined
  return { at: new Date(Math.max(...finishes)).toISOString(), ended: finishes.length === read.tickets.length }
}

/** How many weeks back the read counts finished tickets: "finished in the last 26 weeks". */
export function weeksRead({ readAt, finishedSince }: Pick<SavedRead, 'readAt' | 'finishedSince'>): number {
  return Math.round((Date.parse(readAt) - Date.parse(finishedSince)) / (7 * DAY_MS))
}

/** A query read and saved; or a failed read, with the read saved before it, which is kept (none if it was never read). */
export type QueryRead = { ok: true; read: SavedRead } | ({ ok: false; saved: SavedRead | undefined } & Failure)

/** A read of one of a team's queries, made at `readAt`. */
export interface QueryReading {
  teamId: string
  query: string
  /** The UTC instant the read is made. */
  readAt: string
  /** The query is read as the milestone query, as when changing it, before it is saved: it reaches the start date too. */
  asMilestoneQuery?: boolean
}

/**
 * Reads the query through the connector, its open tickets and those finished as far back as the fixed reach goes
 * (`REACH_DAYS`, from its last finished ticket once it has ended, #424), and saves the read as made at `readAt`, each
 * ticket once by id, replacing the query's last one: a ticket no longer matched leaves it, one newly matched joins it,
 * one closed again moves to its new finish. A read that finds the query has ended, reaching back less far than its last
 * finished ticket needs, is read again from there; one that finds nothing, open or finished, may have ended before the
 * reach, so its whole history is read, and kept from the reach back from its last finished ticket. A failed read, the
 * first or the one further back, saves nothing, so the last saved read stays in use.
 */
export async function readQuery(connector: Connector, reading: QueriesRead, queryReading: QueryReading): Promise<QueryRead> {
  const { teamId, query, readAt } = queryReading
  const { reads } = reading
  const startDate = startDateFor(reading, queryReading)
  const teamQuery = { teamId, query }
  const finishedSince = reachOf(readAt, reads.savedRead(teamQuery), startDate)
  const failed = ({ ok: _, ...failure }: Failure & { ok: false }): QueryRead => ({ ok: false, ...failure, saved: reads.savedRead(teamQuery) })
  const result = await connector.read(query, finishedSince)
  if (!result.ok) return failed(result)
  let read = savedReadOf(result, readAt, finishedSince)
  // ended since it was last read, its history reaches back from its last finished ticket; with nothing in the reach, it
  // may have ended before it, so all of it is read
  const further = read.tickets.length === 0 ? WHOLE_HISTORY : reachOf(readAt, read, startDate)
  if (reachesFurther(further, finishedSince)) {
    const more = await connector.read(query, further)
    if (!more.ok) return failed(more)
    const whole = savedReadOf(more, readAt, further)
    if (!whole.incomplete) read = from(whole, reachOf(readAt, whole, startDate))
  }
  reads.saveRead(teamQuery, read)
  return { ok: true, read }
}

/** Where a read of a query's whole history reaches back from: before any tracker's first ticket. */
const WHOLE_HISTORY = '1970-01-01T00:00:00.000Z'

/** `read` as if read from `finishedSince`: the tickets finished before it left out. */
function from(read: SavedRead, finishedSince: string): SavedRead {
  const since = Date.parse(finishedSince)
  const tickets = read.tickets.filter(({ finishedAt }) => finishedAt === undefined || Date.parse(finishedAt) >= since)
  return { ...read, tickets, finishedSince }
}

/**
 * A read's tickets as saved: only ids, finish times and the choices each matches, each ticket once however many parts
 * of the query match it, with the choices of each.
 */
function savedReadOf({ tickets, incomplete }: { tickets: Ticket[]; incomplete: boolean }, readAt: string, finishedSince: string): SavedRead {
  const byId = new Map<string, Ticket>()
  for (const { id, finishedAt, choices } of tickets) {
    const before = byId.get(id)?.choices
    const all = choices === undefined ? before : [...new Set([...(before ?? []), ...choices])]
    byId.set(id, { id, ...(finishedAt !== undefined && { finishedAt }), ...(all !== undefined && { choices: all }) })
  }
  return { tickets: [...byId.values()], incomplete, readAt, finishedSince }
}

/** A query's tickets remaining: its open tickets when it was read. */
export function ticketsRemaining(read: SavedRead): number {
  return read.tickets.filter((ticket) => ticket.finishedAt === undefined).length
}
