// A GitHub user's token record (#543): their tokens, encrypted, keyed by their user ID.
import type { BackendContext } from './context.js'
import { opened, sealed } from './encryption.js'
import { recordWritten, refreshWritten, storedRecord } from './store.js'

/** A user's tokens from GitHub, each expiry in milliseconds since the epoch; a refresh token only where the App issues one. */
export interface TokenSet {
  accessToken: string
  accessExpiresAt: number
  refreshToken?: string
  refreshExpiresAt?: number
}

/**
 * Stores `tokens` as `userId`'s token record, encrypted under the newest key with a fresh IV, re-encrypting a record
 * under an older key. Whether it was stored: a new user's isn't once the store holds its cap.
 */
export async function tokensStored(context: BackendContext, userId: number, tokens: TokenSet): Promise<boolean> {
  const record = await sealed(context.keys, userId, JSON.stringify(tokens), context.randomBytes(12))
  return recordWritten(context.store, { userId, ...record, lastUsed: context.clock.now() }, context.maxTokenRecords)
}

/** Stores `userId`'s refreshed `tokens` and ends the refresh claim `claimId`, only while that claim is still theirs. Whether it was. */
export async function tokensRefreshed(context: BackendContext, userId: number, tokens: TokenSet, claimId: string): Promise<boolean> {
  const record = await sealed(context.keys, userId, JSON.stringify(tokens), context.randomBytes(12))
  return refreshWritten(context.store, userId, record, claimId)
}

/** A user's token record, opened. */
export interface TokenRecord {
  tokens: TokenSet
  lastUsed: number
  /** Until when a refresh claim on it lasts, if one was made: it is live until then. */
  claimedUntil: number | null
}

/**
 * `userId`'s token record; none without one, or for one under a retired key, tampered with or moved from another user,
 * or whose content isn't a token set.
 */
export async function tokenRecordOf(context: BackendContext, userId: number): Promise<TokenRecord | undefined> {
  const record = await storedRecord(context.store, userId)
  const plain = record && (await opened(context.keys, userId, record))
  const tokens = plain === undefined ? undefined : tokenSetIn(plain)
  if (record === undefined || tokens === undefined) return undefined
  return { tokens, lastUsed: record.lastUsed, claimedUntil: record.claimedUntil }
}

/**
 * The token set `plain` holds, checked, as a stored value outlives the release that wrote it; none for anything else.
 * GCM has authenticated it as a record this backend wrote, but not that this release reads it.
 */
function tokenSetIn(plain: string): TokenSet | undefined {
  let parsed: unknown
  try {
    parsed = JSON.parse(plain)
  } catch {
    return undefined
  }
  if (typeof parsed !== 'object' || parsed === null) return undefined
  const { accessToken, accessExpiresAt, refreshToken, refreshExpiresAt } = parsed as Record<string, unknown>
  if (typeof accessToken !== 'string' || typeof accessExpiresAt !== 'number') return undefined
  if (refreshToken !== undefined && typeof refreshToken !== 'string') return undefined
  if (refreshExpiresAt !== undefined && typeof refreshExpiresAt !== 'number') return undefined
  return {
    accessToken,
    accessExpiresAt,
    ...(refreshToken !== undefined && { refreshToken }),
    ...(refreshExpiresAt !== undefined && { refreshExpiresAt }),
  }
}
