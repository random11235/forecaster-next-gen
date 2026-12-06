import type { MilestoneInputs } from '../../model/milestoneInputs.js'
import type { TeamQueries } from '../../storage/storage.js'
import { teamConnection, withTeamQueries } from './connection.js'
import { finishedSinceFor, milestoneReachFor, paceReachFor, readQuery } from './queryRead.js'
import type { StepReading } from './queryStep.js'

// Reading the pace's queries again, further back, where a change to the milestone's inputs needs their reads to reach further.

/**
 * Reads the pace's queries again, as at `readAt`, the milestone query and comparable work's, where their reads reach
 * less far back than the milestone's `inputs` need (`paceReachFor`; with a costing, the milestone query's from its start
 * date, `milestoneReachFor`), as after a skip, a longer cadence or comparable
 * work's read ending before the reach from `readAt` (#424): the
 * saved ones, into what's saved; then the steps' (`current`) whose reads still fall short, which while setup is open
 * are the draft's own, into it. A read that fails leaves the last one in use, and a query the saved pass failed to read
 * isn't asked for again. Only `ended`, just those where comparable work's read has ended, as after a read: the queries
 * of a read reaching back from today are as their own reads left them.
 */
export async function reachBack(
  reading: StepReading,
  teamId: string,
  inputs: Pick<MilestoneInputs, 'cadenceDays' | 'paceWindow' | 'startDate'>,
  readAt: string,
  { ended = false }: { ended?: boolean } = {},
): Promise<void> {
  const saved = withTeamQueries(reading, 'saved')
  const current = withTeamQueries(reading, 'current')
  const fromToday = finishedSinceFor(readAt, inputs)
  const short = (queries: TeamQueries): Short[] => {
    const pace = paceReachFor(queries, teamId, readAt, inputs)
    if (ended && pace === fromToday) return []
    // with a costing, the milestone query reaches its start date too, for spent so far
    return shortOf(queries, teamId, { milestone: milestoneReachFor(queries, teamId, readAt, inputs, reading.reachesStart === true), pace })
  }
  if (short(saved).length === 0 && short(current).length === 0) return
  const connected = await teamConnection(reading, teamId)
  if (!connected || connected.connector === 'keychainFailed') return
  const failed = new Set<string>()
  for (const { query, finishedSince } of short(saved)) {
    if (!(await readQuery(connected.connector, saved.reads, { teamId, query, finishedSince, readAt })).ok) failed.add(query)
  }
  for (const { query, finishedSince } of short(current).filter((each) => !failed.has(each.query)))
    await readQuery(connected.connector, current.reads, { teamId, query, finishedSince, readAt })
}

/** A query whose read falls short, and how far back it is to be read. */
type Short = { query: string; finishedSince: string }

/**
 * The team's queries in `queries` whose reads reach less far back than they need, or that have none: the milestone
 * query's `milestone`, comparable work's `pace`.
 */
function shortOf({ milestoneQueries, reads }: TeamQueries, teamId: string, reach: { milestone: string; pace: string }): Short[] {
  const wanted = [
    { query: milestoneQueries.milestoneQuery(teamId)?.query, finishedSince: reach.milestone },
    { query: milestoneQueries.comparableWorkQuery(teamId)?.query, finishedSince: reach.pace },
  ]
  return wanted.filter((each): each is Short => {
    if (!each.query) return false
    const read = reads.savedRead({ teamId, query: each.query })
    return read === undefined || Date.parse(read.finishedSince) > Date.parse(each.finishedSince)
  })
}
