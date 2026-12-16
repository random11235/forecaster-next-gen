import { readdirSync, readFileSync } from 'node:fs'
import { DatabaseSync, type SQLInputValue } from 'node:sqlite'
import type { SqlDatabase, SqlRun, SqlStatement, SqlValue } from '../../src/backend/backend.js'

// Seam E's token store: D1's interface over an in-memory SQLite database, with the backend's own migrations applied,
// so the backend's SQL runs as it does in D1. It can be made to fail, as D1 does when it is over its limits.

const MIGRATIONS = new URL('../../src/backend/migrations/', import.meta.url)

export interface MemoryD1 extends SqlDatabase {
  /** Every query from now on fails, or with `'writes'` every one that writes (D1's daily write limit), until `failing(false)`. */
  failing(fail: boolean | 'writes'): void
  /** The SQLite database underneath, for a test to arrange what the backend can't: a tampered or moved record. */
  sqlite: DatabaseSync
}

export function openMemoryD1(): MemoryD1 {
  const sqlite = new DatabaseSync(':memory:')
  sqlite.exec('PRAGMA foreign_keys = ON')
  for (const file of readdirSync(MIGRATIONS)
    .filter((name) => name.endsWith('.sql'))
    .sort()) {
    sqlite.exec(readFileSync(new URL(file, MIGRATIONS), 'utf8'))
  }
  let fail: boolean | 'writes' = false
  const checked = (sql: string): void => {
    if (fail === true || (fail === 'writes' && /^\s*(INSERT|UPDATE|DELETE)\b/i.test(sql))) throw new Error('D1_ERROR: the database is over its limits')
  }
  const statement = (sql: string, values: SqlValue[]): SqlStatement => {
    return {
      bind: (...more) => statement(sql, [...values, ...more]),
      first: async <T>() => {
        checked(sql)
        return (sqlite.prepare(sql).get(...(values as SQLInputValue[])) as T | undefined) ?? null
      },
      all: async <T>() => {
        checked(sql)
        return { results: sqlite.prepare(sql).all(...(values as SQLInputValue[])) as T[] }
      },
      run: async (): Promise<SqlRun> => {
        checked(sql)
        return { meta: { changes: Number(sqlite.prepare(sql).run(...(values as SQLInputValue[])).changes) } }
      },
    }
  }
  return {
    sqlite,
    failing: (value) => {
      fail = value
    },
    prepare: (sql) => statement(sql, []),
  }
}
