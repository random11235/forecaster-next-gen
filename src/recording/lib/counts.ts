import { stat } from 'node:fs/promises'
import { readIfThere } from './folder.js'
import { readLedger } from './ledgerFiles.js'
import { startOf } from './pastSessions.js'
import { heldPastCursor, type Recorded } from './recordSession.js'
import { readSession, sessionIds, type SessionCursor } from './sessions.js'
import { readTeams } from './teams.js'
import { connectsRepo, originOf } from './tickets.js'
import { isSubagentTranscript } from './claudeCodeSubagents.js'
import { newerIn } from './versions.js'

// What the page counts (spec #489, story 36; #608). What wasn't recorded: the turns held past each session's cursor, by
// the Claude Code version that wrote them, and the lines skipped as lost, both read from the sessions whose files the
// folder keeps, which go once their transcripts do. Apart from those, the ledger's lines naming no ticket, recorded and
// kept on this computer, never posted; among them, those from a checkout whose `origin` no GitHub team connects, as the
// checkout's `origin` is now. A line whose session's transcript is gone, or whose checkout is, can't say its repo, and
// is counted with no ticket alone.

/** Turns held, written by one Claude Code version, or by one naming none. */
export interface HeldTurns {
  version?: string
  turns: number
}

/** What wasn't recorded, and the lines recorded with no ticket; or the file that stops every reader. */
export type Counts =
  | { status: 'counted'; held: HeldTurns[]; lost: number; noTicket: { lines: number; unconnected: number } }
  | Extract<Recorded, { status: 'stopped' }>

/** Counts what wasn't recorded and the ledger's lines naming no ticket, at `now`, writing nothing. */
export async function countRecording(folder: string, now: string): Promise<Counts> {
  const newer = await newerIn(folder)
  if (newer !== undefined) return { status: 'stopped', why: 'newer', file: newer }
  const teams = await readTeams(folder)
  if (teams.status === 'unreadable') return { status: 'stopped', why: 'unreadable', file: teams.file }
  const cursors = new Map<string, SessionCursor>()
  for (const sessionId of await sessionIds(folder)) {
    const read = await readSession(folder, sessionId)
    if (read.status === 'read') cursors.set(sessionId, read.value)
  }
  const byVersion = new Map<string | undefined, number>()
  let lost = 0
  for (const [sessionId, cursor] of cursors) {
    lost += cursor.lost
    for (const version of await heldPastCursor(sessionId, cursor, now)) byVersion.set(version, (byVersion.get(version) ?? 0) + 1)
  }
  const held = [...byVersion]
    .map(([version, turns]) => ({ ...(version !== undefined && { version }), turns }))
    .sort((a, b) => b.turns - a.turns || (a.version ?? '￿').localeCompare(b.version ?? '￿'))

  const noTicket = (await readLedger(folder)).records.filter((line) => line['forecaster.ticket'] === undefined)
  const connected = repoOf(teams.status === 'read' ? teams.value : [], cursors)
  let unconnected = 0
  for (const line of noTicket) if ((await connected(line['gen_ai.conversation.id'])) === false) unconnected += 1
  return { status: 'counted', held, lost, noTicket: { lines: noTicket.length, unconnected } }
}

/**
 * Whether a session's checkout is a GitHub team's connected repo, by the first `cwd` its own transcript names; none
 * where that can't be told. Each session and checkout read once.
 */
function repoOf(teams: Parameters<typeof connectsRepo>[0], cursors: ReadonlyMap<string, SessionCursor>) {
  const sessions = new Map<string, Promise<boolean | undefined>>()
  const checkouts = new Map<string, Promise<boolean | undefined>>()
  const ofCheckout = async (cwd: string): Promise<boolean | undefined> => {
    if (!(await isFolder(cwd))) return undefined
    return connectsRepo(teams, await originOf(cwd))
  }
  const ofSession = async (sessionId: string): Promise<boolean | undefined> => {
    const own = cursors.get(sessionId)?.transcripts.find(({ path }) => !isSubagentTranscript(path))
    const text = own === undefined ? undefined : await readIfThere(own.path)
    const cwd = text === undefined ? '' : startOf(text).cwd
    if (cwd === '') return undefined
    return once(checkouts, cwd, ofCheckout)
  }
  return (sessionId: string): Promise<boolean | undefined> => once(sessions, sessionId, ofSession)
}

/** `read(key)`, kept in `seen` so it runs once a key. */
function once<T>(seen: Map<string, Promise<T>>, key: string, read: (key: string) => Promise<T>): Promise<T> {
  const found = seen.get(key) ?? read(key)
  seen.set(key, found)
  return found
}

async function isFolder(path: string): Promise<boolean> {
  try {
    return (await stat(path)).isDirectory()
  } catch {
    return false
  }
}
