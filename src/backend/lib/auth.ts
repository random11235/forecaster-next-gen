// Sign-in with GitHub through the Forecaster's GitHub App, Sign out (#543; spec #399's "Sign-in" and "Sessions"), and
// Disconnect (#547).
import type { BackendContext } from './context.js'
import { clearCookie, cookieOf, OAUTH_COOKIE, setCookie } from './cookies.js'
import { sameText, sha256, toBase64Url } from './encoding.js'
import { gitHubUser, grantRevoked, tokensForCode, type CodeExchange } from './gitHubOAuth.js'
import { jsonResponse, redirect, signInPage, CONNECT_PAGE, type Answer } from './responses.js'
import { usableTokens } from './refresh.js'
import { disconnected } from './revoking.js'
import { carriesSession, sessionStarted, signedIn, signedOut } from './sessions.js'
import { tokensStored } from './tokenRecords.js'

export const AUTH_PATHS = {
  start: '/api/auth/start',
  callback: '/api/auth/callback',
  session: '/api/auth/session',
  signOut: '/api/auth/signout',
  disconnect: '/api/auth/disconnect',
} as const

/** How long sign-in's `state` and verifier last: 10 minutes. */
const OAUTH_SECONDS = 600

/** The answer to a request of sign-in's or sessions', or none for a path that isn't one. */
export async function handleAuth(context: BackendContext, request: Request): Promise<Answer | undefined> {
  const url = new URL(request.url)
  const route = `${request.method} ${url.pathname}`
  if (route === `GET ${AUTH_PATHS.session}`) return sessionAnswer(context, request)
  if (route === `POST ${AUTH_PATHS.signOut}`) return redirect(303, CONNECT_PAGE, [await signedOut(context, request)])
  if (route === `POST ${AUTH_PATHS.disconnect}`) return disconnected(context, request)
  if (route !== `GET ${AUTH_PATHS.start}` && route !== `GET ${AUTH_PATHS.callback}`) return undefined
  if (context.clientId === '' || context.clientSecret === '' || context.keys.newest === undefined) {
    return signInPage(503, 'Sign-in isn’t set up', 'The Forecaster’s server isn’t set up to sign in with GitHub yet.')
  }
  return route === `GET ${AUTH_PATHS.start}` ? started(context, url) : callback(context, request, url)
}

/**
 * Whether the EM is signed in, for the page to show, their access token refreshed if it is due, with the GitHub App's
 * page to install it from where it's set (#544); a cookie of a session that has ended, or that GitHub's refusal to
 * refresh has ended, is cleared.
 */
async function sessionAnswer(context: BackendContext, request: Request): Promise<Answer> {
  const app = context.app === undefined ? {} : { app: context.app }
  const session = await signedIn(context, request)
  if (session && (await usableTokens(context, session)).kind !== 'ended') return jsonResponse(200, { signedIn: true, ...app })
  return jsonResponse(200, { signedIn: false, ...app }, carriesSession(request) ? [await signedOut(context, request)] : [])
}

/** Sign-in started: `state` and a PKCE verifier kept in the `__Host-oauth` cookie, and the EM sent to GitHub to authorise. */
async function started(context: BackendContext, url: URL): Promise<Answer> {
  const state = toBase64Url(context.randomBytes(32))
  const verifier = toBase64Url(context.randomBytes(32))
  const authorize = new URL('https://github.com/login/oauth/authorize')
  authorize.search = new URLSearchParams({
    client_id: context.clientId,
    redirect_uri: callbackUrl(url),
    state,
    code_challenge: await sha256(verifier),
    code_challenge_method: 'S256',
  }).toString()
  const cookie = setCookie(OAUTH_COOKIE, `${state}.${verifier}.${context.clock.now()}`, OAUTH_SECONDS, 'lax')
  return redirect(302, authorize.toString(), [cookie])
}

const callbackUrl = (url: URL): string => `${url.origin}${AUTH_PATHS.callback}`

/**
 * GitHub's answer: refused unless its `state` matches the cookie's, which is deleted either way; then the code exchanged
 * with the verifier, the user's ID read from GitHub, their tokens stored and a session started; answered with a page
 * that moves to the Connect step itself. A new user the store's cap refuses has their grant revoked at once.
 */
async function callback(context: BackendContext, request: Request, url: URL): Promise<Answer> {
  const cleared = clearCookie(OAUTH_COOKIE)
  const kept = /^([\w-]{43})\.([\w-]{43})\.(\d+)$/.exec(cookieOf(request, OAUTH_COOKIE) ?? '')
  if (!kept || context.clock.now() - Number(kept[3]) > OAUTH_SECONDS * 1000) {
    return signInPage(
      400,
      'Signing in needs cookies',
      'Signing in with GitHub needs this site’s cookies. Allow cookies for this site in your browser, then sign in again.',
      [cleared],
    )
  }
  const code = url.searchParams.get('code')
  if (!sameText(url.searchParams.get('state') ?? '', kept[1] ?? '') || code === null) {
    return signInPage(400, 'Sign-in didn’t finish', 'GitHub didn’t sign you in. Sign in again from the Forecaster.', [cleared])
  }
  const exchange: CodeExchange = { code, verifier: kept[2] ?? '', redirectUri: callbackUrl(url) }
  const tokens = await tokensForCode(context, exchange)
  const user = tokens.kind === 'tokens' ? await gitHubUser(context, tokens.tokens.accessToken) : tokens
  if (tokens.kind !== 'tokens' || user.kind !== 'user') {
    const said = user.kind === 'unreachable' ? 'GitHub couldn’t be reached. Try again in a moment.' : 'GitHub refused the sign-in. Sign in again.'
    return signInPage(502, 'Sign-in didn’t finish', said, [cleared])
  }
  if (!(await tokensStored(context, user.id, tokens.tokens))) {
    // the EM has just authorised the App: with no record to Disconnect or clean up, its grant is revoked now
    await grantRevoked(context, tokens.tokens.accessToken)
    return signInPage(503, 'The Forecaster is full', 'The Forecaster can’t take new sign-ins right now: its server holds as many as it can.', [cleared])
  }
  const session = await sessionStarted(context, user.id)
  return signInPage(200, 'Signed in', 'Signed in with GitHub.', [cleared, session], true)
}
