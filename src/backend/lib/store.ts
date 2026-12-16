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
export async function storedRecord(db: SqlDatabase, userId: number): Promise<StoredRecord | undefined> {
  const row = await attempt(() => db.prepare('SELECT id, tokens, iv, key_version, last_used FROM users WHERE id = ?1').bind(userId).first<RecordRow>())
  return row ? { userId: row.id, tokens: row.tokens, iv: row.iv, keyVersion: row.key_version, lastUsed: row.last_used } : undefined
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
