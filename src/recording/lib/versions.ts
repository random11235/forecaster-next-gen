import { readdir } from 'node:fs/promises'
import { basename, join } from 'node:path'
import { readExportLogs, readQueue } from './exportQueue.js'
import { readLedger } from './ledgerFiles.js'
import { migrateProblems, readProblems } from './problems.js'
import { readRetention } from './retention.js'
import { readSession } from './sessions.js'
import { readTeams } from './teams.js'

// The folder's versions (spec #489, "What the folder holds"; #607): a ledger line or a file whose version is newer than
// this reader knows stops it. The hook then writes and posts nothing, leaving its session to a newer app's sweep, and
// the page says to update the app. Older versions are migrated by the app when it starts, before it rewrites the
// hook's script and addon: `problems.json` is the one file with an older version yet.

/** The first file in the folder holding a line or a version newer than this reader knows; none where nothing does. */
export async function newerIn(folder: string): Promise<string | undefined> {
  for (const read of [readTeams, readProblems, readRetention]) {
    const one = await read(folder)
    if (one.status === 'newer') return one.file
  }
  const ledger = await readLedger(folder)
  if (ledger.newer !== undefined) return ledger.newer
  const logs = await readExportLogs(folder)
  if (logs.status === 'stopped' && logs.why === 'newer') return logs.file
  const queue = await readQueue(folder)
  if (queue.status === 'stopped' && queue.why === 'newer') return queue.file
  for (const name of await sessionFiles(folder)) {
    const one = await readSession(folder, basename(name, '.json'))
    if (one.status === 'newer') return one.file
  }
  return undefined
}

/** What migrating came to: the files rewritten at this version; or the newer file that stops it, migrating nothing. */
export type Migrated = { status: 'migrated'; files: string[] } | { status: 'stopped'; why: 'newer'; file: string }

/** Rewrites each file of an older version at this version, unless a newer one stops it. Runs inside one of the folder's turns. */
export async function migrate(folder: string): Promise<Migrated> {
  const newer = await newerIn(folder)
  if (newer !== undefined) return { status: 'stopped', why: 'newer', file: newer }
  return { status: 'migrated', files: (await migrateProblems(folder)) ? [join(folder, 'problems.json')] : [] }
}

async function sessionFiles(folder: string): Promise<string[]> {
  try {
    return (await readdir(join(folder, 'sessions'))).filter((name) => /^[A-Za-z0-9_-]{1,128}\.json$/.test(name)).sort()
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return []
    throw error
  }
}
