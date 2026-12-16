import { readdirSync, readFileSync } from 'node:fs'
import { DatabaseSync, type SQLInputValue } from 'node:sqlite'
import type { SqlDatabase, SqlRun, SqlStatement, SqlValue } from '../../src/backend/backend.js'

// Seam E's token store: D1's interface over an in-memory SQLite database, with the backend's own migrations applied,
// so the backend's SQL runs as it does in D1. It can be made to fail, as D1 does when it is over its limits.

const MIGRATIONS = new URL('../../src/backend/migrations/', import.meta.url)

export interface MemoryD1 extends SqlDatabase {
  /**
   * Every query from now on fails, or with `'writes'` every one that writes (D1's daily write limit), until
   * `failing(false)`; or, with `nextWrites`, only that many writes from now on, as D1 does for a moment.
   */
  failing(fail: boolean | 'writes' | { nextWrites: number }): void
  /**
   * The SQLite database underneath, for a test to arrange what the backend can't: a tampered or moved record, or the
   * foreign key turned off, to show a deletion doesn't lean on its cascade.
   */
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
  let failingWrites = 0
  const checked = (sql: string): void => {
    const writes = /^\s*(INSERT|UPDATE|DELETE)\b/i.test(sql)
    if (writes && failingWrites > 0) {
      failingWrites -= 1
      throw new Error('D1_ERROR: the database is over its limits')
    }
    if (fail === true || (fail === 'writes' && writes)) throw new Error('D1_ERROR: the database is over its limits')
  }
  const ran = (sql: string, values: SqlValue[]): SqlRun => ({
    meta: { changes: Number(sqlite.prepare(sql).run(...(values as SQLInputValue[])).changes) },
  })
  // what each statement runs, so a batch can run them in one transaction
  const bound = new WeakMap<SqlStatement, { sql: string; values: SqlValue[] }>()
  const statement = (sql: string, values: SqlValue[]): SqlStatement => {
    const made: SqlStatement = {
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
        return ran(sql, values)
      },
    }
    bound.set(made, { sql, values })
    return made
  }
  return {
    sqlite,
    failing: (value) => {
      if (typeof value === 'object') failingWrites = value.nextWrites
      else fail = value
    },
    prepare: (sql) => statement(sql, []),
    // run at once, with no await between, so no other request's query joins the transaction
    batch: async (statements) => {
      sqlite.exec('BEGIN')
      try {
        const runs = statements.map((each): SqlRun => {
          const made = bound.get(each)
          if (!made) throw new Error('A batch takes only statements this database prepared.')
          const { sql, values } = made
          checked(sql)
          return ran(sql, values)
        })
        sqlite.exec('COMMIT')
        return runs
      } catch (error) {
        sqlite.exec('ROLLBACK')
        throw error
      }
    },
  }
}
