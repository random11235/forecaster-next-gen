import { choiceKindOf, type Choice } from '../../model/choice.js'
import { PACE_MODES, TICKETS_SOURCES, type PaceMode, type TicketsSource } from '../../model/milestoneInputs.js'
import type { FailedRead, FailedReads, ReadFailures } from '../../model/readFailures.js'
import type { SetupDraft } from '../../model/setupDraft.js'
import type { ConnectionChange, SetupClosed, SetupState } from '../storage.js'
import { isObject, isString } from './storedJson.js'

/*
 * The values setup keeps, as both storages read them back: the SQLite file (milestoneQueryTables.ts, setupTables.ts)
 * and browser storage (webSetupJson.ts). A value this version doesn't know (left by a later one, say) is read back as
 * nothing, in either storage, rather than as something it isn't.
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

/** Why the team's reads failed, from each kind's failed reads as read back: none when none is left. */
export function readFailuresOf(whole: FailedRead | undefined, queries: FailedReads | undefined, picks: FailedReads | undefined): ReadFailures | undefined {
  const failures: ReadFailures = { ...(whole && { whole }), ...(queries && { queries }), ...(picks && { picks }) }
  return Object.keys(failures).length === 0 ? undefined : failures
}
