import type { FailedRead, FailedReads, ReadFailures } from '../../model/readFailures.js'
import type { SavedRead } from '../../model/savedRead.js'
import type { QueryTarget, SetupStorage } from '../../storage/storage.js'
import { teamConnection, withTeamQueries } from './connection.js'
import { reachesFurther, readQuery, startDateFor, startDateReached, startReach, type QueryRead } from './queryRead.js'
import type { StepReading } from './queryStep.js'
import { rejectionOf } from './readSaid.js'
import { chipsShow } from './stepQueryEdit.js'
import { COMPARABLE_WORK, hasQuery, MILESTONE_QUERY } from './stepQuery.js'
import { trackerOf } from './trackers.js'

// Setup's own reads of the tracker: each pick's at Check, and the queries' by hand from the summary (Read again).

/** Whether a pick has a read made since its query's: none older than it. */
export function readSince(pickRead: SavedRead | undefined, queryRead: SavedRead): pickRead is SavedRead {
  return pickRead !== undefined && Date.parse(pickRead.readAt) >= Date.parse(queryRead.readAt)
}

/**
 * Whether a query's read says which of its tickets a pick (by its query) matches (`Ticket.choices`), so the pick's
 * tickets are counted from it, with no read of its own (#518), and no failure of one kept: the read is complete, every
 * ticket says which choices it matches, and one of them names the pick. A pick none names, as when the tracker words
 * its query otherwise, or of an incomplete read, is read on its own instead, rather than counted from part of its tickets.
 */
export function attributed(read: SavedRead, pick: string): boolean {
  return !read.incomplete && read.tickets.every(({ choices }) => choices !== undefined) && read.tickets.some(({ choices }) => choices?.includes(pick))
}

/**
 * At Check, reads, as at `readAt`, each pick of the milestone query and of comparable work's that has no read since
 * its query's, so the summary can give each pick its counts, where its query's read doesn't say which tickets the pick
 * matched (`attributed`: a Jira read, one saved before reads said, an incomplete one, or one naming the pick on none of
 * its tickets), and clears why the read of a pick it does say failed. A
 * query of several picks then needs one read per pick; a lone pick's read is its query's, and comparable work's picks
 * are read when picked, so neither is read again. A query written by hand has no picks to read; a read that fails
 * leaves that pick without its counts, and why is kept, for the summary. Setup is open at Check, so the queries are
 * the draft's, and the reads, and why one failed, are held in it until "Use these".
 */
export async function readPicks(reading: StepReading, teamId: string, readAt: string): Promise<void> {
  if (!reading.setup.setupState(teamId).open) return
  const connected = await teamConnection(reading, teamId)
  if (!connected || connected.connector === 'keychainFailed') return
  const { connection, connector } = connected
  const { setup } = reading
  const current = withTeamQueries(reading, 'current')
  const { milestoneQueries, reads } = current
  for (const saved of [milestoneQueries.milestoneQuery(teamId), milestoneQueries.comparableWorkQuery(teamId)]) {
    if (!hasQuery(saved) || !chipsShow(trackerOf(connection), saved)) continue
    const queryRead = reads.savedRead({ teamId, query: saved.query })
    if (!queryRead) continue
    for (const { query } of saved.picks) {
      const fromQuery = attributed(queryRead, query)
      if (!fromQuery && readSince(reads.savedRead({ teamId, query }), queryRead)) continue
      const read = fromQuery ? undefined : await readQuery(connector, reads, { teamId, query, readAt, startDate: startDateFor(current, teamId, query) })
      const failed = read && !read.ok ? failedAt(read, readAt) : undefined
      setup.saveDraftPickFailures(teamId, changed(setup.setupDraft(teamId)?.pickFailures, { [query]: failed }))
    }
  }
}

/** A failed read's failure, as asked for at `at`, without the saved read it leaves in use. */
function failedAt(read: Extract<QueryRead, { ok: false }>, at: string): FailedRead {
  return read.failure === 'invalidQuery' ? { failure: read.failure, message: read.message, at } : { failure: read.failure, at }
}

/** `failures` with each query in `change` failing as it says, or no longer (`undefined`); none once none is left. */
function changed(failures: FailedReads | undefined, change: Record<string, FailedRead | undefined>): FailedReads | undefined {
  const kept = Object.entries({ ...failures, ...change }).filter((entry): entry is [string, FailedRead] => entry[1] !== undefined)
  return kept.length === 0 ? undefined : Object.fromEntries(kept)
}

/** `failures` under `key`, or the key left out for none, as the storage keeps none. */
const failuresOrNone = <K extends string>(key: K, failures: FailedReads | undefined): Partial<Record<K, FailedReads>> =>
  (failures ? { [key]: failures } : {}) as Partial<Record<K, FailedReads>>

/**
 * Keeps why the team's reads failed, with the whole's (`whole`, kept as it was when not given), each query's as
 * `queries` changes them, and each pick's as `picks` does.
 */
function keepFailed(
  setup: SetupStorage,
  teamId: string,
  change: { whole?: FailedRead | undefined; queries: Record<string, FailedRead | undefined>; picks?: Record<string, FailedRead | undefined> },
): void {
  const { whole, queries, picks }: ReadFailures = setup.readFailures(teamId) ?? {}
  const wholeNow = 'whole' in change ? change.whole : whole
  setup.saveReadFailures(teamId, {
    ...(wholeNow && { whole: wholeNow }),
    ...failuresOrNone('queries', changed(queries, change.queries)),
    ...failuresOrNone('picks', changed(picks, change.picks ?? {})),
  })
}

/**
 * A read by hand: made (`read`); nothing read, setup not being done (`unchanged`); or failed, a read or more, the
 * summary saying why from then on (`failed`), the saved read staying in use wherever one failed.
 */
export type ReadAgainSubmitted = { kind: 'read' | 'unchanged' | 'failed' }

/**
 * Seam B: reads the milestone query again, and comparable work's when it has one, as at `readAt`, both at once, each
 * over the fixed reach (`readQuery`), and with a costing, the milestone query's from its start date too; each read
 * keeps its query's tickets current, dropping those it no longer matches and adding new ones. Values following the
 * tracker take each new read, typed ones stay as typed. Each of several picks is read at Check alone (`readPicks`), so
 * its count is from then, its read now older than its query's; but one whose own read is outdated (#524) is read again
 * here too, why one fails kept as its pick's. Read only once setup is closed done, never while its
 * steps are open, as the summary is shown only then. A read that fails saves nothing, so its saved read stays in use,
 * and why is kept, so the summary says it until a read is saved after it: for the tracker unreachable or
 * rate-limited, or the token or repo refused (offering Change), once, for both; for a query the tracker now rejects
 * or that reaches outside the connection, as that query's flag.
 */
export async function submitReadAgain(reading: StepReading, teamId: string, readAt: string): Promise<ReadAgainSubmitted> {
  const state = reading.setup.setupState(teamId)
  if (state.open || state.closed !== 'done') return { kind: 'unchanged' }
  const connected = await teamConnection(reading, teamId)
  if (!connected) return { kind: 'unchanged' }
  const { connection, connector } = connected
  if (connector === 'keychainFailed')
    return (keepFailed(reading.setup, teamId, { whole: { failure: 'keychainFailed', at: readAt }, queries: {} }), { kind: 'failed' })
  const saved = withTeamQueries(reading, 'saved')
  const { milestoneQueries, reads } = saved
  const queries = [MILESTONE_QUERY, COMPARABLE_WORK].flatMap((stepQuery) => {
    const query = stepQuery.saved(milestoneQueries, teamId)?.query
    return query ? [query] : []
  })
  // each of several picks whose own read is outdated (#524) too, so none stays in use as it was
  const picks = [MILESTONE_QUERY, COMPARABLE_WORK].flatMap((stepQuery) => {
    const saved = stepQuery.saved(milestoneQueries, teamId)
    return (saved?.picks ?? []).filter(({ query }) => query !== saved?.query && reads.savedRead({ teamId, query })?.outdated).map(({ query }) => query)
  })
  const [made, picksMade] = await Promise.all([
    Promise.all(
      queries.map(async (query) => ({
        query,
        read: await readQuery(connector, reads, { teamId, query, readAt, startDate: startDateFor(saved, teamId, query) }),
      })),
    ),
    Promise.all(
      picks.map(async (query) => ({
        query,
        read: await readQuery(connector, reads, { teamId, query, readAt, startDate: startDateFor(saved, teamId, query) }),
      })),
    ),
  ])
  // a read made forgets why the last one failed; a query rejected is flagged as that query's, any other failure the whole's
  const flagged: Record<string, FailedRead | undefined> = {}
  let whole: FailedRead | undefined
  for (const { query, read } of made) {
    const failed = read.ok ? undefined : failedAt(read, readAt)
    const rejected = !read.ok && rejectionOf(connection, read) !== undefined
    flagged[query] = rejected ? failed : undefined
    if (!rejected) whole ??= failed
  }
  const pickFailures = Object.fromEntries(picksMade.map(({ query, read }) => [query, read.ok ? undefined : failedAt(read, readAt)]))
  keepFailed(reading.setup, teamId, { whole, queries: flagged, picks: pickFailures })
  return whole || Object.values(flagged).some((failed) => failed !== undefined) ? { kind: 'failed' } : { kind: 'read' }
}

/**
 * After the milestone is saved, with a costing: where its start date moved before what the milestone query's read
 * reaches, that query read again from it, so spent so far counts from the new start date; the saved read, and while
 * setup is open the draft's too, as "Use these" saves it over the saved one. The saved read failing is said on the
 * summary, as a read by hand's, with Read again to try again; the draft's, the summary not shown, keeps its read.
 * Otherwise nothing is read.
 */
export async function readToStartDate(reading: StepReading, teamId: string, readAt: string): Promise<ReadAgainSubmitted> {
  const startDate = startDateReached(reading, teamId)
  if (startDate === undefined) return { kind: 'unchanged' }
  const short = (target: QueryTarget): string | undefined => {
    const { milestoneQueries, reads } = withTeamQueries(reading, target)
    const query = milestoneQueries.milestoneQuery(teamId)?.query
    const read = query ? reads.savedRead({ teamId, query }) : undefined
    return read && reachesFurther(startReach(startDate), read.finishedSince) ? query : undefined
  }
  const targets: QueryTarget[] = reading.setup.setupState(teamId).open ? ['saved', 'current'] : ['saved']
  const toRead = targets.flatMap((target) => {
    const query = short(target)
    return query === undefined ? [] : [{ target, query }]
  })
  if (toRead.length === 0) return { kind: 'unchanged' }
  const connected = await teamConnection(reading, teamId)
  if (!connected) return { kind: 'unchanged' }
  const { connection, connector } = connected
  if (connector === 'keychainFailed') {
    if (toRead.some(({ target }) => target === 'saved')) keepFailed(reading.setup, teamId, { whole: { failure: 'keychainFailed', at: readAt }, queries: {} })
    return { kind: 'failed' }
  }
  let kind: ReadAgainSubmitted['kind'] = 'read'
  for (const { target, query } of toRead) {
    const read = await readQuery(connector, withTeamQueries(reading, target).reads, { teamId, query, readAt, startDate })
    if (!read.ok) kind = 'failed'
    if (target !== 'saved') continue
    const failed = read.ok ? undefined : failedAt(read, readAt)
    const rejected = !read.ok && rejectionOf(connection, read) !== undefined
    keepFailed(reading.setup, teamId, { ...(!rejected && { whole: failed }), queries: { [query]: rejected ? failed : undefined } })
  }
  return { kind }
}
