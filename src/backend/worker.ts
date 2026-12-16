/**
 * The Worker's entry (#543; wrangler.toml's `main`, bundled by `npm run build:web`): the backend opened on the real
 * world, D1, `fetch`, `Date` and `crypto.getRandomValues`, and its settings read from the Worker's secrets and
 * variables. Only requests to `/api/*` reach it (`run_worker_first`); the page's own files are served as assets.
 */
import { openBackend, type BackendSettings, type RateLimit, type SqlDatabase } from './backend.js'

/** The Worker's bindings: the token store, the proxy's rate limit, and its secrets and variables, any of which may not be set yet. */
export interface WorkerEnv {
  DB: SqlDatabase
  PROXY_LIMIT: RateLimit
  GITHUB_CLIENT_ID?: string
  GITHUB_CLIENT_SECRET?: string
  GITHUB_APP_SLUG?: string
  [secret: `TOKEN_KEY_V${number}`]: string | undefined
}

/** The settings in `env`: the encryption keys are its `TOKEN_KEY_V<n>` secrets, by `n`; the App's slug, where set. */
export function settingsOf(env: Omit<WorkerEnv, 'PROXY_LIMIT'>): BackendSettings {
  const tokenKeys: Record<number, string> = {}
  for (const [name, value] of Object.entries(env)) {
    const version = /^TOKEN_KEY_V(\d+)$/.exec(name)?.[1]
    if (version !== undefined && typeof value === 'string') tokenKeys[Number(version)] = value
  }
  const appSlug = env.GITHUB_APP_SLUG ? { appSlug: env.GITHUB_APP_SLUG } : {}
  return { clientId: env.GITHUB_CLIENT_ID ?? '', clientSecret: env.GITHUB_CLIENT_SECRET ?? '', ...appSlug, tokenKeys }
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

export default {
  fetch: (request: Request, env: WorkerEnv): Promise<Response> => backendOf(env).fetch(request),
  scheduled: (_controller: unknown, env: WorkerEnv): Promise<void> => backendOf(env).scheduled(),
}
