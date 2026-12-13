import type { DatabaseSync } from 'node:sqlite'
import type { Choice } from '../../model/choice.js'
import type { MilestoneQuery } from '../../model/milestoneQuery.js'
import type { MilestoneQueryStorage } from '../storage.js'
import { isStoredPick, knownPicks, picksKept } from './setupValues.js'
import { isListOf, parseStored } from './storedJson.js'

/*
 * The milestone query and comparable work's in the SQLite file, behind sqliteStorage.ts: each its picks, in order, and
 * its query, replaced together; and the picks as a row keeps them, which the setup draft's rows keep too.
 */

/** The milestone's picks and query and comparable work's, kept in the SQLite file `db`. */
export function milestoneQueryTables(db: DatabaseSync): MilestoneQueryStorage {
  const upsertMilestoneQuery = db.prepare(`
    INSERT INTO milestone_queries (team_id, query, picks) VALUES (?, ?, ?)
    ON CONFLICT (team_id) DO UPDATE SET query = excluded.query, picks = excluded.picks`)
  const selectMilestoneQuery = db.prepare('SELECT query, picks FROM milestone_queries WHERE team_id = ?')
  const upsertComparableWorkQuery = db.prepare(`
    INSERT INTO comparable_work_queries (team_id, query, picks) VALUES (?, ?, ?)
    ON CONFLICT (team_id) DO UPDATE SET query = excluded.query, picks = excluded.picks`)
  const selectComparableWorkQuery = db.prepare('SELECT query, picks FROM comparable_work_queries WHERE team_id = ?')

  return {
    saveMilestoneQuery(teamId, milestoneQuery) {
      upsertMilestoneQuery.run(teamId, milestoneQuery.query, picksJson(milestoneQuery.picks))
    },

    milestoneQuery(teamId) {
      const row = selectMilestoneQuery.get(teamId)
      return queryIn(row?.query, row?.picks, 'milestone_queries.picks')
    },

    saveComparableWorkQuery(teamId, comparableWorkQuery) {
      upsertComparableWorkQuery.run(teamId, comparableWorkQuery.query, picksJson(comparableWorkQuery.picks))
    },

    comparableWorkQuery(teamId) {
      const row = selectComparableWorkQuery.get(teamId)
      return queryIn(row?.query, row?.picks, 'comparable_work_queries.picks')
    },
  }
}

/** The picks as a row keeps them: a JSON array of each one's kind, name and query, in order, and nothing else of it. */
export function picksJson(picks: readonly Choice[]): string {
  return JSON.stringify(picksKept(picks))
}

/** Each column a query's picks are kept in, named as a refusal of its JSON names it. */
type PicksColumn = 'milestone_queries.picks' | 'comparable_work_queries.picks' | 'setup_drafts.milestone_picks' | 'setup_drafts.comparable_work_picks'

/**
 * The query a row keeps, from its query column and its picks column, `column`; none when the query column holds none
 * (no row, or a draft with no query of this kind). Its picks are those this version knows (`knownPicks`); picks of a
 * shape it doesn't know are refused, naming `column`.
 */
export function queryIn(query: unknown, picks: unknown, column: PicksColumn): MilestoneQuery | undefined {
  if (query === null || query === undefined) return undefined
  return { picks: knownPicks(parseStored(String(picks), column, isListOf(isStoredPick))), query: String(query) }
}
