import { readdir, stat, unlink } from 'node:fs/promises'
import { basename, join } from 'node:path'
import { readExportLogs, readQueue, ownsTicket, type Stopped } from './exportQueue.js'
import { readWhole, writeWhole, type FileRead } from './folder.js'
import { monthFiles, readLedger, usageFolder } from './ledgerFiles.js'
import { readSession, sessionFile } from './sessions.js'
import { readTeams } from './teams.js'

// Retention (spec #489, "Retention"; #607): the ledger keeps whole months, 12 by default. How many is one setting,
// `retention.json` in the folder, which the app and the hook both read; no page changes it yet, and without the file
// the default holds. When the app starts it deletes each month file once every day in it is older than that, with the
// month's export log beside it, but never while the month holds a line naming a connected team's ticket that isn't
// exported yet: not in an export log, or in one whose comment still waits in the queue. Shortening the setting deletes
// months for good; lengthening it brings none back. No writer records a response from a month already past it. The
// queue is never touched. A session's file goes once none of its transcripts' paths exists.

/** How many months the ledger keeps unless the setting says otherwise. The one place the number lives. */
export const LEDGER_MONTHS = 12

const retentionFile = (folder: string) => join(folder, 'retention.json')

/** The setting, as written: none where it never was, and the default holds. */
export function readRetention(folder: string): Promise<FileRead<number>> {
  return readWhole(retentionFile(folder), (fields) => {
    const { months } = fields
    return Object.keys(fields).sort().join() === 'months,version' && isMonths(months) ? months : undefined
  })
}

/** How many months the ledger keeps; or what stops a reader. */
export async function keptMonths(folder: string): Promise<{ status: 'read'; months: number } | Stopped> {
  const read = await readRetention(folder)
  if (read.status === 'newer' || read.status === 'unreadable') return { status: 'stopped', why: read.status, file: read.file }
  return { status: 'read', months: read.status === 'read' ? read.value : LEDGER_MONTHS }
}

/** Writes the setting. Runs inside one of the folder's turns. */
export function writeRetention(folder: string, months: number): Promise<void> {
  if (!isMonths(months)) throw new Error('The ledger keeps a whole number of months, 1 or more')
  return writeWhole(retentionFile(folder), { months })
}

/**
 * Whether every day of `month` (`2025-11`) is more than `months` months before `now`: on 2026-12-20, with 12,
 * 2025-11 is, and 2025-12 isn't.
 */
export function pastCutoff(month: string, now: string, months: number): boolean {
  return monthIndex(month) + months < monthIndex(now.slice(0, 7))
}

const monthIndex = (month: string): number => Number(month.slice(0, 4)) * 12 + Number(month.slice(5, 7)) - 1

/** What pruning deleted: the months whose files went, those past the cutoff it kept for a line not exported yet, and the sessions whose files went. */
export type Pruned = { status: 'pruned'; deleted: string[]; kept: string[]; sessions: number } | Stopped

/** Deletes the months past the cutoff at `now`, and the files of sessions whose transcripts are gone. Runs inside one of the folder's turns. */
export async function prune(folder: string, now: string): Promise<Pruned> {
  const setting = await keptMonths(folder)
  if (setting.status === 'stopped') return setting
  const teams = await readTeams(folder)
  if (teams.status === 'newer' || teams.status === 'unreadable') return { status: 'stopped', why: teams.status, file: teams.file }
  const [ledger, logs, queue] = await Promise.all([readLedger(folder), readExportLogs(folder), readQueue(folder)])
  if (ledger.newer !== undefined) return { status: 'stopped', why: 'newer', file: ledger.newer }
  if (logs.status === 'stopped') return logs
  if (queue.status === 'stopped') return queue

  const waiting = new Set(queue.queued.map(({ runId }) => runId))
  const exportedAs = new Map(logs.exported.flatMap(({ runId, ids }) => ids.map((id) => [id, runId] as const)))
  const known = teams.status === 'read' ? teams.value : []
  // a line on a connected team's ticket not yet accepted by it: never queued, or its comment still waiting
  const unexported = new Set(
    ledger.records
      .filter((line) => {
        const ticket = line['forecaster.ticket']
        if (!ticket || !known.some((team) => ownsTicket(team, ticket))) return false
        const runId = exportedAs.get(line['forecaster.record.id'])
        return runId === undefined || waiting.has(runId)
      })
      .map((line) => line.time.slice(0, 7)),
  )
  const months = new Set([...(await monthFiles(folder)), ...(await names(usageFolder(folder), EXPORT_LOG))].map((name) => name.slice(0, 7)))
  const deleted: string[] = []
  const kept: string[] = []
  for (const month of [...months].sort()) {
    if (!pastCutoff(month, now, setting.months)) continue
    if (unexported.has(month)) {
      kept.push(month)
      continue
    }
    for (const name of [`${month}.jsonl`, `${month}.exports.jsonl`]) await removeIfThere(join(usageFolder(folder), name))
    deleted.push(month)
  }
  return { status: 'pruned', deleted, kept, sessions: await removeGoneSessions(folder) }
}

/** Removes each session's file none of whose transcripts' paths exists any longer: how many. */
async function removeGoneSessions(folder: string): Promise<number> {
  let removed = 0
  for (const name of await names(join(folder, 'sessions'), /^[A-Za-z0-9_-]{1,128}\.json$/)) {
    const sessionId = basename(name, '.json')
    const read = await readSession(folder, sessionId)
    if (read.status !== 'read') continue
    const there = await Promise.all(read.value.transcripts.map(({ path }) => exists(path)))
    if (there.includes(true)) continue
    await removeIfThere(sessionFile(folder, sessionId))
    removed += 1
  }
  return removed
}

const EXPORT_LOG = /^\d{4}-\d{2}\.exports\.jsonl$/
const isMonths = (value: unknown): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value >= 1

async function exists(path: string): Promise<boolean> {
  try {
    await stat(path)
    return true
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT' || (error as NodeJS.ErrnoException).code === 'ENOTDIR') return false
    throw error
  }
}

async function removeIfThere(path: string): Promise<void> {
  try {
    await unlink(path)
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
  }
}

async function names(folder: string, pattern: RegExp): Promise<string[]> {
  try {
    return (await readdir(folder)).filter((name) => pattern.test(name)).sort()
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return []
    throw error
  }
}
