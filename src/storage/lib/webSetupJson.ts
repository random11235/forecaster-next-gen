import type { Connection } from '../../model/connection.js'
import type { MilestoneQuery } from '../../model/milestoneQuery.js'
import type { FailedRead, FailedReads } from '../../model/readFailures.js'
import type { SavedRead } from '../../model/savedRead.js'
import type { Ticket } from '../../model/ticket.js'
import { failedReadOf, failureKept, isStoredPick, knownPicks, picksKept, type StoredPick } from './setupValues.js'
import { isBoolean, isListOf, isObject, isOneOf, isRecordOf, isString, optional } from './storedJson.js'

/*
 * What setup keeps, as browser storage keeps it as JSON (webSetup.ts, webReads.ts): each part's shape, checked as it
 * is read back, and each part as kept, nothing of it but what this version knows. A shape it doesn't know is refused;
 * a value it doesn't know is read back as nothing, as the SQLite file reads it (setupValues.ts).
 */

/** A query and its picks as browser storage keeps them. */
export interface StoredQuery {
  query: string
  picks: StoredPick[]
}

export const isStoredQuery = (value: unknown): value is StoredQuery => isObject(value) && isString(value.query) && isListOf(isStoredPick)(value.picks)

/** A query and its picks as kept. */
export const queryKept = ({ query, picks }: MilestoneQuery): StoredQuery => ({ query, picks: picksKept(picks) })

/** A kept query, with the picks this version knows. */
export const queryOf = ({ query, picks }: StoredQuery): MilestoneQuery => ({ query, picks: knownPicks(picks) })

/** A ticket as a read keeps it: its id, finish time and choices, and nothing else of it. */
export const ticketKept = ({ id, finishedAt, choices }: Ticket): Ticket => ({
  id,
  ...(finishedAt !== undefined && { finishedAt }),
  ...(choices !== undefined && { choices: [...choices] }),
})

const isStoredTicket = (value: unknown): value is Ticket =>
  isObject(value) && isString(value.id) && optional(isString)(value.finishedAt) && optional(isListOf(isString))(value.choices)

/** A read as browser storage keeps it. */
export const isStoredRead = (value: unknown): value is SavedRead =>
  isObject(value) &&
  isListOf(isStoredTicket)(value.tickets) &&
  isBoolean(value.incomplete) &&
  isString(value.readAt) &&
  isString(value.finishedSince) &&
  optional(isOneOf([true] as const))(value.outdated)

/** A read as kept, and as read back: its tickets as kept, and nothing of it but what a saved read has. */
export const readKept = ({ tickets, incomplete, readAt, finishedSince, outdated }: SavedRead): SavedRead => ({
  tickets: tickets.map(ticketKept),
  incomplete,
  readAt,
  finishedSince,
  ...(outdated && { outdated }),
})

/** A failed read as browser storage keeps it: its failure, one this version may not know. */
export interface StoredFailedRead {
  failure: string
  message?: string
  at: string
}

export const isStoredFailedRead = (value: unknown): value is StoredFailedRead =>
  isObject(value) && isString(value.failure) && optional(isString)(value.message) && isString(value.at)

/** Failed reads by query, as browser storage keeps them. */
export const isStoredFailedReads = isRecordOf(isStoredFailedRead)

/** A failed read as kept: a message only for an `invalidQuery`. */
export function failedReadKept(failed: FailedRead): StoredFailedRead {
  const [failure, message, at] = failureKept(failed)
  return { failure, ...(message !== null && { message }), at }
}

/** Failed reads by query, as kept. */
export const failedReadsKept = (failed: FailedReads): Record<string, StoredFailedRead> =>
  Object.fromEntries(Object.entries(failed).map(([query, each]) => [query, failedReadKept(each)]))

/** Each failed read kept, by its query, less those of a failure this version doesn't know; none when none is left. */
export function failedReadsOf(stored: Record<string, StoredFailedRead>): FailedReads | undefined {
  const known = Object.entries(stored).flatMap(([query, { failure, message, at }]): [string, FailedRead][] => {
    const failed = failedReadOf(failure, message, at)
    return failed ? [[query, failed]] : []
  })
  return known.length === 0 ? undefined : Object.fromEntries(known)
}

/** A connection as browser storage keeps it: to GitHub or to Jira. */
export const isStoredConnection = (value: unknown): value is Connection =>
  isObject(value) &&
  ((value.tracker === 'github' && isString(value.owner) && isString(value.repo)) ||
    (value.tracker === 'jira' && isString(value.site) && isString(value.projectKey) && isString(value.email)))

/** A connection as kept: nothing of it but its tracker's fields. */
export const connectionKept = (connection: Connection): Connection =>
  connection.tracker === 'github'
    ? { tracker: 'github', owner: connection.owner, repo: connection.repo }
    : { tracker: 'jira', site: connection.site, projectKey: connection.projectKey, email: connection.email }
