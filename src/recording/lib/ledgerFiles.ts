import { appendFile, mkdir, readdir } from 'node:fs/promises'
import { join } from 'node:path'
import { readUsageRecords, writeUsageRecord, type UsageRecord } from '../../cost/usageRecord.js'
import { readIfThere } from './folder.js'

// The ledger (spec #489, "The ledger"): `usage/`, one JSON Lines file per month of its lines' `time`, such as
// `usage/2026-12.jsonl`, appended to and never rewritten. Its ids are the memory of which responses were recorded.

/** The ledger as read: its lines, in the order of their months and then as written; and whether a newer line stops it. */
export interface LedgerRead {
  records: UsageRecord[]
  newer: string | undefined
}

export const usageFolder = (folder: string): string => join(folder, 'usage')
const MONTH_FILE = /^\d{4}-\d{2}\.jsonl$/

/** Every month file's lines; a line no reader can read counts nowhere, and one of a newer version names its file. */
export async function readLedger(folder: string): Promise<LedgerRead> {
  const read: LedgerRead = { records: [], newer: undefined }
  for (const name of await monthFiles(folder)) {
    const file = join(usageFolder(folder), name)
    const lines = readUsageRecords((await readIfThere(file)) ?? '')
    read.records.push(...lines.records)
    if (lines.held.length > 0) read.newer ??= file
  }
  return read
}

/** Appends `records` to the month files of their times, each file once, after any line a cut-off write left. */
export async function appendToLedger(folder: string, records: readonly UsageRecord[]): Promise<void> {
  const byMonth = new Map<string, string[]>()
  for (const record of records) {
    const month = record.time.slice(0, 7)
    byMonth.set(month, [...(byMonth.get(month) ?? []), writeUsageRecord(record)])
  }
  await mkdir(usageFolder(folder), { recursive: true })
  for (const [month, lines] of byMonth) {
    const file = join(usageFolder(folder), `${month}.jsonl`)
    const before = (await readIfThere(file)) ?? ''
    await appendFile(file, `${before === '' || before.endsWith('\n') ? '' : '\n'}${lines.join('\n')}\n`)
  }
}

export async function monthFiles(folder: string): Promise<string[]> {
  try {
    return (await readdir(usageFolder(folder))).filter((name) => MONTH_FILE.test(name)).sort()
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return []
    throw error
  }
}
