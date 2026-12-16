/**
 * The Worker's entry (#543; wrangler.toml's `main`, bundled by `npm run build:web`): the backend opened on the real
 * world, D1, `fetch`, `Date` and `crypto.getRandomValues`, and its settings read from the Worker's secrets and
 * variables. Only requests to `/api/*` reach it (`run_worker_first`); the page's own files are served as assets.
 */
import { openBackend, type BackendSettings, type RateLimit, type Schedule, type SqlDatabase } from './backend.js'

/** The Worker's bindings: the token store, the proxy's rate limit, and its secrets and variables, any of which may not be set yet. */
export interface WorkerEnv {
  DB: SqlDatabase
  PROXY_LIMIT: RateLimit
  GITHUB_CLIENT_ID?: string
  GITHUB_CLIENT_SECRET?: string
  GITHUB_APP_SLUG?: string
  /** The breach plan's revoke-all mode (docs/breach-plan.md), on while it is `true`. */
  REVOKE_ALL?: string
  [secret: `TOKEN_KEY_V${number}`]: string | undefined
}

/**
 * The settings in `env`: the encryption keys are its `TOKEN_KEY_V<n>` secrets, by `n`; the App's slug, where set; and
 * revoke-all mode, where `REVOKE_ALL` is `true`.
 */
export function settingsOf(env: Omit<WorkerEnv, 'PROXY_LIMIT'>): BackendSettings {
  const tokenKeys: Record<number, string> = {}
  for (const [name, value] of Object.entries(env)) {
    const version = /^TOKEN_KEY_V(\d+)$/.exec(name)?.[1]
    if (version !== undefined && typeof value === 'string') tokenKeys[Number(version)] = value
  }
  const appSlug = env.GITHUB_APP_SLUG ? { appSlug: env.GITHUB_APP_SLUG } : {}
  const revokeAll = env.REVOKE_ALL === 'true' ? { revokeAll: true } : {}
  return { clientId: env.GITHUB_CLIENT_ID ?? '', clientSecret: env.GITHUB_CLIENT_SECRET ?? '', ...appSlug, tokenKeys, ...revokeAll }
}

function backendOf(env: WorkerEnv) {
  return openBackend({
    store: env.DB,
    github: (request) => fetch(request),
    clock: { now: () => Date.now(), wait: (ms) => new Promise((resolve) => setTimeout(resolve, ms)) },
    randomBytes: (length) => crypto.getRandomValues(new Uint8Array(length)),
    settings: settingsOf(env),
    rateLimit: env.PROXY_LIMIT,
    log: (line) => console.log(line),
  })
}

/** The cron trigger in wrangler.toml that fires each minute, for revoke-all mode; the other is the hourly clean-up. */
const EVERY_MINUTE = '* * * * *'

/** Which clean-up the cron trigger `cron` runs. */
export const scheduleOf = (cron: string): Schedule => (cron === EVERY_MINUTE ? 'everyMinute' : 'hourly')

export default {
  fetch: (request: Request, env: WorkerEnv): Promise<Response> => backendOf(env).fetch(request),
  scheduled: (controller: { cron: string }, env: WorkerEnv): Promise<void> => backendOf(env).scheduled(scheduleOf(controller.cron)),
}
