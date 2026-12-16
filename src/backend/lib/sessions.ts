// Sessions (#543; spec #399's "Sessions"): the `__Host-session` cookie holds the user ID and a 256-bit random secret,
// and the store only the secret's SHA-256, compared in constant time. A session ends after 30 days idle or 90 days from
// sign-in, checked here on the server, at Sign out, or when its user's token record can't be opened (a retired key, or
// one tampered with). "Last used" is written at most once an hour, so a busy session doesn't write on every request.
import { DAY_MS, HOUR_MS, type BackendContext } from './context.js'
import { clearCookie, cookieOf, SESSION_COOKIE, setCookie } from './cookies.js'
import { sameText, sha256, toBase64Url } from './encoding.js'
import { recordUsed, sessionAdded, sessionDeleted, sessionsDeletedBefore, sessionsOf, sessionUsed } from './store.js'
import { tokenRecordOf, type TokenSet } from './tokenRecords.js'

const IDLE_LIMIT_MS = 30 * DAY_MS
const AGE_LIMIT_MS = 90 * DAY_MS

/** A request's live session: whose, which, and their tokens. */
export interface SignedIn {
  userId: number
  secretHash: string
  tokens: TokenSet
}

/** Starts a session for `userId`, giving the `Set-Cookie` header that holds it. */
export async function sessionStarted(context: BackendContext, userId: number): Promise<[string, string]> {
  const secret = toBase64Url(context.randomBytes(32))
  const now = context.clock.now()
  await sessionAdded(context.store, { secretHash: await sha256(secret), userId, created: now, lastUsed: now })
  return setCookie(SESSION_COOKIE, `${userId}.${secret}`, AGE_LIMIT_MS / 1000, 'strict')
}

/** The live session `request` carries, marking it and its token record used; none for no cookie, or a session that has ended. */
export async function signedIn(context: BackendContext, request: Request): Promise<SignedIn | undefined> {
  const match = /^(\d{1,15})\.([A-Za-z0-9_-]{43})$/.exec(cookieOf(request, SESSION_COOKIE) ?? '')
  if (!match) return undefined
  const userId = Number(match[1])
  const secretHash = await sha256(match[2] ?? '')
  const session = (await sessionsOf(context.store, userId)).find((each) => sameText(each.secretHash, secretHash))
  const now = context.clock.now()
  if (!session || now - session.lastUsed > IDLE_LIMIT_MS || now - session.created > AGE_LIMIT_MS) return undefined
  const record = await tokenRecordOf(context, userId)
  if (!record) return undefined
  if (now - session.lastUsed >= HOUR_MS) await sessionUsed(context.store, secretHash, now)
  if (now - record.lastUsed >= HOUR_MS) await recordUsed(context.store, userId, now)
  return { userId, secretHash, tokens: record.tokens }
}

/** Ends the session `request` carries, if it is live, giving the `Set-Cookie` header that clears its cookie. */
export async function signedOut(context: BackendContext, request: Request): Promise<[string, string]> {
  const session = await signedIn(context, request)
  if (session) await sessionDeleted(context.store, session.secretHash)
  return clearCookie(SESSION_COOKIE)
}

/** Whether `request` carries a session cookie at all, live or not. */
export const carriesSession = (request: Request): boolean => cookieOf(request, SESSION_COOKIE) !== undefined

/** Deletes every session past its idle or absolute limit. */
export async function endedSessionsDeleted(context: BackendContext): Promise<void> {
  const now = context.clock.now()
  await sessionsDeletedBefore(context.store, now - IDLE_LIMIT_MS, now - AGE_LIMIT_MS)
}
