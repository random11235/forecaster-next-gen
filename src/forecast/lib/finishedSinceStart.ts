import type { FinishedTicket } from '../costingPort.js'
import { calendarDayIn } from './pace.js'
import { completeRead, reachesFurther, startReach } from './queryRead.js'
import type { TrackerReads } from './trackerReads.js'

/**
 * The milestone's tickets finished on or after its start date, `startDate`, each on its calendar day in the EM's time
 * zone, as its query's last read gives them, and its open tickets' ids, for a metered setup's spent so far
 * (docs/design/cost.md); none where it isn't connected (the browser build has no `tracker`), and none from a read that
 * is incomplete or doesn't reach back to the start date, so a finished count is never guessed.
 */
export function finishedSinceStart(
  tracker: TrackerReads | undefined,
  teamId: string,
  startDate: string,
): { finished: FinishedTicket[]; open: string[] } | undefined {
  if (!tracker?.connections.connection(teamId)) return undefined
  const { milestoneQueries, reads } = tracker.queries.teamQueries('saved')
  const query = milestoneQueries.milestoneQuery(teamId)?.query
  const read = query ? completeRead(reads.savedRead({ teamId, query })) : undefined
  if (!read || reachesFurther(startReach(startDate), read.finishedSince)) return undefined
  const dayOf = calendarDayIn(tracker.timeZone)
  // ISO calendar dates order as strings do
  return {
    finished: read.tickets.flatMap(({ id, finishedAt }) => (finishedAt !== undefined && dayOf(finishedAt) >= startDate ? [{ id, finishedAt }] : [])),
    open: read.tickets.flatMap(({ id, finishedAt }) => (finishedAt === undefined ? [id] : [])),
  }
}
