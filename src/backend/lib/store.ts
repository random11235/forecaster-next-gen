// The token store's queries (#543): the token records and sessions, in D1 in the Worker and in SQLite in Seam E, both
// running the same SQL. Every query that fails throws StoreFailed, which the backend answers with 503, never 401.

/** A value bound to a query. */
export type SqlValue = string | number | null

/** What running a statement that writes gives: how many rows it changed. */
export interface SqlRun {
  meta: { changes: number }
}

/** The part of D1's prepared statement the backend uses. */
export interface SqlStatement {
  bind(...values: SqlValue[]): SqlStatement
  first<T = Record<string, unknown>>(): Promise<T | null>
  all<T = Record<string, unknown>>(): Promise<{ results: T[] }>
  run(): Promise<SqlRun>
}

/** The part of D1's database the backend uses. */
export interface SqlDatabase {
  prepare(sql: string): SqlStatement
  /** Runs `statements` in order as one transaction: all of them, or, if one fails, none. */
  batch(statements: SqlStatement[]): Promise<SqlRun[]>
}

class StoreFailed extends Error {}

/** Whether `error` is a failed query of the store's. */
export const failedStore = (error: unknown): boolean => error instanceof StoreFailed

/** `query`, its failure thrown as StoreFailed. */
async function attempt<T>(query: () => Promise<T>): Promise<T> {
  try {
    return await query()
  } catch (error) {
    throw new StoreFailed('The token store refused a query.', { cause: error })
  }
}

/** A token record as stored: its tokens encrypted, under `keyVersion`. */
export interface StoredRecord {
  userId: number
  tokens: string
  iv: string
  keyVersion: number
  lastUsed: number
}

/** A token record as read: also until when a refresh claim on it is live, if one was ever made. */
export interface ReadRecord extends StoredRecord {
  claimedUntil: number | null
}

/** A token record's tokens encrypted afresh, as a refresh writes them. */
export type SealedTokens = Pick<StoredRecord, 'tokens' | 'iv' | 'keyVersion'>

/** The random ID of a request's refresh claim on a token record, and until when it lasts. */
export interface RefreshClaim {
  id: string
  until: number
}

/** A session as stored: only its secret's hash. */
export interface StoredSession {
  secretHash: string
  userId: number
  created: number
  lastUsed: number
}

interface RecordRow {
  id: number
  tokens: string
  iv: string
  key_version: number
  last_used: number
  refresh_claim_until: number | null
}

interface SessionRow {
  secret_hash: string
  user_id: number
  created: number
  last_used: number
}

/**
 * Writes `record`, a returning user's always, a new user's only while the store holds fewer than `cap` records, in one
 * statement so two new users can't both take the last place. Whether it was written.
 */
export async function recordWritten(db: SqlDatabase, record: StoredRecord, cap: number): Promise<boolean> {
  const { meta } = await attempt(() =>
    db
      .prepare(
        `INSERT INTO users (id, tokens, iv, key_version, last_used)
         SELECT ?1, ?2, ?3, ?4, ?5
         WHERE EXISTS (SELECT 1 FROM users WHERE id = ?1) OR (SELECT COUNT(*) FROM users) < ?6
         ON CONFLICT (id) DO UPDATE SET tokens = excluded.tokens, iv = excluded.iv, key_version = excluded.key_version,
           last_used = excluded.last_used, refresh_claim = NULL, refresh_claim_until = NULL`,
      )
      .bind(record.userId, record.tokens, record.iv, record.keyVersion, record.lastUsed, cap)
      .run(),
  )
  return meta.changes === 1
}

/** The token record of `userId`, if it has one. */
export async function storedRecord(db: SqlDatabase, userId: number): Promise<ReadRecord | undefined> {
  const row = await attempt(() =>
    db.prepare('SELECT id, tokens, iv, key_version, last_used, refresh_claim_until FROM users WHERE id = ?1').bind(userId).first<RecordRow>(),
  )
  if (!row) return undefined
  return { userId: row.id, tokens: row.tokens, iv: row.iv, keyVersion: row.key_version, lastUsed: row.last_used, claimedUntil: row.refresh_claim_until }
}

/**
 * Claims the refresh of `userId`'s tokens with `claim`, at `now`, unless another claim on them is still live: in one
 * statement, so of two requests at once only one claims. Whether it did.
 */
export async function refreshClaimed(db: SqlDatabase, userId: number, claim: RefreshClaim, now: number): Promise<boolean> {
  const { meta } = await attempt(() =>
    db
      .prepare(
        `UPDATE users SET refresh_claim = ?2, refresh_claim_until = ?3
         WHERE id = ?1 AND (refresh_claim_until IS NULL OR refresh_claim_until < ?4)`,
      )
      .bind(userId, claim.id, claim.until, now)
      .run(),
  )
  return meta.changes === 1
}

/** Writes `userId`'s refreshed tokens and ends the claim, only while `claimId` is still theirs. Whether it was. */
export async function refreshWritten(db: SqlDatabase, userId: number, tokens: SealedTokens, claimId: string): Promise<boolean> {
  const { meta } = await attempt(() =>
    db
      .prepare(
        `UPDATE users SET tokens = ?3, iv = ?4, key_version = ?5, refresh_claim = NULL, refresh_claim_until = NULL
         WHERE id = ?1 AND refresh_claim = ?2`,
      )
      .bind(userId, claimId, tokens.tokens, tokens.iv, tokens.keyVersion)
      .run(),
  )
  return meta.changes === 1
}

/** Ends the claim `claimId` on `userId`'s tokens, if it is still theirs. */
export async function claimEnded(db: SqlDatabase, userId: number, claimId: string): Promise<void> {
  await attempt(() =>
    db.prepare('UPDATE users SET refresh_claim = NULL, refresh_claim_until = NULL WHERE id = ?1 AND refresh_claim = ?2').bind(userId, claimId).run(),
  )
}

/**
 * Deletes the token records `where` picks (given `values`), and every session of theirs, in one batch: D1's
 * transaction, so a record never outlives its sessions or they it. The foreign key cascades too, but isn't relied on.
 * `where` is SQL over `users`' columns, holding numbered placeholders and never a value. How many records it deleted.
 */
async function recordsDeletedWhere(db: SqlDatabase, where: string, values: SqlValue[]): Promise<number> {
  const [, records] = await attempt(() =>
    db.batch([
      db.prepare(`DELETE FROM sessions WHERE user_id IN (SELECT id FROM users WHERE ${where})`).bind(...values),
      db.prepare(`DELETE FROM users WHERE ${where}`).bind(...values),
    ]),
  )
  return records?.meta.changes ?? 0
}

/** Deletes `userId`'s token record, and every session of theirs, only while `claimId` is still the claim on it. Whether it did. */
export async function recordDeletedUnderClaim(db: SqlDatabase, userId: number, claimId: string): Promise<boolean> {
  return (await recordsDeletedWhere(db, 'id = ?1 AND refresh_claim = ?2', [userId, claimId])) === 1
}

/** Deletes `userId`'s token record, and every session of theirs. */
export async function recordDeleted(db: SqlDatabase, userId: number): Promise<void> {
  await recordsDeletedWhere(db, 'id = ?1', [userId])
}

/** The users of at most `limit` token records last used before `unusedBefore`, the longest unused first. */
export async function recordsUnusedBefore(db: SqlDatabase, unusedBefore: number, limit: number): Promise<number[]> {
  const { results } = await attempt(() =>
    db.prepare('SELECT id FROM users WHERE last_used < ?1 ORDER BY last_used, id LIMIT ?2').bind(unusedBefore, limit).all<{ id: number }>(),
  )
  return results.map((row) => row.id)
}

/**
 * Deletes `userId`'s token record, and every session of theirs, only while it is still unused since `unusedBefore`: a
 * sign-in meanwhile keeps it.
 */
export async function unusedRecordDeleted(db: SqlDatabase, userId: number, unusedBefore: number): Promise<void> {
  await recordsDeletedWhere(db, 'id = ?1 AND last_used < ?2', [userId, unusedBefore])
}

/** Deletes every token record, and its sessions, encrypted under a key version that isn't one of `versions`. */
export async function recordsDeletedOutside(db: SqlDatabase, versions: number[]): Promise<void> {
  const listed = versions.map((_, at) => `?${at + 1}`).join(', ')
  await recordsDeletedWhere(db, `key_version NOT IN (${listed})`, versions)
}

/** Marks the token record of `userId` used at `now`. */
export async function recordUsed(db: SqlDatabase, userId: number, now: number): Promise<void> {
  await attempt(() => db.prepare('UPDATE users SET last_used = ?2 WHERE id = ?1').bind(userId, now).run())
}

export async function sessionAdded(db: SqlDatabase, session: StoredSession): Promise<void> {
  await attempt(() =>
    db
      .prepare('INSERT INTO sessions (secret_hash, user_id, created, last_used) VALUES (?1, ?2, ?3, ?4)')
      .bind(session.secretHash, session.userId, session.created, session.lastUsed)
      .run(),
  )
}

/** Every session of `userId`'s. */
export async function sessionsOf(db: SqlDatabase, userId: number): Promise<StoredSession[]> {
  const { results } = await attempt(() =>
    db.prepare('SELECT secret_hash, user_id, created, last_used FROM sessions WHERE user_id = ?1').bind(userId).all<SessionRow>(),
  )
  return results.map((row) => ({ secretHash: row.secret_hash, userId: row.user_id, created: row.created, lastUsed: row.last_used }))
}

/** Marks the session whose secret hashes to `secretHash` used at `now`. */
export async function sessionUsed(db: SqlDatabase, secretHash: string, now: number): Promise<void> {
  await attempt(() => db.prepare('UPDATE sessions SET last_used = ?2 WHERE secret_hash = ?1').bind(secretHash, now).run())
}

export async function sessionDeleted(db: SqlDatabase, secretHash: string): Promise<void> {
  await attempt(() => db.prepare('DELETE FROM sessions WHERE secret_hash = ?1').bind(secretHash).run())
}

/** Deletes every session last used before `idleSince` or created before `createdSince`. */
export async function sessionsDeletedBefore(db: SqlDatabase, idleSince: number, createdSince: number): Promise<void> {
  await attempt(() => db.prepare('DELETE FROM sessions WHERE last_used < ?1 OR created < ?2').bind(idleSince, createdSince).run())
}
