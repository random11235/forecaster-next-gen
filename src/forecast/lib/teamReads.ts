import type { Connector } from '../../connectors/connector.js'
import type { Connection } from '../../model/connection.js'
import type { MilestoneQuery } from '../../model/milestoneQuery.js'
import type { FailedRead, FailedReads, ReadFailures } from '../../model/readFailures.js'
import type { SavedRead } from '../../model/savedRead.js'
import type { QueryTarget, SetupStorage, TeamQueries } from '../../storage/storage.js'
import { teamConnection, withTeamQueries, type Connecting } from './connection.js'
import { reachesFurther, readQuery, startDateReached, startReach, type QueryRead, type StartDateReaching } from './queryRead.js'
import { rejectionOf } from './readSaid.js'
import { chipsShow } from './stepQueryEdit.js'
import { COMPARABLE_WORK, hasQuery, MILESTONE_QUERY, type StepQuery } from './stepQuery.js'
import { trackerOf, type TrackerFacts } from './trackers.js'

/*
 * The team's reads of the tracker, per trigger: at Check (`readPicks`), Read again (`submitReadAgain`), the start date
 * moved (`readToStartDate`), a query saved (`readPicksOnSave`) and "Use these" (`useThese`), what each reads, and how
 * each outcome is recorded: saved, or failed as a whole, as a query's or as a pick's. One pick rule (`picksReadAlone`)
 * and one failure rule (`failuresOf`) serve them all; storage saves what it is told.
 */

/** What the team's reads read with: its connection and connector, its queries and reads by target, and its start date. */
export type ReadsReading = Connecting & StartDateReaching

/** Whether a pick has a read made since its query's: none older than it. */
export function readSince(pickRead: SavedRead | undefined, queryRead: SavedRead): pickRead is SavedRead {
  return pickRead !== undefined && Date.parse(pickRead.readAt) >= Date.parse(queryRead.readAt)
}

/**
 * Whether a query's read says which of its tickets a pick (by its query) matches (`Ticket.choices`), so the pick's
 * tickets are counted from it, with no read of its own (#518): the read is complete, every ticket says which choices it
 * matches, and one of them names the pick. A pick none names, as when the tracker words its query otherwise, or of an
 * incomplete read, is read on its own instead, rather than counted from part of its tickets.
 */
export function attributed(read: SavedRead, pick: string): boolean {
  return !read.incomplete && read.tickets.every(({ choices }) => choices !== undefined) && read.tickets.some(({ choices }) => choices?.includes(pick))
}

/**
 * The one pick rule: which picks of a step's query are read on their own, each by its query. Only a query of several
 * picks the picker shows as its chips has any: a lone pick's read is its query's, and a query written by hand has
 * none. Comparable work's are all read alone, as its chips' pace is each pick's own; the milestone query's only where
 * its query's read (`queryRead`) doesn't say which tickets the pick matches (`attributed`).
 */
export function picksReadAlone(tracker: TrackerFacts, stepQuery: StepQuery, saved: MilestoneQuery | undefined, queryRead: SavedRead | undefined): string[] {
  if (!hasQuery(saved) || saved.picks.length < 2 || !chipsShow(tracker, saved)) return []
  const alone = ({ query }: { query: string }) => stepQuery.kind === 'comparableWork' || !(queryRead && attributed(queryRead, query))
  return saved.picks.filter(alone).map(({ query }) => query)
}

/** Each step, its query and the picks read alone of it (`picksReadAlone`), from the team's queries and reads. */
function stepsOf({ milestoneQueries, reads }: TeamQueries, teamId: string, tracker: TrackerFacts) {
  return [MILESTONE_QUERY, COMPARABLE_WORK].flatMap((stepQuery) => {
    const saved = stepQuery.saved(milestoneQueries, teamId)
    if (!hasQuery(saved)) return []
    const queryRead = reads.savedRead({ teamId, query: saved.query })
    const picks = picksReadAlone(tracker, stepQuery, saved, queryRead)
    return [{ stepQuery, query: saved.query, queryRead, all: saved.picks.map(({ query }) => query), picks }]
  })
}

/** A read made, of a query. */
type Made = { query: string; read: QueryRead }

/** A failed read's failure, as asked for at `at`, without the saved read it leaves in use. */
function failedAt(read: Extract<QueryRead, { ok: false }>, at: string): FailedRead {
  return read.failure === 'invalidQuery' ? { failure: read.failure, message: read.message, at } : { failure: read.failure, at }
}

/** Each query's read failing as it did, or no longer (`undefined`), a read made forgetting why the last one failed. */
const failedEach = (made: readonly Made[], at: string): Record<string, FailedRead | undefined> =>
  Object.fromEntries(made.map(({ query, read }) => [query, read.ok ? undefined : failedAt(read, at)]))

/**
 * The one failure rule: of the reads of steps' queries, a read the tracker rejected, or that reaches outside the
 * connection, is flagged as its query's; any other failure is the whole's, the first; each read made clears its own.
 */
function failuresOf(
  connection: Connection,
  made: readonly Made[],
  at: string,
): { whole: FailedRead | undefined; queries: Record<string, FailedRead | undefined> } {
  const queries: Record<string, FailedRead | undefined> = {}
  let whole: FailedRead | undefined
  for (const { query, read } of made) {
    const failed = read.ok ? undefined : failedAt(read, at)
    const rejected = !read.ok && rejectionOf(connection, read) !== undefined
    queries[query] = rejected ? failed : undefined
    if (!rejected) whole ??= failed
  }
  return { whole, queries }
}

/** `failures` with each query in `change` failing as it says, or no longer (`undefined`); none once none is left. */
function changed(failures: FailedReads | undefined, change: Record<string, FailedRead | undefined>): FailedReads | undefined {
  const kept = Object.entries({ ...failures, ...change }).filter((entry): entry is [string, FailedRead] => entry[1] !== undefined)
  return kept.length === 0 ? undefined : Object.fromEntries(kept)
}

/** Why the team's reads failed, with the whole's (`whole`, kept as it was when not given), each query's and each pick's as changed. */
function withFailures(
  { whole, queries, picks }: ReadFailures,
  change: { whole?: FailedRead | undefined; queries?: Record<string, FailedRead | undefined>; picks?: Record<string, FailedRead | undefined> },
): ReadFailures {
  const wholeNow = 'whole' in change ? change.whole : whole
  const queriesNow = changed(queries, change.queries ?? {})
  const picksNow = changed(picks, change.picks ?? {})
  return { ...(wholeNow && { whole: wholeNow }), ...(queriesNow && { queries: queriesNow }), ...(picksNow && { picks: picksNow }) }
}

/** Keeps why the team's reads failed, as `change` changes it (`withFailures`). */
function keepFailed(setup: SetupStorage, teamId: string, change: Parameters<typeof withFailures>[1]): void {
  setup.saveReadFailures(teamId, withFailures(setup.readFailures(teamId) ?? {}, change))
}

/**
 * The team's connection and connector, to read with; or none, as nothing is read: unconnected, or the keychain failing,
 * which is kept as the whole's failure where `keepKeychain` says so.
 */
async function connectorOf(
  reading: ReadsReading,
  teamId: string,
  readAt: string,
  keepKeychain: boolean,
): Promise<{ connection: Connection; connector: Connector } | 'keychainFailed' | undefined> {
  const connected = await teamConnection(reading, teamId)
  if (!connected) return undefined
  if (connected.connector !== 'keychainFailed') return { connection: connected.connection, connector: connected.connector }
  if (keepKeychain) keepFailed(reading.setup, teamId, { whole: { failure: 'keychainFailed', at: readAt } })
  return 'keychainFailed'
}

/**
 * At Check, reads, as at `readAt`, each pick read alone (`picksReadAlone`) that has no read since its query's, so the
 * summary can give each pick its counts; one its query's read says no longer fails. Why a pick's read failed is kept
 * in the draft, as setup is open at Check, its queries the draft's, until "Use these".
 */
export async function readPicks(reading: ReadsReading, teamId: string, readAt: string): Promise<void> {
  const { setup } = reading
  if (!setup.setupState(teamId).open) return
  const connected = await connectorOf(reading, teamId, readAt, false)
  if (typeof connected !== 'object') return
  const current = withTeamQueries(reading, 'current')
  const cleared: Record<string, undefined> = {}
  const change: Record<string, FailedRead | undefined> = {}
  for (const { queryRead, all, picks } of stepsOf(current, teamId, trackerOf(connected.connection))) {
    if (!queryRead) continue
    // a pick not read alone, as its query's read now says its tickets, fails no longer, unless another step's reads it
    for (const query of all) if (!picks.includes(query)) cleared[query] = undefined
    for (const query of picks) {
      if (readSince(current.reads.savedRead({ teamId, query }), queryRead)) continue
      const read = await readQuery(connected.connector, current, { teamId, query, readAt })
      change[query] = read.ok ? undefined : failedAt(read, readAt)
    }
  }
  setup.saveDraftPickFailures(teamId, changed(setup.setupDraft(teamId)?.pickFailures, { ...cleared, ...change }))
}

/**
 * A query saved in its step, its read made: each of its picks read alone (`picksReadAlone`) read too, where the step
 * says each one's pace (comparable work's); the milestone query's wait for Check. A pick's read failing leaves its
 * chip without its pace, and nothing else.
 */
export async function readPicksOnSave(
  connector: Connector,
  queries: Parameters<typeof readQuery>[1],
  step: { stepQuery: StepQuery; tracker: TrackerFacts; saved: MilestoneQuery },
  teamId: string,
  readAt: string,
): Promise<void> {
  const { stepQuery, tracker, saved } = step
  if (stepQuery.kind !== 'comparableWork') return
  for (const query of picksReadAlone(tracker, stepQuery, saved, undefined)) await readQuery(connector, queries, { teamId, query, readAt })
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
 * tracker take each new read, typed ones stay as typed. Each pick read alone is read at Check (`readPicks`), so its
 * count is from then, its read now older than its query's; but comparable work's, each counted and paced from its own
 * read, and one whose own read is outdated (#524) are read again here too, why one fails kept as its pick's. Read only once setup is closed done, never while its steps are open, as
 * the summary is shown only then. A read that fails saves nothing, so its saved read stays in use, and why is kept
 * (`failuresOf`), so the summary says it until a read is saved after it.
 */
export async function submitReadAgain(reading: ReadsReading, teamId: string, readAt: string): Promise<ReadAgainSubmitted> {
  const state = reading.setup.setupState(teamId)
  if (state.open || state.closed !== 'done') return { kind: 'unchanged' }
  const connected = await connectorOf(reading, teamId, readAt, true)
  if (connected === undefined) return { kind: 'unchanged' }
  if (connected === 'keychainFailed') return { kind: 'failed' }
  const { connection, connector } = connected
  const saved = withTeamQueries(reading, 'saved')
  const steps = stepsOf(saved, teamId, trackerOf(connection))
  // comparable work's picks too, each counted and paced from its own read; the milestone query's whose read is outdated (#524)
  const again = (stepQuery: StepQuery, query: string) => stepQuery.kind === 'comparableWork' || saved.reads.savedRead({ teamId, query })?.outdated
  const picks = steps.flatMap(({ stepQuery, picks }) => picks.filter((query) => again(stepQuery, query)))
  const read = (query: string): Promise<Made> => readQuery(connector, saved, { teamId, query, readAt }).then((made) => ({ query, read: made }))
  const [made, picksMade] = await Promise.all([Promise.all(steps.map(({ query }) => read(query))), Promise.all(picks.map(read))])
  const { whole, queries } = failuresOf(connection, made, readAt)
  keepFailed(reading.setup, teamId, { whole, queries, picks: failedEach(picksMade, readAt) })
  return whole || Object.values(queries).some((failed) => failed !== undefined) ? { kind: 'failed' } : { kind: 'read' }
}

/**
 * After the milestone is saved, with a costing: where its start date moved before what the milestone query's read
 * reaches, that query read again from it, so spent so far counts from the new start date; the saved read, and while
 * setup is open the draft's too, as "Use these" saves it over the saved one. The saved read failing is kept as a read
 * by hand's (`failuresOf`), with Read again to try again; the draft's, the summary not shown, keeps its read.
 * Otherwise nothing is read.
 */
export async function readToStartDate(reading: ReadsReading, teamId: string, readAt: string): Promise<ReadAgainSubmitted> {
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
  const connected = await connectorOf(
    reading,
    teamId,
    readAt,
    toRead.some(({ target }) => target === 'saved'),
  )
  if (connected === undefined) return { kind: 'unchanged' }
  if (connected === 'keychainFailed') return { kind: 'failed' }
  let kind: ReadAgainSubmitted['kind'] = 'read'
  for (const { target, query } of toRead) {
    // a draft holding no read of its own has the saved one, just read to the start date
    if (short(target) === undefined) continue
    const read = await readQuery(connected.connector, withTeamQueries(reading, target), { teamId, query, readAt })
    if (target !== 'saved') continue
    if (!read.ok) kind = 'failed'
    keepFailed(reading.setup, teamId, failuresOf(connected.connection, [{ query, read }], readAt))
  }
  return { kind }
}

/**
 * "Use these": what of the team's setup draft is saved over what's saved. Its reads only of the queries then in use and
 * their picks (none of a candidate opened and left unpicked, which a later read of it doesn't need: one that finds it
 * ended reads again from its last ticket); and why its picks' reads failed over why theirs did, a pick read well in
 * it failing no longer. Storage then saves them, with the draft's queries, and discards the draft.
 */
export function useThese(reading: Pick<ReadsReading, 'setup' | 'queries'>, teamId: string): void {
  const { setup } = reading
  const draft = setup.setupDraft(teamId)
  const { milestoneQueries } = withTeamQueries(reading, 'current')
  const inUse = new Set(
    [milestoneQueries.milestoneQuery(teamId), milestoneQueries.comparableWorkQuery(teamId)].flatMap((saved) =>
      saved ? [saved.query, ...saved.picks.map(({ query }) => query)] : [],
    ),
  )
  const readWell = Object.fromEntries((draft?.reads ?? []).map(({ query }) => [query, undefined]))
  reading.queries.applySetupDraft(teamId, {
    reads: (draft?.reads ?? []).map(({ query }) => query).filter((query) => inUse.has(query)),
    readFailures: withFailures(setup.readFailures(teamId) ?? {}, { picks: { ...readWell, ...draft?.pickFailures } }),
  })
}
