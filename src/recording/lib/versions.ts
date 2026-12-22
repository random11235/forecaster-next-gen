import { readExportLogs, readQueue } from './exportQueue.js'
import { readLedger } from './ledgerFiles.js'
import { readProblems } from './problems.js'
import { readRemovedTokens } from './removedTokens.js'
import { readRetention } from './retention.js'
import { readSession, sessionIds } from './sessions.js'
import { readTeams } from './teams.js'

// The folder's versions (spec #489, "What the folder holds"; #607): a ledger line or a file whose version is newer than
// this reader knows stops it. The hook then writes and posts nothing, leaving its session to a newer app's sweep, and
// the page says to update the app. No file has an older version yet.

/** The first file in the folder holding a line or a version newer than this reader knows; none where nothing does. */
export async function newerIn(folder: string): Promise<string | undefined> {
  for (const read of [readTeams, readProblems, readRemovedTokens, readRetention]) {
    const one = await read(folder)
    if (one.status === 'newer') return one.file
  }
  const ledger = await readLedger(folder)
  if (ledger.newer !== undefined) return ledger.newer
  const logs = await readExportLogs(folder)
  if (logs.status === 'stopped' && logs.why === 'newer') return logs.file
  const queue = await readQueue(folder)
  if (queue.status === 'stopped' && queue.why === 'newer') return queue.file
  for (const sessionId of await sessionIds(folder)) {
    const one = await readSession(folder, sessionId)
    if (one.status === 'newer') return one.file
  }
  return undefined
}
