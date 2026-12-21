// Refreshing a user's access token (#546; spec #399's "Refreshing"). GitHub's access tokens last 8 hours and its
// refresh tokens work once, so two requests must never refresh with the same one: a request first claims the refresh
// in the store, and only the claimant asks GitHub; any other waits for it. GitHub refusing ends the user's sessions
// only when the refused token is still the newest and a second claim's try is refused too; the store failing ends none,
// its write of refreshed tokens tried again for a few seconds. Failing every try, the next refresh is refused, which does.
import { MINUTE_MS, SECOND_MS, type BackendContext } from './context.js'
import { toBase64Url } from './encoding.js'
import { tokensForRefresh } from './gitHubOAuth.js'
import type { SignedIn } from './sessions.js'
import { claimEnded, recordDeletedUnderClaim, refreshClaimed } from './store.js'
import { tokenRecordOf, tokensRefreshed, type TokenSet } from './tokenRecords.js'

/** An access token with less than this left is refreshed before it is used. */
const REFRESH_WITHIN_MS = 5 * MINUTE_MS
/** How long a claim lasts: a request that crashed holding one holds up the others no longer. */
const CLAIM_MS = 30 * SECOND_MS
/** How often a request waiting for another's refresh reads the record again. */
const POLL_MS = 250
/**
 * How long to wait before each retry of writing tokens GitHub has refreshed: the refresh token they replace is spent,
 * so lost, they would end the user's sessions at the next refresh. All well within the claim.
 */
const REWRITE_WAITS_MS = [200, 1_000, 3_000]

/** A signed-in user's tokens to use; or their sessions ended, GitHub having refused; or GitHub not reached. */
export type UsableTokens = { kind: 'tokens'; tokens: TokenSet } | { kind: 'ended' } | { kind: 'unreachable' }

const ENDED: UsableTokens = { kind: 'ended' }

/**
 * The tokens to use for `session`'s user: theirs as they are with 5 minutes or more left on the access token, or with
 * no refresh token to refresh with; otherwise refreshed, by this request or one it waits for. A failed query of the
 * store throws, which the backend answers with 503.
 */
export async function usableTokens(context: BackendContext, session: Pick<SignedIn, 'userId' | 'tokens'>): Promise<UsableTokens> {
  const { userId } = session
  let current = session.tokens
  let refusedOnce: string | undefined
  for (;;) {
    const { refreshToken } = current
    const now = context.clock.now()
    if (current.accessExpiresAt - now >= REFRESH_WITHIN_MS || refreshToken === undefined) return { kind: 'tokens', tokens: current }
    const claim = { id: toBase64Url(context.randomBytes(16)), until: now + CLAIM_MS }
    if (!(await refreshClaimed(context.store, userId, claim, now))) {
      const after = await claimWaitedOut(context, userId, current)
      if (after === undefined) return ENDED
      current = after
      continue
    }
    // tokens read before another request's refresh was written can be claimed after it, the claim then ended (#614):
    // under this claim, the record says whether they are still the stored ones, their refresh token unspent
    const claimed = await tokenRecordOf(context, userId)
    if (claimed === undefined) return ENDED
    if (claimed.tokens.accessToken !== current.accessToken) {
      await claimEnded(context.store, userId, claim.id)
      current = claimed.tokens
      continue
    }
    const answer = await tokensForRefresh(context, refreshToken)
    if (answer.kind === 'tokens' && (await refreshWritten(context, userId, answer.tokens, claim.id))) return answer
    if (answer.kind === 'unreachable') {
      await claimEnded(context.store, userId, claim.id)
      return answer
    }
    // its claim lapsed, the new tokens unwritten, or GitHub refused: the record, read again, says which tokens hold now
    const record = await tokenRecordOf(context, userId)
    if (record === undefined) return ENDED
    if (answer.kind === 'refused') {
      // refused a second time, the record still under this claim: nothing has written since it was read, so it still
      // holds the refused token (a sign-in's write ends the claim, and then nothing is deleted)
      if (refusedOnce === refreshToken && (await recordDeletedUnderClaim(context.store, userId, claim.id))) return ENDED
      refusedOnce = refreshToken
    }
    await claimEnded(context.store, userId, claim.id)
    current = record.tokens
  }
}

/**
 * Writes `userId`'s refreshed `tokens` under `claimId`, as `tokensRefreshed`, trying again while the store fails, as D1
 * does for a moment. Should it fail every time, it throws (503), and the spent refresh token stays in the record.
 */
async function refreshWritten(context: BackendContext, userId: number, tokens: TokenSet, claimId: string): Promise<boolean> {
  for (const wait of REWRITE_WAITS_MS) {
    try {
      return await tokensRefreshed(context, userId, tokens, claimId)
    } catch {
      await context.clock.wait(wait)
    }
  }
  return tokensRefreshed(context, userId, tokens, claimId)
}

/**
 * Waits while another request's claim on `userId`'s refresh is live and `current` is still their access token: the
 * tokens then stored, newer or as they were; none once the record is gone.
 */
async function claimWaitedOut(context: BackendContext, userId: number, current: TokenSet): Promise<TokenSet | undefined> {
  for (;;) {
    const record = await tokenRecordOf(context, userId)
    if (record === undefined) return undefined
    const live = record.claimedUntil !== null && record.claimedUntil >= context.clock.now()
    if (!live || record.tokens.accessToken !== current.accessToken) return record.tokens
    await context.clock.wait(POLL_MS)
  }
}
