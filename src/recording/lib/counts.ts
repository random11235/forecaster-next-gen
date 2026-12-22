import { readdir, stat } from 'node:fs/promises'
import { basename, dirname, join } from 'node:path'
import { readIfThere } from './folder.js'
import { readLedger } from './ledgerFiles.js'
import { startOf, unreadSessions } from './pastSessions.js'
import { heldPastCursor, type HeldTurns, type Recorded } from './recordSession.js'
import { ownTranscript, readSession, sessionIds, type SessionCursor } from './sessions.js'
import { readTeams, type RecordingTeam } from './teams.js'
import { checkoutOf, connectsRepo, originOf } from './tickets.js'
import { newerIn } from './versions.js'

// What the page counts (spec #489, story 36; #608). What wasn't recorded: the responses held past each session's
// cursor, by the Claude Code version of the turn each read stopped at, and the lines skipped as lost, both read from
// the sessions whose files the folder keeps, which go once their transcripts do; and the sessions Claude Code keeps
// whose transcripts can't be read. Apart from those, the ledger's lines
// naming no ticket, recorded and kept on this computer, never posted; among them, those from a checkout whose `origin`
// no GitHub team connects, as the checkout's `origin` is now. A line whose session's transcript is gone or can't
// be opened, or whose checkout is gone (but a worktree of Claude Code's own), can't say its repo, and is counted with no ticket alone.

export type { HeldTurns }

/** What wasn't recorded, and the lines recorded with no ticket. */
export interface Counted {
  status: 'counted'
  /** By version, the most turns first; a version named before none. */
  held: HeldTurns[]
  lost: number
  /** Where there are any: the sessions in the projects folder given whose transcripts, or folders, can't be read. */
  unread?: number
  noTicket: { lines: number; unconnected: number }
}

/** What recording counts; or the file that stops every reader. */
export type Counts = Counted | Extract<Recorded, { status: 'stopped' }>

/**
 * What counting keeps between calls on one folder, so a page shown again reads only what changed: each session's held
 * turns, by its cursor and its transcript files' sizes and times, and the checkout each transcript names.
 */
export interface CountsKept {
  held: Map<string, { signature: string; held: HeldTurns[] }>
  cwd: Map<string, string>
}

export const countsKept = (): CountsKept => ({ held: new Map(), cwd: new Map() })

/** Counts what wasn't recorded, and in `projects`, where given, not read, and the ledger's lines naming no ticket, at `now`, writing nothing. */
export async function countRecording(folder: string, now: string, kept: CountsKept, projects?: string): Promise<Counts> {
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
    for (const { version, turns } of await heldIn(kept, sessionId, cursor, now)) byVersion.set(version, (byVersion.get(version) ?? 0) + turns)
  }
  const held = [...byVersion].map(([version, turns]) => ({ ...(version !== undefined && { version }), turns })).sort(byTurnsThenVersion)

  const noTicket = (await readLedger(folder)).records.filter((line) => line['forecaster.ticket'] === undefined)
  const connected = connectedBySession(folder, teams.status === 'read' ? teams.value : [], cursors, kept)
  let unconnected = 0
  for (const line of noTicket) if ((await connected(line['gen_ai.conversation.id'])) === false) unconnected += 1
  const unread = projects === undefined ? 0 : await unreadSessions(projects)
  return { status: 'counted', held, lost, ...(unread > 0 && { unread }), noTicket: { lines: noTicket.length, unconnected } }
}

/** The most turns first, then by version, a version naming none last. */
function byTurnsThenVersion(a: HeldTurns, b: HeldTurns): number {
  if (a.turns !== b.turns) return b.turns - a.turns
  if (a.version === undefined || b.version === undefined) return a.version === undefined ? (b.version === undefined ? 0 : 1) : -1
  return a.version.localeCompare(b.version)
}

/** The session's held turns, read again only where its cursor or one of its transcript files changed since they were last read. */
async function heldIn(kept: CountsKept, sessionId: string, cursor: SessionCursor, now: string): Promise<HeldTurns[]> {
  const own = ownTranscript(cursor)
  const signature = JSON.stringify([cursor, own === undefined ? [] : await filesSignature(own)])
  const before = kept.held.get(sessionId)
  if (before?.signature === signature) return before.held
  const held = await heldPastCursor(sessionId, cursor, now)
  kept.held.set(sessionId, { signature, held })
  return held
}

/** Each file a session's read reads, its transcript and its subagents' transcripts and meta files, by size and time. */
async function filesSignature(transcript: string): Promise<string[]> {
  const subagents = join(dirname(transcript), basename(transcript, '.jsonl'), 'subagents')
  const names = await readdir(subagents).catch(() => [])
  const files = [transcript, ...names.sort().map((name) => join(subagents, name))]
  return Promise.all(
    files.map(async (file) => {
      const at = await stat(file).catch(() => undefined)
      return `${file}:${at ? `${at.size}:${at.mtimeMs}` : 'none'}`
    }),
  )
}

/**
 * Whether a session's checkout is a GitHub team's connected repo, by the first `cwd` its own transcript names; none
 * where that can't be told. Each session and checkout read once a call; the `cwd` a transcript names, once.
 */
function connectedBySession(folder: string, teams: readonly RecordingTeam[], cursors: ReadonlyMap<string, SessionCursor>, kept: CountsKept) {
  const sessions = new Map<string, Promise<boolean | undefined>>()
  const checkouts = new Map<string, Promise<boolean | undefined>>()
  const ofCheckout = async (cwd: string): Promise<boolean | undefined> => {
    if ((await checkoutOf(cwd)) === undefined) return undefined
    return connectsRepo(teams, await originOf(folder, cwd))
  }
  const ofSession = async (sessionId: string): Promise<boolean | undefined> => {
    const cursor = cursors.get(sessionId)
    const own = cursor && ownTranscript(cursor)
    const cwd = own === undefined ? '' : await cwdOf(kept, own)
    return cwd === '' ? undefined : once(checkouts, cwd, ofCheckout)
  }
  return (sessionId: string): Promise<boolean | undefined> => once(sessions, sessionId, ofSession)
}

/** The first `cwd` the transcript names, kept once read; blank where it names none, is gone or can't be opened. */
async function cwdOf(kept: CountsKept, transcript: string): Promise<string> {
  const known = kept.cwd.get(transcript)
  if (known !== undefined) return known
  const text = await readIfThere(transcript).catch(() => undefined)
  if (text === undefined) return ''
  const { cwd } = startOf(text)
  kept.cwd.set(transcript, cwd)
  return cwd
}

/** `read(key)`, kept in `seen` so it runs once a key. */
function once<T>(seen: Map<string, Promise<T>>, key: string, read: (key: string) => Promise<T>): Promise<T> {
  const found = seen.get(key) ?? read(key)
  seen.set(key, found)
  return found
}
