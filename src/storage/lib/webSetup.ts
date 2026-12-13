import type { Connection } from '../../model/connection.js'
import type { ConnectionStorage, MilestoneQueryStorage, SetupStorage } from '../storage.js'
import {
  connectionKept,
  failedReadKept,
  failedReadsKept,
  failedReadOf,
  failedReadsOf,
  isStoredConnection,
  isStoredFailedRead,
  isStoredFailedReads,
  isStoredQuery,
  queryKept,
  queryOf,
  readFailuresOf,
  setupStateOf,
  type StoredFailedRead,
  type StoredQuery,
} from './setupJson.js'
import { isBoolean, isObject, isRecordOf, isString, optional } from './storedJson.js'

/*
 * What browser storage keeps for setup in its main value, behind webStorage.ts, beside the teams and their inputs:
 * each team's connection, its milestone query and comparable work's, where its setup stands, and why its reads failed.
 * All small; the reads and the setup draft, which holds reads, are kept under keys of their own (webReads.ts).
 */

/** Where the team's setup stands, as kept: how it was closed, or, open, how it was closed before it was reopened. */
interface StoredSetupState {
  open: boolean
  closed?: string
  reopened?: string
  connection?: string
}

/** Why the team's reads failed, as kept. */
interface StoredReadFailures {
  whole?: StoredFailedRead
  queries?: Record<string, StoredFailedRead>
  picks?: Record<string, StoredFailedRead>
}

/** What the main value keeps for setup, each by team ID: all missing in data from a build before #540. */
export interface StoredSetup {
  connections: Record<string, Connection>
  milestoneQueries: Record<string, StoredQuery>
  comparableWorkQueries: Record<string, StoredQuery>
  setups: Record<string, StoredSetupState>
  readFailures: Record<string, StoredReadFailures>
}

/** Nothing kept for setup yet, as a first launch, or data from a build before #540, has. */
export const noSetup = (): StoredSetup => ({ connections: {}, milestoneQueries: {}, comparableWorkQueries: {}, setups: {}, readFailures: {} })

const isStoredSetupState = (value: unknown): value is StoredSetupState =>
  isObject(value) && isBoolean(value.open) && optional(isString)(value.closed) && optional(isString)(value.reopened) && optional(isString)(value.connection)

const isStoredReadFailures = (value: unknown): value is StoredReadFailures =>
  isObject(value) && optional(isStoredFailedRead)(value.whole) && optional(isStoredFailedReads)(value.queries) && optional(isStoredFailedReads)(value.picks)

/** Whether `value`, the main value, holds what it keeps for setup as this version reads it: each part may be missing. */
export function isStoredSetup(value: Record<string, unknown>): boolean {
  const { connections, milestoneQueries, comparableWorkQueries, setups, readFailures } = value
  return (
    optional(isRecordOf(isStoredConnection))(connections) &&
    optional(isRecordOf(isStoredQuery))(milestoneQueries) &&
    optional(isRecordOf(isStoredQuery))(comparableWorkQueries) &&
    optional(isRecordOf(isStoredSetupState))(setups) &&
    optional(isRecordOf(isStoredReadFailures))(readFailures)
  )
}

/** What setup keeps in the main value: `stored()` reads it, or throws its refusal; `write()` writes the main value back whole. */
export function webSetup(
  stored: () => StoredSetup,
  write: () => void,
): ConnectionStorage & MilestoneQueryStorage & Pick<SetupStorage, 'setupState' | 'saveSetupState' | 'readFailures' | 'saveReadFailures'> {
  return {
    saveConnection(teamId, connection) {
      stored().connections[teamId] = connectionKept(connection)
      write()
    },

    connection(teamId) {
      const connection = stored().connections[teamId]
      return connection && connectionKept(connection)
    },

    removeConnection(teamId) {
      delete stored().connections[teamId]
      write()
    },

    saveMilestoneQuery(teamId, milestoneQuery) {
      stored().milestoneQueries[teamId] = queryKept(milestoneQuery)
      write()
    },

    milestoneQuery(teamId) {
      const query = stored().milestoneQueries[teamId]
      return query && queryOf(query)
    },

    saveComparableWorkQuery(teamId, comparableWorkQuery) {
      stored().comparableWorkQueries[teamId] = queryKept(comparableWorkQuery)
      write()
    },

    comparableWorkQuery(teamId) {
      const query = stored().comparableWorkQueries[teamId]
      return query && queryOf(query)
    },

    setupState(teamId) {
      const state = stored().setups[teamId]
      if (state === undefined) return { open: true }
      return setupStateOf(state.open, state.open ? state.reopened : state.closed, state.connection)
    },

    saveSetupState(teamId, state) {
      stored().setups[teamId] = state.open
        ? { open: true, ...(state.reopened && { reopened: state.reopened }), ...(state.connection && { connection: state.connection }) }
        : { open: false, closed: state.closed }
      write()
    },

    readFailures(teamId) {
      const failures = stored().readFailures[teamId]
      if (failures === undefined) return undefined
      const whole = failures.whole && failedReadOf(failures.whole.failure, failures.whole.message, failures.whole.at)
      return readFailuresOf(whole, failures.queries && failedReadsOf(failures.queries), failures.picks && failedReadsOf(failures.picks))
    },

    saveReadFailures(teamId, { whole, queries = {}, picks = {} }) {
      const kept: StoredReadFailures = {
        ...(whole && { whole: failedReadKept(whole) }),
        ...(Object.keys(queries).length > 0 && { queries: failedReadsKept(queries) }),
        ...(Object.keys(picks).length > 0 && { picks: failedReadsKept(picks) }),
      }
      const { readFailures } = stored()
      if (Object.keys(kept).length === 0) delete readFailures[teamId]
      else readFailures[teamId] = kept
      write()
    },
  }
}
