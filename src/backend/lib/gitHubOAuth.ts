// What the backend asks GitHub's OAuth: the code exchanged for the user's tokens, and who the user is (#543); a
// refresh token exchanged for new tokens (#546); a user's grant revoked (#547). Each call goes to a fixed GitHub URL; neither a token nor the code is
// ever put in a log or an answer.
import type { BackendContext } from './context.js'
import type { TokenSet } from './tokenRecords.js'

/** GitHub refusing, or not reached at all. */
export type GitHubFailure = { kind: 'refused' } | { kind: 'unreachable' }

/** What the code is exchanged with: the PKCE verifier, and the callback it was sent to. */
export interface CodeExchange {
  code: string
  verifier: string
  redirectUri: string
}

/** GitHub's own headers for its API, which asks every caller to name itself. */
export const GITHUB_API_HEADERS = { Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'Forecaster' } as const

const NOT_JSON = Symbol('not JSON')

/**
 * `request` sent to GitHub; its answer's JSON, with its status, or unreachable. An error of GitHub's own (5xx), or an
 * answer that isn't JSON (an outage's page), counts as unreachable, never as GitHub refusing.
 */
async function asked(context: BackendContext, request: Request): Promise<{ status: number; body: unknown } | { kind: 'unreachable' }> {
  try {
    const response = await context.github(request)
    const body: unknown = await response.json().catch(() => NOT_JSON)
    return response.status >= 500 || body === NOT_JSON ? { kind: 'unreachable' } : { status: response.status, body }
  } catch {
    return { kind: 'unreachable' }
  }
}

const field = (body: unknown, name: string): unknown => (typeof body === 'object' && body !== null ? (body as Record<string, unknown>)[name] : undefined)

/** How long a refresh waits for GitHub before giving up on it: 10 seconds, well inside its claim's 30. */
const REFRESH_TIMEOUT_MS = 10_000

/** The tokens GitHub gives for `exchange`'s code, each expiry counted from now. */
export async function tokensForCode(context: BackendContext, exchange: CodeExchange): Promise<{ kind: 'tokens'; tokens: TokenSet } | GitHubFailure> {
  return tokensGiven(context, {
    code: exchange.code,
    code_verifier: exchange.verifier,
    redirect_uri: exchange.redirectUri,
  })
}

/** The new tokens GitHub gives for `refreshToken`, which then no longer works; given up on after 10 seconds. */
export async function tokensForRefresh(context: BackendContext, refreshToken: string): Promise<{ kind: 'tokens'; tokens: TokenSet } | GitHubFailure> {
  return tokensGiven(context, { grant_type: 'refresh_token', refresh_token: refreshToken }, AbortSignal.timeout(REFRESH_TIMEOUT_MS))
}

/** The tokens GitHub's token endpoint gives for `grant`, sent with the App's client ID and secret. */
async function tokensGiven(
  context: BackendContext,
  grant: Record<string, string>,
  signal?: AbortSignal,
): Promise<{ kind: 'tokens'; tokens: TokenSet } | GitHubFailure> {
  const answer = await asked(
    context,
    new Request('https://github.com/login/oauth/access_token', {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json', 'User-Agent': 'Forecaster' },
      body: JSON.stringify({ client_id: context.clientId, client_secret: context.clientSecret, ...grant }),
      ...(signal && { signal }),
    }),
  )
  if ('kind' in answer) return answer
  const accessToken = field(answer.body, 'access_token')
  if (answer.status !== 200 || typeof accessToken !== 'string') return { kind: 'refused' }
  const now = context.clock.now()
  const seconds = (name: string): number | undefined => {
    const value = field(answer.body, name)
    return typeof value === 'number' ? now + value * 1000 : undefined
  }
  const refreshToken = field(answer.body, 'refresh_token')
  const refreshExpiresAt = seconds('refresh_token_expires_in')
  return {
    kind: 'tokens',
    tokens: {
      accessToken,
      // a token that doesn't expire is taken as GitHub's 8 hours, so it is refreshed or signed in again like any other
      accessExpiresAt: seconds('expires_in') ?? now + 8 * 3600 * 1000,
      ...(typeof refreshToken === 'string' && { refreshToken }),
      ...(refreshExpiresAt !== undefined && { refreshExpiresAt }),
    },
  }
}

/** The numeric ID of the user `accessToken` is for. */
export async function gitHubUser(context: BackendContext, accessToken: string): Promise<{ kind: 'user'; id: number } | GitHubFailure> {
  const answer = await asked(
    context,
    new Request('https://api.github.com/user', { headers: { ...GITHUB_API_HEADERS, Authorization: `Bearer ${accessToken}` } }),
  )
  if ('kind' in answer) return answer
  const id = field(answer.body, 'id')
  return answer.status === 200 && typeof id === 'number' && Number.isSafeInteger(id) && id > 0 ? { kind: 'user', id } : { kind: 'refused' }
}

/** What asking GitHub to revoke a grant came to: revoked; refused (the token no longer works, or GitHub said no); or GitHub not reached. */
export type GrantRevoked = 'revoked' | 'refused' | 'unreachable'

/**
 * Revokes the grant of the user `accessToken` is for, which ends every token the App holds for them:
 * `DELETE /applications/{client_id}/grant`, with the App's client ID and secret as basic auth, answered 204.
 */
export async function grantRevoked(context: BackendContext, accessToken: string): Promise<GrantRevoked> {
  try {
    const response = await context.github(
      new Request(`https://api.github.com/applications/${encodeURIComponent(context.clientId)}/grant`, {
        method: 'DELETE',
        headers: { ...GITHUB_API_HEADERS, 'Content-Type': 'application/json', Authorization: `Basic ${btoa(`${context.clientId}:${context.clientSecret}`)}` },
        body: JSON.stringify({ access_token: accessToken }),
      }),
    )
    return response.status === 204 ? 'revoked' : response.status >= 500 ? 'unreachable' : 'refused'
  } catch {
    return 'unreachable'
  }
}
