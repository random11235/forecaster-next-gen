import type { SavedRead } from '../../model/savedRead.js'
import type { SavedReadStorage, SetupStorage } from '../storage.js'
import {
  failedReadsKept,
  failedReadsOf,
  isStoredFailedReads,
  isStoredQuery,
  isStoredRead,
  queryKept,
  queryOf,
  readKept,
  type StoredFailedRead,
  type StoredQuery,
} from './webSetupJson.js'
import { sourcesOf } from './setupValues.js'
import { isListOf, isObject, isRecordOf, isString, optional } from './storedJson.js'
import { held, readKey, writeKey, type KeyValueStore, type StoredKey } from './webStore.js'

/*
 * The reads in browser storage, behind webStorage.ts: each query's saved read and the one it replaced, and the setup
 * draft, which holds the reads made in setup. Each under a key of its own, apart from the main value and the forecast
 * ledger, so saving a read, which may be large, never writes the EM's inputs or the ledger back, and a value there
 * this version can't read refuses only what is kept under it. Each is read once, as the storage opens, as the main
 * value is.
 */

/** Where each query's saved read and previous read are kept. */
const READS_KEY = 'forecaster.reads'

/** Where each team's setup draft is kept. */
const DRAFTS_KEY = 'forecaster.setupDrafts'

/** A query's reads as kept: its last read, and the one that replaced, if it has been read twice. */
interface StoredQueryReads {
  query: string
  read: SavedRead
  previous?: SavedRead
}

/** Each team's queries' reads, by team ID, in the order first read. */
interface StoredReads {
  teams: Record<string, StoredQueryReads[]>
}

const isStoredQueryReads = (value: unknown): value is StoredQueryReads =>
  isObject(value) && isString(value.query) && isStoredRead(value.read) && optional(isStoredRead)(value.previous)

const isStoredReads = (value: unknown): value is Partial<StoredReads> => isObject(value) && optional(isRecordOf(isListOf(isStoredQueryReads)))(value.teams)

/** The setup draft as kept: its sources and its picks' failures each of a value this version may not know. */
interface StoredDraft {
  milestoneQuery?: StoredQuery
  comparableWorkQuery?: StoredQuery
  reads: { query: string; read: SavedRead }[]
  sources?: { ticketsRemaining?: string; pace?: string }
  pickFailures?: Record<string, StoredFailedRead>
}

/** Each team's setup draft, by team ID. */
interface StoredDrafts {
  teams: Record<string, StoredDraft>
}

const isStoredDraftRead = (value: unknown): value is StoredDraft['reads'][number] => isObject(value) && isString(value.query) && isStoredRead(value.read)

const isStoredSources = (value: unknown): value is StoredDraft['sources'] =>
  isObject(value) && optional(isString)(value.ticketsRemaining) && optional(isString)(value.pace)

const isStoredDraft = (value: unknown): value is StoredDraft =>
  isObject(value) &&
  optional(isStoredQuery)(value.milestoneQuery) &&
  optional(isStoredQuery)(value.comparableWorkQuery) &&
  isListOf(isStoredDraftRead)(value.reads) &&
  optional(isStoredSources)(value.sources) &&
  optional(isStoredFailedReads)(value.pickFailures)

const isStoredDrafts = (value: unknown): value is Partial<StoredDrafts> => isObject(value) && optional(isRecordOf(isStoredDraft))(value.teams)

/**
 * Each query's saved read and previous read in `store`, under their own key. When the browser gives no storage or
 * refuses it, they are kept in memory only, until the page closes; a value there this version can't read makes every
 * read and save of them throw, naming the key, so what is there is kept.
 */
export function webSavedReads(store: KeyValueStore | undefined): SavedReadStorage {
  const kept = readKey<StoredReads>(store, READS_KEY, isStoredReads, { empty: { teams: {} } })
  const stored = (): StoredReads => held(kept)
  const queryReads = (teamId: string, query: string): StoredQueryReads | undefined => stored().teams[teamId]?.find((each) => each.query === query)

  return {
    saveRead({ teamId, query }, read) {
      const { teams } = stored()
      const reads = (teams[teamId] ??= [])
      const replaced = reads.find((each) => each.query === query)
      // the read this one replaces is kept as the previous read, replacing the one before it
      if (replaced) Object.assign(replaced, { read: readKept(read), previous: replaced.read })
      else reads.push({ query, read: readKept(read) })
      writeKey(store, READS_KEY, JSON.stringify(stored()))
    },

    savedRead({ teamId, query }) {
      const read = queryReads(teamId, query)?.read
      return read && readKept(read)
    },

    previousRead({ teamId, query }) {
      const previous = queryReads(teamId, query)?.previous
      return previous && readKept(previous)
    },
  }
}

/**
 * Each team's setup draft in `store`, under its own key, as `webSavedReads` keeps the reads: read back with only the
 * picks, sources and failures this version knows.
 */
export function webSetupDrafts(store: KeyValueStore | undefined): Pick<SetupStorage, 'setupDraft' | 'saveSetupDraft' | 'discardSetupDraft'> {
  const kept = readKey<StoredDrafts>(store, DRAFTS_KEY, isStoredDrafts, { empty: { teams: {} } })
  const stored = (): StoredDrafts => held(kept)
  const write = (): void => writeKey(store, DRAFTS_KEY, JSON.stringify(stored()))

  return {
    setupDraft(teamId) {
      const draft = stored().teams[teamId]
      if (draft === undefined) return undefined
      const sources = sourcesOf(draft.sources?.ticketsRemaining, draft.sources?.pace)
      const pickFailures = draft.pickFailures && failedReadsOf(draft.pickFailures)
      return {
        ...(draft.milestoneQuery && { milestoneQuery: queryOf(draft.milestoneQuery) }),
        ...(draft.comparableWorkQuery && { comparableWorkQuery: queryOf(draft.comparableWorkQuery) }),
        reads: draft.reads.map(({ query, read }) => ({ query, read: readKept(read) })),
        ...(sources && { sources }),
        ...(pickFailures && { pickFailures }),
      }
    },

    saveSetupDraft(teamId, { milestoneQuery, comparableWorkQuery, reads, sources, pickFailures }) {
      const knownSources = sourcesOf(sources?.ticketsRemaining, sources?.pace)
      stored().teams[teamId] = {
        ...(milestoneQuery && { milestoneQuery: queryKept(milestoneQuery) }),
        ...(comparableWorkQuery && { comparableWorkQuery: queryKept(comparableWorkQuery) }),
        reads: reads.map(({ query, read }) => ({ query, read: readKept(read) })),
        ...(knownSources && { sources: knownSources }),
        ...(pickFailures && Object.keys(pickFailures).length > 0 && { pickFailures: failedReadsKept(pickFailures) }),
      }
      write()
    },

    discardSetupDraft(teamId) {
      delete stored().teams[teamId]
      write()
    },
  }
}

/** The reads' and the setup drafts' keys, each with the check it is read with. */
export const READS_STORED: readonly StoredKey[] = [
  { key: READS_KEY, check: isStoredReads },
  { key: DRAFTS_KEY, check: isStoredDrafts },
]
