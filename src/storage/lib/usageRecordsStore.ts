import type { DatabaseSync } from 'node:sqlite'
import type { CostStorage, StoredRecordedTicket, UsageRecord, UsageRecordModel } from '../../cost/costStorage.js'
import { isListOf, isNumber, isObject, isOneOf, isString, optional, parseStored, type ShapeCheck } from './storedJson.js'

/*
 * The cost store's usage records (`usageRecords`, `saveUsageRecords`), behind costStore.ts: the team's records as last
 * read from the tracker, their fields only, in the SQLite file's `usage_record_reads` (step 23) or the browser's
 * "forecaster-cost". Read back checked, so a shape this version doesn't know is refused.
 */

type Records = Pick<CostStorage, 'usageRecords' | 'saveUsageRecords'>

const HARNESSES = ['claudeCode', 'codex'] as const
const EFFORTS = ['minimal', 'low', 'medium', 'high', 'xhigh', 'max'] as const
const KINDS = ['input', 'output', 'cacheWrite', 'cacheRead'] as const

const isCount = (value: unknown): value is number => isNumber(value) && Number.isInteger(value) && value >= 0
const isModel = (value: unknown): value is UsageRecordModel =>
  isObject(value) &&
  isString(value.provider) &&
  isString(value.id) &&
  isObject(value.tokens) &&
  KINDS.every((kind) => isCount((value.tokens as Record<string, unknown>)[kind]))
const isRecord = (value: unknown): value is UsageRecord =>
  isObject(value) &&
  value.version === 1 &&
  isString(value.runId) &&
  isString(value.timestamp) &&
  isOneOf(HARNESSES)(value.harness) &&
  isString(value.harnessVersion) &&
  isOneOf(EFFORTS)(value.effort) &&
  isListOf(isModel)(value.models)
const isTicket = (value: unknown): value is StoredRecordedTicket =>
  isObject(value) && isString(value.id) && isString(value.url) && isString(value.finishedAt) && isListOf(isRecord)(value.records) && isCount(value.unreadable)
const isTickets: ShapeCheck<StoredRecordedTicket[]> = isListOf(isTicket)

/** The records as the browser keeps them: JSON drops a read time or failure not set. */
export type WebUsageRecords = { tickets: StoredRecordedTicket[]; readAt?: string; failed?: { at: string; reason: string } }

const isFailed = (value: unknown): value is { at: string; reason: string } => isObject(value) && isString(value.at) && isString(value.reason)

/** Whether a value is a team's records, as the browser keeps them. */
export const isWebUsageRecords = (value: unknown): value is WebUsageRecords =>
  isObject(value) && isTickets(value.tickets) && optional(isString)(value.readAt) && optional(isFailed)(value.failed)

const textOrNone = (value: unknown): string | undefined => (value === null || value === undefined ? undefined : String(value))

/** The records in the SQLite file `db`, a row a team, their tickets as JSON. */
export function sqliteUsageRecords(db: DatabaseSync): Records {
  const select = db.prepare('SELECT * FROM usage_record_reads WHERE team_id = ?')
  const upsert = db.prepare(`
    INSERT INTO usage_record_reads (team_id, read_at, failed_at, failure, tickets) VALUES (?, ?, ?, ?, ?)
    ON CONFLICT (team_id) DO UPDATE SET read_at = excluded.read_at, failed_at = excluded.failed_at, failure = excluded.failure, tickets = excluded.tickets`)
  return {
    usageRecords(teamId) {
      const row = select.get(teamId)
      if (!row) return undefined
      const failedAt = textOrNone(row.failed_at)
      return {
        readAt: textOrNone(row.read_at),
        tickets: parseStored(String(row.tickets), 'usage_record_reads.tickets', isTickets),
        failed: failedAt === undefined ? undefined : { at: failedAt, reason: String(row.failure) },
      }
    },
    saveUsageRecords(teamId, { readAt, tickets, failed }) {
      upsert.run(teamId, readAt ?? null, failed?.at ?? null, failed?.reason ?? null, JSON.stringify(tickets))
    },
  }
}

/** The records in the browser's cost store, by team, as `records()` holds them; `write` writes the store back whole. */
export function webUsageRecords(records: () => Record<string, WebUsageRecords>, write: () => void): Records {
  return {
    usageRecords(teamId) {
      const kept = records()[teamId]
      if (!kept) return undefined
      return { readAt: kept.readAt ?? undefined, tickets: structuredClone(kept.tickets), failed: kept.failed && { ...kept.failed } }
    },
    saveUsageRecords(teamId, { readAt, tickets, failed }) {
      records()[teamId] = { tickets: structuredClone(tickets), ...(readAt !== undefined && { readAt }), ...(failed && { failed: { ...failed } }) }
      write()
    },
  }
}
