import type { Connection } from '../../model/connection.js'
import type { ConnectionStorage, MilestoneQueryStorage, SetupStorage } from '../storage.js'
import {
  connectionKept,
  failedReadKept,
  failedReadsKept,
  failedReadsOf,
  isStoredConnection,
  isStoredFailedRead,
  isStoredFailedReads,
  isStoredQuery,
  queryKept,
  queryOf,
  type StoredFailedRead,
  type StoredQuery,
} from './webSetupJson.js'
import { failedReadOf, readFailuresOf, setupStateOf } from './setupValues.js'
import { isBoolean, isObject, isRecordOf, isString, optional } from './storedJson.js'
import { held, readKey, writeKey, type KeyValueStore, type StoredKey } from './webStore.js'

/*
 * What browser storage keeps for setup, behind webStorage.ts: each team's connection, its milestone query and
 * comparable work's, where its setup stands, and why its reads failed. Kept under a key of its own, apart from the main
 * value, so a value there this version can't read (a later build's tracker, say) refuses only setup, never the EM's
 * inputs. The reads and the setup draft, which holds reads, are kept under keys of their own too (webReads.ts).
 */

/** Where what setup keeps is kept: all but the reads and the setup draft. */
const SETUP_KEY = 'forecaster.setup'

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

/** What setup keeps, each by team ID: none in data from a build before #540. */
interface StoredSetup {
  connections: Record<string, Connection>
  milestoneQueries: Record<string, StoredQuery>
  comparableWorkQueries: Record<string, StoredQuery>
  setups: Record<string, StoredSetupState>
  readFailures: Record<string, StoredReadFailures>
}

const isStoredSetupState = (value: unknown): value is StoredSetupState =>
  isObject(value) && isBoolean(value.open) && optional(isString)(value.closed) && optional(isString)(value.reopened) && optional(isString)(value.connection)

const isStoredReadFailures = (value: unknown): value is StoredReadFailures =>
  isObject(value) && optional(isStoredFailedRead)(value.whole) && optional(isStoredFailedReads)(value.queries) && optional(isStoredFailedReads)(value.picks)

/** What setup keeps, as this version reads it: each part may be missing. */
function isStoredSetup(value: unknown): value is Partial<StoredSetup> {
  if (!isObject(value)) return false
  const { connections, milestoneQueries, comparableWorkQueries, setups, readFailures } = value
  return (
    optional(isRecordOf(isStoredConnection))(connections) &&
    optional(isRecordOf(isStoredQuery))(milestoneQueries) &&
    optional(isRecordOf(isStoredQuery))(comparableWorkQueries) &&
    optional(isRecordOf(isStoredSetupState))(setups) &&
    optional(isRecordOf(isStoredReadFailures))(readFailures)
  )
}

/** Setup's key, and the check it is read with. */
export const SETUP_STORED: StoredKey = { key: SETUP_KEY, check: isStoredSetup }

/**
 * What setup keeps in `store`, under its own key, read once as the storage opens, as the main value is. When the
 * browser gives no storage or refuses it, it is kept in memory only, until the page closes; a value there this version
 * can't read makes every read and save of it throw, naming the key, so what is there is kept.
 */
export function webSetup(
  store: KeyValueStore | undefined,
): ConnectionStorage & MilestoneQueryStorage & Pick<SetupStorage, 'setupState' | 'saveSetupState' | 'readFailures' | 'saveReadFailures'> {
  const empty: StoredSetup = { connections: {}, milestoneQueries: {}, comparableWorkQueries: {}, setups: {}, readFailures: {} }
  const kept = readKey(store, SETUP_KEY, isStoredSetup, { empty })
  const stored = (): StoredSetup => held(kept)
  const write = (): void => writeKey(store, SETUP_KEY, JSON.stringify(stored()))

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
