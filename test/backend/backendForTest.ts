import { createHash } from 'node:crypto'
import { openBackend, type Backend, type BackendSettings } from '../../src/backend/backend.js'
import { openMemoryD1, type MemoryD1 } from './memoryD1.js'

// Seam E: the backend opened on an in-memory D1, a canned GitHub, a clock the test moves (as does a request waiting) and
// a log it reads, and driven as a browser would, by requests to `/api/*` carrying the cookies its answers set.

export const ORIGIN = 'https://forecaster.test'
export const CLIENT_ID = 'Iv23liTestClientId'
export const CLIENT_SECRET = 'test-client-secret-0123456789'
export const START = Date.parse('2026-12-01T09:00:00Z')
export const DAY = 24 * 60 * 60 * 1000

/** A key for `TOKEN_KEY_V<n>`: 32 bytes, base64, made from `seed`. */
export const tokenKey = (seed: string): string => createHash('sha256').update(seed).digest('base64')

const base64Url = (text: string): string => createHash('sha256').update(text).digest('base64url')

/**
 * GitHub, canned: authorising gives a code for a user, remembering the PKCE challenge; the code is exchanged once,
 * only with the client secret and the verifier that matches; a refresh token works once, as GitHub's do; `/user` says
 * whose an access token is. Every request is kept.
 */
export class CannedGitHub {
  readonly requests: { url: string; body: string }[] = []
  /** Every code and token it has given. */
  readonly given: string[] = []
  /** When set, GitHub can't be reached. */
  down = false
  /** When set, GitHub answers every request with an error page, as it does in an outage. */
  erroring = false
  /** When set, GitHub gives tokens that don't expire, with no refresh token, as an App with expiring tokens off does. */
  lastingTokens = false
  /** When set, GitHub refuses every refresh token, as it does once the EM has revoked the App. */
  refusingRefresh = false
  private readonly codes = new Map<string, { userId: number; challenge: string; redirectUri: string }>()
  private issued = 0
  private readonly refreshTokens = new Map<string, number>()
  private nextHeld: Promise<void> | undefined

  /** Holds the next refresh request on its way in, before GitHub reads it, until the function given is called. */
  holdNextRefresh(): () => void {
    let release = (): void => {}
    this.nextHeld = new Promise((resolve) => {
      release = resolve
    })
    return release
  }

  /** How many times a refresh token has been offered. */
  get refreshes(): number {
    return this.refreshesSent.length
  }

  /** The refresh tokens offered, in order. */
  get refreshesSent(): string[] {
    return this.requests.flatMap(({ body }) => {
      const grant = /"grant_type":"refresh_token"/.test(body) ? (JSON.parse(body) as Record<string, string>).refresh_token : undefined
      return grant === undefined ? [] : [grant]
    })
  }

  /** What GitHub does when the EM authorises the App at `authorizeUrl`: the callback URL it sends them back to. */
  authorised(authorizeUrl: string, userId: number): string {
    const url = new URL(authorizeUrl)
    const code = `code-${userId}-${++this.issued}`
    const redirectUri = url.searchParams.get('redirect_uri') ?? ''
    this.given.push(code)
    this.codes.set(code, { userId, challenge: url.searchParams.get('code_challenge') ?? '', redirectUri })
    const back = new URL(redirectUri)
    back.search = new URLSearchParams({ code, state: url.searchParams.get('state') ?? '' }).toString()
    return back.toString()
  }

  readonly fetch = async (request: Request): Promise<Response> => {
    const body = await request.text()
    this.requests.push({ url: request.url, body })
    if (this.down) throw new TypeError('fetch failed')
    if (this.erroring) return new Response('<html>Unicorn!</html>', { status: 502, headers: { 'Content-Type': 'text/html' } })
    if (request.url === 'https://github.com/login/oauth/access_token') {
      const asked = JSON.parse(body) as Record<string, string>
      return asked.grant_type === 'refresh_token' ? this.refreshed(asked) : this.exchanged(asked)
    }
    if (request.url === 'https://api.github.com/user') {
      const userId = /^Bearer ghu_(\d+)_/.exec(request.headers.get('Authorization') ?? '')?.[1]
      return userId ? Response.json({ id: Number(userId), login: `em${userId}` }) : Response.json({ message: 'Bad credentials' }, { status: 401 })
    }
    return Response.json({ message: 'Not Found' }, { status: 404 })
  }

  private exchanged(body: Record<string, string>): Response {
    const granted = this.codes.get(body.code ?? '')
    this.codes.delete(body.code ?? '')
    const fits =
      granted &&
      body.client_id === CLIENT_ID &&
      body.client_secret === CLIENT_SECRET &&
      body.redirect_uri === granted.redirectUri &&
      base64Url(body.code_verifier ?? '') === granted.challenge
    if (!granted || !fits) return Response.json({ error: 'bad_verification_code' })
    return this.tokensFor(granted.userId)
  }

  private async refreshed(body: Record<string, string>): Promise<Response> {
    const held = this.nextHeld
    this.nextHeld = undefined
    await held
    const userId = this.refreshTokens.get(body.refresh_token ?? '')
    this.refreshTokens.delete(body.refresh_token ?? '')
    const fits = userId !== undefined && body.client_id === CLIENT_ID && body.client_secret === CLIENT_SECRET
    if (!fits || this.refusingRefresh) return Response.json({ error: 'bad_refresh_token' })
    this.issued++
    return this.tokensFor(userId)
  }

  private tokensFor(userId: number): Response {
    const accessToken = `ghu_${userId}_${this.issued}accesstoken`
    const refreshToken = `ghr_${userId}_${this.issued}refreshtoken`
    this.given.push(accessToken, refreshToken)
    if (this.lastingTokens) return Response.json({ access_token: accessToken, token_type: 'bearer' })
    this.refreshTokens.set(refreshToken, userId)
    return Response.json({
      access_token: accessToken,
      expires_in: 28800,
      refresh_token: refreshToken,
      refresh_token_expires_in: 15897600,
      token_type: 'bearer',
    })
  }
}

/** A browser's cookie jar for the backend's origin: each `Set-Cookie` kept, or removed by `Max-Age=0`. */
export class CookieJar {
  readonly cookies = new Map<string, string>()

  took(response: Response): void {
    for (const line of response.headers.getSetCookie()) {
      const [pair = ''] = line.split(';')
      const at = pair.indexOf('=')
      const name = pair.slice(0, at)
      if (/;\s*Max-Age=0\b/i.test(line)) this.cookies.delete(name)
      else this.cookies.set(name, pair.slice(at + 1))
    }
  }

  get header(): string {
    return [...this.cookies].map(([name, value]) => `${name}=${value}`).join('; ')
  }
}

export interface BackendForTest {
  backend: Backend
  store: MemoryD1
  github: CannedGitHub
  logs: string[]
  /** The clock's time. */
  now(): number
  /** Moves the clock on by `ms`. */
  later(ms: number): void
  /** The backend reopened on the same store with other settings, as a deploy with changed secrets does. */
  reopened(settings: Partial<BackendSettings>): void
  /** A GET to `path` with `jar`'s cookies, keeping what it sets. */
  get(path: string, jar?: CookieJar): Promise<Response>
  /** A POST to `path` from the Forecaster's own page, unless `origin` says otherwise. */
  post(path: string, jar?: CookieJar, origin?: string | null): Promise<Response>
  /** A full sign-in by `userId` in `jar`, a new browser's unless given; the callback's answer. */
  signIn(userId: number, jar?: CookieJar): Promise<{ jar: CookieJar; callback: Response }>
  /** Whether `jar` is signed in, as the page asks. */
  signedIn(jar: CookieJar): Promise<boolean>
}

export function openBackendForTest(settings: Partial<BackendSettings> = {}): BackendForTest {
  const store = openMemoryD1()
  const github = new CannedGitHub()
  const logs: string[] = []
  let now = START
  const opened = (given: Partial<BackendSettings>): Backend =>
    openBackend({
      store,
      github: github.fetch,
      clock: {
        now: () => now,
        // a request waiting lets every other one run first, then finds the time gone by
        wait: async (ms) => {
          await new Promise((resolve) => setTimeout(resolve, 0))
          now += ms
        },
      },
      randomBytes: (length) => crypto.getRandomValues(new Uint8Array(length)),
      settings: { clientId: CLIENT_ID, clientSecret: CLIENT_SECRET, tokenKeys: { 1: tokenKey('one') }, ...given },
      log: (line) => logs.push(line),
    })
  const harness: BackendForTest = {
    backend: opened(settings),
    store,
    github,
    logs,
    now: () => now,
    later: (ms) => {
      now += ms
    },
    reopened: (given) => {
      harness.backend = opened(given)
    },
    async get(path, jar) {
      const response = await harness.backend.fetch(new Request(new URL(path, ORIGIN), { headers: jar ? { Cookie: jar.header } : {} }))
      jar?.took(response)
      return response
    },
    async post(path, jar, origin = ORIGIN) {
      const headers: Record<string, string> = jar ? { Cookie: jar.header } : {}
      if (origin !== null) headers.Origin = origin
      const response = await harness.backend.fetch(new Request(new URL(path, ORIGIN), { method: 'POST', headers }))
      jar?.took(response)
      return response
    },
    async signIn(userId, jar = new CookieJar()) {
      const started = await harness.get('/api/auth/start', jar)
      const back = github.authorised(started.headers.get('Location') ?? '', userId)
      const callback = await harness.get(back, jar)
      return { jar, callback }
    },
    async signedIn(jar) {
      const body = (await (await harness.get('/api/auth/session', jar)).json()) as { signedIn: boolean }
      return body.signedIn
    },
  }
  return harness
}
