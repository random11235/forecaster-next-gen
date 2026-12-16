// Taking back the Forecaster's GitHub access (#547; spec #399's "Sessions"): Disconnect, by the EM, and the hourly
// clean-up of token records unused for 90 days. Either way the grant is revoked with GitHub, with the access token
// refreshed first if it has expired (revoking needs one that works), and then the record is deleted, which ends every
// session of the user's.
import { DAY_MS, type BackendContext } from './context.js'
import { clearCookie, SESSION_COOKIE } from './cookies.js'
import { grantRevoked, type GrantRevoked } from './gitHubOAuth.js'
import { usableTokens } from './refresh.js'
import { redirect, type Answer } from './responses.js'
import { endedSessionsDeleted, signedIn, type SignedIn } from './sessions.js'
import { recordDeleted, recordsDeletedOutside, recordsUnusedBefore, unusedRecordDeleted } from './store.js'
import { tokenRecordOf } from './tokenRecords.js'

/** How long a token record goes unused before the clean-up revokes and deletes it. */
const UNUSED_LIMIT_MS = 90 * DAY_MS
/**
 * How many token records the hourly run takes: each asks GitHub at most twice (a refresh, then the revoke), well inside
 * the 50 requests the Workers free plan allows a run.
 */
const RECORDS_AN_HOUR = 20
/**
 * How many the revoke-all run takes, every minute: as many as the 50 requests allow at two each. A record that needs a
 * third (a refresh refused, then retried) past the limit finds GitHub unreachable, and is kept for the next run.
 */
const RECORDS_A_MINUTE = 25

/** Revokes `user`'s grant with GitHub, refreshing their access token first if it has expired. */
async function userRevoked(context: BackendContext, user: Pick<SignedIn, 'userId' | 'tokens'>): Promise<GrantRevoked> {
  const usable = await usableTokens(context, user)
  // GitHub refusing the refresh has already deleted the record: the grant is most likely revoked in GitHub's settings
  if (usable.kind === 'ended') return 'refused'
  if (usable.kind === 'unreachable') return 'unreachable'
  return grantRevoked(context, usable.tokens.accessToken)
}

/**
 * Disconnect: the grant of the session's user revoked, their record deleted with every session of theirs whether or
 * not GitHub revoked it, and the cookie cleared; the page sent back to the Connect step saying whether GitHub took the
 * access back. A request with no live session has nothing to revoke, and only has its cookie cleared.
 */
export async function disconnected(context: BackendContext, request: Request): Promise<Answer> {
  const session = await signedIn(context, request)
  const revoked = session ? await userRevoked(context, session) : 'refused'
  if (session) await recordDeleted(context.store, session.userId)
  const outcome = revoked === 'revoked' ? 'revoked' : 'unrevoked'
  return redirect(303, `/?disconnected=${outcome}#/inputs`, [clearCookie(SESSION_COOKIE)])
}

/**
 * Which token records a clean-up run takes: at most `recordsARun` of those last used before `unusedBefore`. The hourly
 * run's is 90 days ago; revoking every record (#548) gives one after every record's.
 */
export interface CleanUp {
  unusedBefore: number
  recordsARun: number
}

/** The hourly clean-up's: records unused for 90 days. */
export const unusedRecords = (context: BackendContext): CleanUp => ({
  unusedBefore: context.clock.now() - UNUSED_LIMIT_MS,
  recordsARun: RECORDS_AN_HOUR,
})

/** The breach plan's revoke-all mode's (#548): every record, however recently used, a sign-in during the run among them. */
export const everyRecord: CleanUp = { unusedBefore: Number.MAX_SAFE_INTEGER, recordsARun: RECORDS_A_MINUTE }

/**
 * A clean-up run: every record under a retired key deleted, asking GitHub nothing (it can't be opened, so its grant
 * lapses when its refresh token expires); then at most `recordsARun` of the records `cleanUp` takes, the longest unused first,
 * each revoked and deleted, one GitHub couldn't be reached for kept for the next run; then every ended session deleted.
 * With no key configured at all, nothing is taken as retired.
 */
export async function cleanedUp(context: BackendContext, { unusedBefore, recordsARun }: CleanUp): Promise<void> {
  const versions = [...context.keys.keys.keys()]
  if (versions.length > 0) await recordsDeletedOutside(context.store, versions)
  for (const userId of await recordsUnusedBefore(context.store, unusedBefore, recordsARun)) {
    const record = await tokenRecordOf(context, userId)
    const revoked = record ? await userRevoked(context, { userId, tokens: record.tokens }) : 'refused'
    if (revoked !== 'unreachable') await unusedRecordDeleted(context.store, userId, unusedBefore)
  }
  await endedSessionsDeleted(context)
}
