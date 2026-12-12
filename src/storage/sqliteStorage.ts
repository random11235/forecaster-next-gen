import type { DatabaseSync } from 'node:sqlite'
import { connectionTable } from './lib/connectionTable.js'
import { openedOnce, sqliteCostStore } from './lib/costStore.js'
import { forecastLogTable } from './lib/forecastLogTable.js'
import { MIGRATIONS } from './lib/migrations.js'
import { milestoneQueryTables } from './lib/milestoneQueryTables.js'
import { savedReadTables } from './lib/savedReadTables.js'
import { setupTables } from './lib/setupTables.js'
import { applySetupDraft, draftedQueries, saveDraftPickFailures, saveDraftSources, type TeamQueriesWithDraft } from './lib/setupDraft.js'
import { openDatabase, type Transaction } from './lib/sqliteDatabase.js'
import { teamTables } from './lib/teamTables.js'
import type { ConnectionStorage, CostStoring, MilestoneQueryStorage, SavedReadStorage, SetupStorage, Storage, TeamQueryStorage } from './storage.js'

/**
 * The local server build's storage: everything, and the team's connection, saved reads, milestone query and comparable
 * work's, and how its setup was closed; and, when asked, the cost store.
 */
export type SqliteStorage = Storage & CostStoring & ConnectionStorage & SavedReadStorage & MilestoneQueryStorage & SetupStorage & TeamQueryStorage

/**
 * Opens (creating if needed) the SQLite file at `file`. `':memory:'` keeps everything in memory. Each part of it is
 * kept in lib/, a file per part: the team and its inputs, the connection, saved reads, the queries, setup, and the
 * forecast ledger.
 */
export function openSqliteStorage(file: string): SqliteStorage {
  const { db, transaction } = openDatabase(file)
  migrate(db, file, transaction)

  // what each table keeps; the targets, and the draft's edits and "Use these", are made over it below
  const kept: Omit<SqliteStorage, keyof TeamQueryStorage | 'saveDraftSources' | 'saveDraftPickFailures' | 'costStore'> = {
    ...teamTables(db, transaction),
    ...connectionTable(db),
    ...savedReadTables(db, transaction),
    ...milestoneQueryTables(db),
    ...setupTables(db, transaction),
    ...forecastLogTable(db),
    close() {
      db.close()
    },
  }
  const withDraft: TeamQueriesWithDraft = { milestoneQueries: kept, reads: kept, setup: kept }
  return {
    ...kept,
    saveDraftSources: (teamId, sources) => saveDraftSources(kept, teamId, sources),
    saveDraftPickFailures: (teamId, pickFailures) => saveDraftPickFailures(kept, teamId, pickFailures),
    teamQueries: (target) => draftedQueries(withDraft, target),
    applySetupDraft: (teamId, kept) => applySetupDraft(withDraft, teamId, kept),
    costStore: openedOnce(() => sqliteCostStore(db)),
  }
}

/** Brings the file up to the latest schema, one step per transaction, recording the version after each. */
function migrate(db: DatabaseSync, file: string, transaction: Transaction): void {
  const version = Number(db.prepare('PRAGMA user_version').get()?.user_version)
  if (version > MIGRATIONS.length) {
    db.close()
    throw new Error(
      `${file} was written by a newer version of the Forecaster (schema ${version}; this version reads up to schema ${MIGRATIONS.length}). ` +
        'Update the Forecaster to open it.',
    )
  }
  for (let next = version; next < MIGRATIONS.length; next++) {
    transaction(() => {
      db.exec(MIGRATIONS[next]!)
      db.exec(`PRAGMA user_version = ${next + 1}`)
    })
  }
}
