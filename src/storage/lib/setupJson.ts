import { choiceKindOf, type Choice } from '../../model/choice.js'
import type { Connection } from '../../model/connection.js'
import { PACE_MODES, TICKETS_SOURCES, type PaceMode, type TicketsSource } from '../../model/milestoneInputs.js'
import type { MilestoneQuery } from '../../model/milestoneQuery.js'
import type { FailedRead, FailedReads, ReadFailures } from '../../model/readFailures.js'
import type { SavedRead } from '../../model/savedRead.js'
import type { SetupDraft } from '../../model/setupDraft.js'
import type { Ticket } from '../../model/ticket.js'
import type { ConnectionChange, SetupClosed, SetupState } from '../storage.js'
import { isBoolean, isListOf, isObject, isOneOf, isRecordOf, isString, optional } from './storedJson.js'

/*
 * What storage keeps for setup, as both storages read it back: the SQLite file keeps a query's picks as JSON
 * (milestoneQueryTables.ts) and the rest in columns (setupTables.ts); browser storage keeps it all as JSON
 * (webSetup.ts, webReads.ts). A value this version doesn't know (left by a later one, say) is read back as nothing,
 * in either storage, rather than as something it isn't; a shape it doesn't know is refused.
 */

/** How setup can be closed. */
const SETUP_CLOSED: readonly SetupClosed[] = ['done', 'skipped']

/** What an opening of setup can have done to the connection. */
const CONNECTION_CHANGES: readonly ConnectionChange[] = ['made', 'changed']

/** Every failure a read can have. */
const FAILURES: readonly FailedRead['failure'][] = ['invalidQuery', 'outOfScope', 'notFound', 'unauthorised', 'unavailable', 'keychainFailed']

/**
 * Where setup stands, from whether it is `open`, how it was `closed` (or, open, how it was closed before it was
 * reopened) and the opening's change to the `connection`. Closed in a way this version doesn't know, it is open, so the
 * steps show; an opening's change to the connection it doesn't know is none.
 */
export function setupStateOf(open: boolean, closed: unknown, connection: unknown): SetupState {
  const known = SETUP_CLOSED.find((each) => each === closed)
  if (!open) return known ? { open: false, closed: known } : { open: true }
  const change = CONNECTION_CHANGES.find((each) => each === connection)
  return { open: true, ...(known && { reopened: known }), ...(change && { connection: change }) }
}

/** A drafted source of tickets remaining: none for none, or one this version doesn't know. */
export const ticketsSourceOf = (value: unknown): TicketsSource | undefined => TICKETS_SOURCES.find((known) => known === value)

/** A drafted pace mode: none for none, or one this version doesn't know. */
export const paceModeOf = (value: unknown): PaceMode | undefined => PACE_MODES.find((known) => known === value)

/** The sources drafted at Check, each only if this version knows it; none when it knows neither. */
export function sourcesOf(ticketsSource: unknown, paceMode: unknown): SetupDraft['sources'] {
  const ticketsRemaining = ticketsSourceOf(ticketsSource)
  const pace = paceModeOf(paceMode)
  return ticketsRemaining || pace ? { ...(ticketsRemaining && { ticketsRemaining }), ...(pace && { pace }) } : undefined
}

/** A failed read, from its failure, message (an `invalidQuery`'s only) and when it was asked for; none for a failure this version doesn't know. */
export function failedReadOf(failure: unknown, message: unknown, at: string): FailedRead | undefined {
  const known = FAILURES.find((each) => each === failure)
  if (!known) return undefined
  return known === 'invalidQuery' ? { failure: known, message: String(message ?? ''), at } : { failure: known, at }
}

/** A failed read's failure, message (an `invalidQuery`'s only) and when it was asked for, as storage keeps them. */
export function failureKept(failed: FailedRead): [string, string | null, string] {
  return [failed.failure, failed.failure === 'invalidQuery' ? failed.message : null, failed.at]
}

/** A pick as stored: its kind (one this version may not know), name and query. */
export interface StoredPick {
  kind: string
  name: string
  query: string
}

/** A pick as stored (`StoredPick`). */
export const isStoredPick = (value: unknown): value is StoredPick => isObject(value) && isString(value.kind) && isString(value.name) && isString(value.query)

/** The picks as stored: each one's kind, name and query, in order, and nothing else of it. */
export const picksKept = (picks: readonly Choice[]): StoredPick[] => picks.map(({ kind, name, query }) => ({ kind, name, query }))

/**
 * The picks as stored, in order, less any of a kind this version doesn't know (written by a later one, say), which it
 * couldn't show as a chip. The query beside them is kept as written, so it stays in use: the step opens it for
 * editing, as its picks no longer make it.
 */
export const knownPicks = (stored: readonly StoredPick[]): Choice[] =>
  stored.flatMap(({ kind, name, query }) => {
    const known = choiceKindOf(kind)
    return known ? [{ kind: known, name, query }] : []
  })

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

/** Why the team's reads failed, from each kind's failed reads as read back: none when none is left. */
export function readFailuresOf(whole: FailedRead | undefined, queries: FailedReads | undefined, picks: FailedReads | undefined): ReadFailures | undefined {
  const failures: ReadFailures = { ...(whole && { whole }), ...(queries && { queries }), ...(picks && { picks }) }
  return Object.keys(failures).length === 0 ? undefined : failures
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
