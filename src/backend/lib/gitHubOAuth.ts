// What sign-in asks GitHub (#543): the code exchanged for the user's tokens, and who the user is. Each call goes to a
// fixed GitHub URL; neither a token nor the code is ever put in a log or an answer.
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

/** `request` sent to GitHub; its answer's JSON, with its status, or unreachable. */
async function asked(context: BackendContext, request: Request): Promise<{ status: number; body: unknown } | { kind: 'unreachable' }> {
  try {
    const response = await context.github(request)
    return { status: response.status, body: await response.json().catch(() => undefined) }
  } catch {
    return { kind: 'unreachable' }
  }
}

const field = (body: unknown, name: string): unknown => (typeof body === 'object' && body !== null ? (body as Record<string, unknown>)[name] : undefined)

/** The tokens GitHub gives for `exchange`'s code, each expiry counted from now. */
export async function tokensForCode(context: BackendContext, exchange: CodeExchange): Promise<{ kind: 'tokens'; tokens: TokenSet } | GitHubFailure> {
  const answer = await asked(
    context,
    new Request('https://github.com/login/oauth/access_token', {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json', 'User-Agent': 'Forecaster' },
      body: JSON.stringify({
        client_id: context.clientId,
        client_secret: context.clientSecret,
        code: exchange.code,
        code_verifier: exchange.verifier,
        redirect_uri: exchange.redirectUri,
      }),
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
