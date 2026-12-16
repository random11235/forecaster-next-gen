import type { ChoiceKind } from '../../model/choice.js'
import type { Connection } from '../../model/connection.js'
import type { MilestoneQuery } from '../../model/milestoneQuery.js'
import type { FailedRead } from '../../model/readFailures.js'
import type { SavedRead } from '../../model/savedRead.js'
import type { Ticket } from '../../model/ticket.js'
import type { SetupStorage, TeamQueries } from '../../storage/storage.js'
import { LEAF_NOTE } from './queryStep.js'
import { readFlag, rejectionOf } from './readSaid.js'
import { chipsShow } from './stepQueryEdit.js'
import { attributed, picksReadAlone, readSince } from './teamReads.js'
import { COMPARABLE_WORK, hasQuery, MILESTONE_QUERY, type QueryName, type StepQuery } from './stepQuery.js'
import { readOn } from './calendarDate.js'
import { trackerOf, type TrackerFacts } from './trackers.js'
import { tokenRefused, type Connecting } from './connection.js'

/**
 * Setup done: the tracker, the repo or project read, and when the milestone's tickets were last read, if they were;
 * what the milestone query reads, and comparable work's when it has one; the leaf-and-epics line, once; and only
 * what is wrong with those reads.
 */
export interface SetupSummary {
  kind: 'summary'
  tracker: string
  where: string
  /** In the EM's time zone: "4 Nov 09:12". */
  readOn?: string
  milestone: SummaryRow
  /** None without comparable work. */
  comparable?: SummaryRow
  /** Once beneath the rows, when a read by hand leaves a row of several picks without their counts (`COUNTS_WAIT`). */
  countsWait?: string
  /** "Leaf tickets only. Epics include their sub-epics." */
  note: string
  /** Problem flags only: none for a working setup. */
  flags: SummaryFlag[]
  /** When the last read by hand failed as a whole, flagged among `flags`: the connection isn't working. */
  failing?: true
}

/**
 * A summary row: the picks, each with its kind, which the screens name (`KIND_NAMES`), and with its counts of
 * matches, open and finished, where it has them (`pickCounts`), and with several, that they combine as any-of
 * (`anyOf`); or the query as written by hand, with no counts.
 */
export type SummaryRow = { picks: SummaryPick[]; anyOf?: string } | { query: string }

/** A pick on a summary row: "#41 Checkout v2 (epic): 30 open · 2 finished". */
export interface SummaryPick {
  name: string
  kind: ChoiceKind
  /**
   * The tickets the pick matches, open and finished, as far back as its query is read: from its query's read where
   * that says which pick matches each ticket, else from the pick's own read; none until that is read whole since its
   * query was.
   */
  counts?: PickCounts
}

/** A pick's tickets: those open, and those finished in the read. */
export interface PickCounts {
  open: number
  finished: number
}

/** Beneath a row of several picks: how they combine. */
const ANY_OF = 'A ticket counts when any pick matches it.'

/**
 * What is wrong with a query's saved read, or why its last read or one of its picks' failed, and which query's it is
 * (`of`, by its name as its step labels it); or, with no query named, why the last read by hand failed as a whole, the
 * saved reads staying in use. `change: 'connect'` offers Change, opening the Connect step, for a token or repo the
 * tracker refused; `change: 'signIn'`, in the web build, Sign in with GitHub, for a sign-in GitHub refused (#545).
 */
export interface SummaryFlag {
  of?: QueryName
  flag: string
  change?: 'connect' | 'signIn'
}

/**
 * What the summary reads: the saved queries and their reads, dated in the EM's time zone, why the last reads failed,
 * and where the token is kept, which says how a refused one is mended.
 */
export type SummaryReading = TeamQueries & Pick<Connecting, 'secrets'> & { setup: Pick<SetupStorage, 'readFailures'>; timeZone: string }

/**
 * The summary of the team's setup, done, on `connection`: its tracker and where it reads, when the milestone query
 * was last read, a row for each query, and only problem flags, from the saved queries and reads and why the last reads
 * failed (`failedFlags`), and where a query's read is outdated, made by a release before #524, that Read again
 * brings it up to date.
 */
export function summaryOf(reading: SummaryReading, teamId: string, connection: Connection): SetupSummary {
  const tracker = trackerOf(connection)
  const saved = reading.milestoneQueries.milestoneQuery(teamId)
  const read = saved && reading.reads.savedRead({ teamId, query: saved.query })
  const comparable = reading.milestoneQueries.comparableWorkQuery(teamId)
  const comparableRead = hasQuery(comparable) ? reading.reads.savedRead({ teamId, query: comparable.query }) : undefined
  const failed = failedFlags(reading, teamId, connection)
  const milestone = rowOf(reading, teamId, tracker, MILESTONE_QUERY, saved ?? { picks: [], query: '' })
  const comparableRow = hasQuery(comparable) ? rowOf(reading, teamId, tracker, COMPARABLE_WORK, comparable) : undefined
  return {
    kind: 'summary',
    tracker: tracker.name,
    where: tracker.where(connection),
    ...(read && { readOn: readOn(read.readAt, reading.timeZone) }),
    milestone: milestone.row,
    ...(comparableRow && { comparable: comparableRow.row }),
    ...((milestone.countsWait || comparableRow?.countsWait) && { countsWait: COUNTS_WAIT }),
    note: LEAF_NOTE,
    ...(failed.whole.length > 0 && { failing: true }),
    flags: [
      ...failed.whole,
      ...(read?.outdated || comparableRead?.outdated ? [{ flag: OUTDATED }] : []),
      ...(failed.of(MILESTONE_QUERY, saved) ?? flagOf(read, tracker.name, MILESTONE_QUERY)),
      ...(failed.of(COMPARABLE_WORK, comparable) ?? flagOf(comparableRead, tracker.name, COMPARABLE_WORK)),
    ],
  }
}

/**
 * The flags of the team's failed reads that no read has been saved since: a read by hand failed as a whole; and for
 * a step's query (`of`), its own read failed, else each of its picks read alone (`picksReadAlone`) whose own read
 * failed, or none.
 */
function failedFlags(reading: SummaryReading, teamId: string, connection: Connection) {
  const { whole, queries = {}, picks: pickFailures = {} } = reading.setup.readFailures(teamId) ?? {}
  const since = (failed: FailedRead | undefined, query: string | undefined): failed is FailedRead => {
    const read = query === undefined ? undefined : reading.reads.savedRead({ teamId, query })
    return failed !== undefined && (read === undefined || Date.parse(read.readAt) <= Date.parse(failed.at))
  }
  const saved = reading.milestoneQueries.milestoneQuery(teamId)
  return {
    whole: since(whole, saved?.query) ? [failedRead(reading, connection, whole)] : [],
    of(stepQuery: StepQuery, savedQuery: MilestoneQuery | undefined): SummaryFlag[] | undefined {
      if (!hasQuery(savedQuery)) return undefined
      const failed = queries[savedQuery.query]
      if (since(failed, savedQuery.query)) return [{ ...queryFailedFlag(reading, connection, failed), of: stepQuery.name }]
      const queryRead = reading.reads.savedRead({ teamId, query: savedQuery.query })
      const alone = picksReadAlone(trackerOf(connection), stepQuery, savedQuery, queryRead)
      const picks = savedQuery.picks.filter((pick) => alone.includes(pick.query) && since(pickFailures[pick.query], pick.query))
      return picks.length === 0 ? undefined : picks.map(({ name }) => ({ of: stepQuery.name, flag: pickFailed(name) }))
    },
  }
}

/** A query's own read failed: rejected or reaching outside the connection, as its step says it; else as a read failing whole. */
function queryFailedFlag(reading: SummaryReading, connection: Connection, failed: FailedRead): SummaryFlag {
  const rejection = failed.failure === 'keychainFailed' ? undefined : rejectionOf(connection, failed)
  return rejection === undefined ? failedRead(reading, connection, failed) : { flag: rejection }
}

/** A pick whose own read at Check failed: "#57 Search revamp couldn’t be read on its own, so it shows no count…". */
const pickFailed = (name: string) => `${name} couldn’t be read on its own, so it shows no count. Change, then Check, reads it again.`

/**
 * What is wrong with a query's saved read, as its step says it (`readFlag`): incomplete, or the milestone's matching
 * nothing. None for a read that is fine, or none.
 */
function flagOf(read: SavedRead | undefined, trackerName: string, stepQuery: StepQuery): SummaryFlag[] {
  const flag = read && readFlag(read, trackerName, stepQuery)?.flag
  return flag === undefined ? [] : [{ of: stepQuery.name, flag }]
}

/**
 * A query's row: its picks with their kinds and counts when the picker shows it as their chips (each pick read alone,
 * `picksReadAlone`, from its own read; another from its query's where that says its tickets), and with several,
 * that they combine as any-of; else the query as written. And whether its counts wait for Check, a read by hand having
 * read the query since some of several picks, where the query's read doesn't say which pick matches each ticket.
 */
function rowOf(
  reading: SummaryReading,
  teamId: string,
  tracker: TrackerFacts,
  stepQuery: StepQuery,
  saved: MilestoneQuery,
): { row: SummaryRow; countsWait: boolean } {
  if (!chipsShow(tracker, saved)) return { row: { query: saved.query }, countsWait: false }
  const queryRead = reading.reads.savedRead({ teamId, query: saved.query })
  const alone = picksReadAlone(tracker, stepQuery, saved, queryRead)
  const picks = saved.picks.map(({ name, kind, query }) => {
    // a pick read alone (`picksReadAlone`) is counted from its own read; a lone pick's read is its query's
    const fromQuery = queryRead !== undefined && !alone.includes(query) && attributed(queryRead, query)
    const pickRead = fromQuery ? undefined : reading.reads.savedRead({ teamId, query })
    const counts = queryRead && (fromQuery ? attributedCounts(queryRead, query) : pickCounts(pickRead, queryRead))
    return {
      pick: { name, kind, ...(counts !== undefined && { counts }) },
      readBefore: queryRead !== undefined && pickRead !== undefined && !readSince(pickRead, queryRead),
    }
  })
  const several = picks.length > 1
  // a read by hand reads the query, not each of several picks, so their counts wait for Check
  return { row: { picks: picks.map(({ pick }) => pick), ...(several && { anyOf: ANY_OF }) }, countsWait: several && picks.some(({ readBefore }) => readBefore) }
}

/** Why a row of several picks shows them without their counts: a read by hand reads each query whole; Check reads each pick. */
const COUNTS_WAIT = 'After Read again, picks show no counts. Change, then Check, counts them.'

/** Tickets as counts, open and finished. */
function countsOf(tickets: readonly Ticket[]): PickCounts {
  const finished = tickets.filter(({ finishedAt }) => finishedAt !== undefined).length
  return { open: tickets.length - finished, finished }
}

/** A pick's counts from its query's complete read, which says which picks match each ticket: those it matches. */
const attributedCounts = (queryRead: SavedRead, pick: string): PickCounts => countsOf(queryRead.tickets.filter(({ choices }) => choices?.includes(pick)))

/**
 * A pick's counts from its own read. A lone pick's read is its query's. None for a pick not read since its query was
 * (its counts could be of other picks than these), nor for one read in part.
 */
function pickCounts(pickRead: SavedRead | undefined, queryRead: SavedRead): PickCounts | undefined {
  if (!readSince(pickRead, queryRead) || pickRead.incomplete) return undefined
  return countsOf(pickRead.tickets)
}

/**
 * Why a read failed as a whole, the saved reads staying in use: the tracker unreachable or rate-limited, the token or
 * repo refused, or this computer's keychain not giving the token.
 */
function failedRead(reading: SummaryReading, connection: Connection, { failure }: FailedRead): SummaryFlag {
  const tracker = trackerOf(connection)
  switch (failure) {
    case 'keychainFailed':
      return { flag: KEYCHAIN_UNUSED }
    case 'unauthorised':
      return { flag: tokenRefused(reading, connection), change: reading.secrets === 'signIn' ? 'signIn' : 'connect' }
    case 'notFound':
      return { flag: tracker.notFound(connection), change: 'connect' }
    default:
      return { flag: `${tracker.name} can’t be reached just now, or is limiting requests, so the last read stays in use. Try again in a few minutes.` }
  }
}

/** Why a query's read, made by a release before #524, is to be read again. */
const OUTDATED =
  'The last read was made by an earlier version of the Forecaster, which counted tickets closed as not planned as finished and read less far back. Read again to bring it up to date.'

/** Why a read by hand read nothing, when this computer's keychain couldn't give the token. */
const KEYCHAIN_UNUSED =
  'This computer’s keychain couldn’t be used, so nothing was read and the last read stays in use. Check it’s unlocked and that the Forecaster may use it, then try again.'
