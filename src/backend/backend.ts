/**
 * The web build's backend (ADR-0008; spec #399), served by the Worker at `/api/*`: sign-in with GitHub, sessions and
 * the encrypted token store, the proxy the page reads GitHub through, and Disconnect and the clean-up that revoke access. `openBackend` gives the Worker's `fetch` and `scheduled` handlers, opened on what they
 * reach the world through, each behind a small interface: the token store (D1, or SQLite in Seam E), GitHub, a clock
 * and randomness. `worker.ts` wires the real ones; Seam E (`test/backend/`) opens it on its own.
 */
import { handleAuth } from './lib/auth.js'
import { failedStore, type SqlDatabase } from './lib/store.js'
import { keyRing } from './lib/encryption.js'
import { cleanedUp, everyRecord, unusedRecords } from './lib/revoking.js'
import { jsonResponse, type Answer } from './lib/responses.js'
import type { BackendContext, Clock, RateLimit } from './lib/context.js'
import { handleProxy } from './lib/proxy.js'

export type { RateLimit } from './lib/context.js'
export type { SqlDatabase, SqlStatement, SqlValue, SqlRun } from './lib/store.js'
export type { Clock } from './lib/context.js'

/** What the backend reaches GitHub with: `fetch`, in the Worker; a canned GitHub in Seam E. */
export type GitHub = (request: Request) => Promise<Response>

/** The backend's settings, from the Worker's secrets: none of them is ever in GitHub, D1 or a log. */
export interface BackendSettings {
  /** The GitHub App's client ID and client secret. */
  clientId: string
  clientSecret: string
  /** The GitHub App's slug, naming its page that EMs install it from: `https://github.com/apps/<slug>` (#544). */
  appSlug?: string
  /**
   * The encryption keys, each base64 of 32 bytes, by version (the Worker's secrets `TOKEN_KEY_V<n>`). New writes use the
   * highest version; a token record under a version no longer given (a retired key) is refused, ending its sessions.
   */
  tokenKeys: Readonly<Record<number, string>>
  /** How many token records the store holds before a new user's sign-in is refused: 500 unless given. */
  maxTokenRecords?: number
  /**
   * The breach plan's revoke-all mode (#548; docs/breach-plan.md): the every-minute run revokes and deletes every token
   * record, and the hourly run does nothing. Off unless given.
   */
  revokeAll?: boolean
}

/** Which of the Worker's cron triggers fired: the hourly clean-up, or the one each minute that revoke-all mode uses. */
export type Schedule = 'hourly' | 'everyMinute'

export interface BackendOptions {
  store: SqlDatabase
  github: GitHub
  clock: Clock
  /** `length` random bytes: `crypto.getRandomValues` in the Worker, seeded in Seam E. */
  randomBytes(length: number): Uint8Array<ArrayBuffer>
  settings: BackendSettings
  /** The proxy's rate limit, 60 reads a minute, keyed by user: Cloudflare's rate-limiting binding in the Worker. */
  rateLimit: RateLimit
  /** Where each request's log line goes: its method, its path's first segment and its status, nothing else. */
  log?: (line: string) => void
}

export interface Backend {
  /** Answers a request to `/api/*`. */
  fetch(request: Request): Promise<Response>
  /**
   * The clean-up, run by `schedule`: revokes with GitHub and deletes token records, deletes records under a retired key,
   * and deletes sessions past their idle or absolute limit. Hourly, it takes at most 20 records unused for 90 days; in
   * revoke-all mode it's the every-minute run that cleans up instead, taking 25 records a run however recently used.
   */
  scheduled(schedule: Schedule): Promise<void>
}

export function openBackend(options: BackendOptions): Backend {
  const { store, github, clock, randomBytes, settings, rateLimit, log = () => {} } = options
  const context: BackendContext = {
    store,
    github,
    clock,
    randomBytes,
    clientId: settings.clientId,
    clientSecret: settings.clientSecret,
    ...(settings.appSlug && { app: `https://github.com/apps/${settings.appSlug}` }),
    keys: keyRing(settings.tokenKeys),
    maxTokenRecords: settings.maxTokenRecords ?? 500,
    rateLimit,
  }
  return {
    async fetch(request) {
      const response = finished(await answer(context, request))
      const url = new URL(request.url)
      log(`${request.method} /${url.pathname.split('/')[1] ?? ''} ${response.status}`)
      return response
    },
    async scheduled(schedule) {
      const revokeAll = settings.revokeAll === true
      if (schedule === 'everyMinute' && revokeAll) await cleanedUp(context, everyRecord)
      if (schedule === 'hourly' && !revokeAll) await cleanedUp(context, unusedRecords(context))
    },
  }
}

/**
 * The answer to `request`: a POST without the Worker's own `Origin` refused; a failed query of the store answers 503,
 * "at capacity", never refusing a session.
 */
async function answer(context: BackendContext, request: Request): Promise<Answer> {
  if (request.method === 'POST' && request.headers.get('Origin') !== new URL(request.url).origin) {
    return jsonResponse(403, { error: 'Refused: this request didn’t come from the Forecaster’s own page.' })
  }
  try {
    return (await handleAuth(context, request)) ?? (await handleProxy(context, request)) ?? jsonResponse(404, { error: 'Not found.' })
  } catch (error) {
    if (failedStore(error)) return jsonResponse(503, { error: 'The Forecaster’s server is at capacity. Try again later.' })
    throw error
  }
}

/** Every answer of the backend's is never cached, and never sniffed. */
function finished(response: Response): Response {
  response.headers.set('Cache-Control', 'no-store')
  response.headers.set('X-Content-Type-Options', 'nosniff')
  response.headers.set('Referrer-Policy', 'no-referrer')
  return response
}
