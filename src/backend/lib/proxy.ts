// The proxy (#545; spec #399's "The proxy"): the page's GitHub connector reads through `GET /api/github/<path>`, which
// forwards to GitHub only a read of an endpoint the connector makes, with the signed-in user's token. Repo scope stays
// the connector's (ADR-0003); the token's own permissions are the backend's limit.
import { GITHUB_API, GITHUB_HEADERS, githubEndpointListed } from '../../connectors/githubEndpoints.js'
import { usableTokens } from './refresh.js'
import type { BackendContext } from './context.js'
import { DENY_ALL, jsonResponse, type Answer } from './responses.js'
import { signedIn, signedOut } from './sessions.js'

const PREFIX = '/api/github'

/** What GitHub may say to the page: its rate limit, and how long to wait. */
const PASSED_BACK = /^(x-ratelimit-.*|retry-after)$/i

const notFound = (): Answer => jsonResponse(404, { error: 'Not found.' })
const signInAgain = (headers: HeadersInit = []): Answer => jsonResponse(401, { error: 'Sign in to GitHub again.' }, headers)
const unreachable = (): Answer => jsonResponse(502, { error: 'GitHub can’t be reached.' })

/**
 * The answer to a request to `/api/github/*`; none for any other path. Its token is refreshed first if it is about to
 * expire (#546): GitHub refusing the refresh ends the user's sessions, so the page is told to sign in again, its cookie
 * cleared; GitHub not reached ends none.
 */
export async function handleProxy(context: BackendContext, request: Request): Promise<Answer | undefined> {
  const url = new URL(request.url)
  if (!url.pathname.startsWith(`${PREFIX}/`)) return undefined
  const path = listedPath(url)
  if (request.method !== 'GET' || path === undefined) return notFound()
  const session = await signedIn(context, request)
  if (!session) return signInAgain()
  const usable = await usableTokens(context, session)
  if (usable.kind === 'ended') return signInAgain([await signedOut(context, request)])
  if (usable.kind === 'unreachable') return unreachable()
  if (!(await context.rateLimit.limit({ key: String(session.userId) })).success) {
    return jsonResponse(429, { error: 'Too many reads of GitHub this minute.' }, { 'Retry-After': '60' })
  }
  // built on the fixed origin, never by resolving the path against it, so no path sends the token elsewhere (#538)
  const target = new URL(GITHUB_API)
  target.pathname = path
  target.search = url.search
  let answer: Response
  try {
    answer = await context.github(
      new Request(target, { headers: { ...GITHUB_HEADERS, authorization: `Bearer ${usable.tokens.accessToken}`, 'user-agent': 'Forecaster' } }),
    )
  } catch {
    return unreachable()
  }
  return passedBack(answer)
}

/**
 * The GitHub path `url` asks for, decoded once, when it is one the connector reads: none for an encoded `/` or `\`,
 * a `//`, a `..` segment, a bad encoding, or a path or query the endpoint list doesn't hold.
 */
function listedPath(url: URL): string | undefined {
  const raw = url.pathname.slice(PREFIX.length)
  if (/%2f|%5c/i.test(raw)) return undefined
  let path: string
  try {
    path = decodeURIComponent(raw)
  } catch {
    return undefined
  }
  if (path.includes('//') || path.includes('\\')) return undefined
  return githubEndpointListed(path, url.searchParams) ? path : undefined
}

/** GitHub's `answer` as the page gets it: its status and body, and its rate-limit headers, as JSON never sniffed. */
async function passedBack(answer: Response): Promise<Answer> {
  const response = new Response(await answer.arrayBuffer(), { status: answer.status })
  for (const [name, value] of answer.headers) if (PASSED_BACK.test(name)) response.headers.set(name, value)
  response.headers.set('Content-Type', 'application/json')
  response.headers.set('Content-Security-Policy', DENY_ALL)
  return response
}
