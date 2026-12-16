import type { KeyRing } from './encryption.js'
import type { SqlDatabase } from './store.js'

/** What every handler of the backend's works with: what it was opened on, its settings read. */
export interface BackendContext {
  store: SqlDatabase
  github: (request: Request) => Promise<Response>
  clock: { now(): number }
  randomBytes(length: number): Uint8Array<ArrayBuffer>
  clientId: string
  clientSecret: string
  /** The GitHub App's page, to install it from, where its slug is set. */
  app?: string
  keys: KeyRing
  maxTokenRecords: number
}

export const MINUTE_MS = 60_000
export const HOUR_MS = 60 * MINUTE_MS
export const DAY_MS = 24 * HOUR_MS
