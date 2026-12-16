import type { KeyRing } from './encryption.js'
import type { SqlDatabase } from './store.js'

/** The time, and waiting: `Date` and `setTimeout` in the Worker; a clock the test moves in Seam E. */
export interface Clock {
  /** Milliseconds since the epoch, now. */
  now(): number
  /** Resolves `ms` milliseconds from now. */
  wait(ms: number): Promise<void>
}

/** What every handler of the backend's works with: what it was opened on, its settings read. */
export interface BackendContext {
  store: SqlDatabase
  github: (request: Request) => Promise<Response>
  clock: Clock
  randomBytes(length: number): Uint8Array<ArrayBuffer>
  clientId: string
  clientSecret: string
  /** The GitHub App's page, to install it from, where its slug is set. */
  app?: string
  keys: KeyRing
  maxTokenRecords: number
}

export const MINUTE_MS = 60_000
export const SECOND_MS = 1000
export const HOUR_MS = 60 * MINUTE_MS
export const DAY_MS = 24 * HOUR_MS
