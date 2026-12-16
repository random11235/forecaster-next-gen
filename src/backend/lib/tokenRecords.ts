// A GitHub user's token record (#543): their tokens, encrypted, keyed by their user ID.
import type { BackendContext } from './context.js'
import { opened, sealed } from './encryption.js'
import { recordWritten, storedRecord } from './store.js'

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

/**
 * `userId`'s tokens, and when their record was last used; none without a record, or for one under a retired key,
 * tampered with or moved from another user.
 */
export async function tokenRecordOf(context: BackendContext, userId: number): Promise<{ tokens: TokenSet; lastUsed: number } | undefined> {
  const record = await storedRecord(context.store, userId)
  const plain = record && (await opened(context.keys, userId, record))
  if (record === undefined || plain === undefined) return undefined
  // GCM authenticated it as the record this backend wrote
  return { tokens: JSON.parse(plain) as TokenSet, lastUsed: record.lastUsed }
}
