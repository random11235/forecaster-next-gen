import { createHash } from 'node:crypto'
import { readUsageRecord, type UsageRecord, type UsageRecorder, type UsageTicket } from '../../cost/usageRecord.js'
import { readTranscriptLine, type ModelTokens, type Turn } from './claudeCodeTranscript.js'
import { appendToLedger, readLedger } from './ledgerFiles.js'
import { isSessionId, ownTranscript, readSession, writeSession, type SessionCursor } from './sessions.js'
import { readTeams } from './teams.js'
import { originOf, ticketRule } from './tickets.js'
import { readTranscript, subagentsOf, type Subagent } from './claudeCodeSubagents.js'
import { keptMonths, pastCutoff } from './retention.js'

// Recording a session (ADRs 0009 to 0011, as #596 and #615 amend them): its transcript's lines past the session's
// cursor, read until the first held turn or a cut-off last line, each response written once to the ledger, by its id,
// with its last line's tokens, labelled with the ticket its branch names; then the cursor moved past what was read.

/** A session that ended, as the hook is told of it: its id, its transcript's path, and the checkout it ran in (blank where the sweep finds none). */
export interface SessionEnd {
  sessionId: string
  path: string
  cwd: string
}

/**
 * What a read came to: how many lines it wrote, how many turns it held for a later read and how many lines it skipped
 * as lost, and where there were any, how many of its transcript files couldn't be read, left to a later read; or that a
 * file in the folder stopped it, being newer than this reader knows or unreadable, writing nothing.
 */
export type Recorded =
  { status: 'recorded'; written: number; held: number; lost: number; unread?: number } | { status: 'stopped'; why: 'newer' | 'unreadable'; file: string }

/**
 * Records `session`'s responses past its cursor, as `recorder`, at `now`: what it came to, and the lines it wrote. Runs
 * inside one of the folder's turns. `fallback`, the CI step's alone, is the ticket of a turn whose branches name none.
 */
export async function recordSession(
  folder: string,
  session: SessionEnd,
  recorder: UsageRecorder,
  now: string,
  fallback?: UsageTicket,
): Promise<{ recorded: Recorded; fresh: readonly UsageRecord[] }> {
  const read = await readSessionPast(folder, session, recorder, now, fallback)
  if (read.status === 'stopped') return { recorded: read, fresh: [] }
  await appendToLedger(folder, read.fresh)
  await writeSession(folder, session.sessionId, read.cursor)
  const { fresh, held, lost, unread } = read
  return { recorded: { status: 'recorded', written: fresh.length, held, lost, ...(unread > 0 && { unread }) }, fresh }
}

/** What recording `session` would write: its lines not yet in the ledger, and its cursor moved past what was read; or what stops it. */
export type SessionPast =
  { status: 'read'; fresh: UsageRecord[]; cursor: SessionCursor; held: number; lost: number; unread: number } | Extract<Recorded, { status: 'stopped' }>

/**
 * Reads `session`'s responses past its cursor, as `recorder` would record them at `now`, writing nothing. A turn's
 * ticket is the first its worktree's branch, then its own branch names (ADR 0010), else `fallback`: the CI step's, which
 * its `issue` input, else `GITHUB_HEAD_REF`, names on the job's repo.
 */
export async function readSessionPast(folder: string, session: SessionEnd, recorder: UsageRecorder, now: string, fallback?: UsageTicket): Promise<SessionPast> {
  if (!isSessionId(session.sessionId)) throw new Error('The session id can’t name a file')
  const teams = await readTeams(folder)
  if (teams.status === 'newer' || teams.status === 'unreadable') return { status: 'stopped', why: teams.status, file: teams.file }
  const stored = await readSession(folder, session.sessionId)
  if (stored.status === 'newer' || stored.status === 'unreadable') return { status: 'stopped', why: stored.status, file: stored.file }
  const ledger = await readLedger(folder)
  if (ledger.newer !== undefined) return { status: 'stopped', why: 'newer', file: ledger.newer }
  const kept = await keptMonths(folder)
  if (kept.status === 'stopped') return kept

  const known = teams.status === 'read' ? teams.value : []
  const ticketOf = ticketRule(known, known.some((team) => team.tracker === 'github') ? await originOf(folder, session.cwd) : undefined)
  const cursor = stored.status === 'read' ? stored.value : { transcripts: [], lost: 0 }
  const ids = new Set(ledger.records.map((record) => record['forecaster.record.id']))
  const fresh: UsageRecord[] = []
  const { files, unread } = await readFilesPast(session.path, cursor, session.sessionId, (branch) => (turn) => {
    const ticket = (branch === undefined ? undefined : ticketOf(branch)) ?? ticketOf(turn.branch) ?? fallback
    return lineFor(turn, ticket, recorder, now)
  })
  const transcripts = cursor.transcripts.filter((one) => !files.some((file) => file.path === one.path))
  let held = 0
  let lost = 0
  for (const { path, read } of files) {
    for (const record of read.records) {
      // a response from a month the ledger no longer keeps isn't recorded again: its cursor moves past it all the same
      if (ids.has(record['forecaster.record.id']) || pastCutoff(record.time.slice(0, 7), now, kept.months)) continue
      ids.add(record['forecaster.record.id'])
      fresh.push(record)
    }
    transcripts.push({ path, lines: read.to })
    held += read.held?.turns ?? 0
    lost += read.lost
  }
  return { status: 'read', fresh, cursor: { transcripts, lost: cursor.lost + lost }, held, lost, unread }
}

/**
 * The session's transcript at `path` and its subagents', each read past its cursor, as `lineOf` makes a turn's line
 * given the branch of the worktree the subagent ran in: none for the session's own, or a subagent naming no worktree.
 * A subagent whose meta file can't say its worktree's branch holds every turn past its cursor. A file that can't be
 * read is only counted, its cursor left for a later read.
 */
async function readFilesPast(
  path: string,
  cursor: SessionCursor,
  sessionId: string,
  lineOf: (worktreeBranch: string | undefined) => (turn: Turn) => UsageRecord[] | undefined,
): Promise<{ files: { path: string; read: FileRead }[]; unread: number }> {
  const transcripts: Subagent[] = [{ path, worktree: { branch: undefined } }, ...(await subagentsOf(path))]
  const read: { path: string; read: FileRead }[] = []
  let unread = 0
  for (const { path: file, worktree } of transcripts) {
    const from = cursor.transcripts.find((one) => one.path === file)?.lines ?? 0
    const text = await readTranscript(file)
    if (text === undefined) {
      unread += 1
      continue
    }
    const lines = linesOf(text)
    read.push({
      path: file,
      read:
        worktree === 'held'
          ? { records: [], to: from, lost: 0, held: heldPast(lines, from, sessionId) }
          : readPast(lines, from, sessionId, lineOf(worktree.branch)),
    })
  }
  return { files: read, unread }
}

/** What reading one transcript file past its cursor came to: the lines it gives, the line it read up to, the lines lost, and the turns held. */
interface FileRead {
  records: UsageRecord[]
  to: number
  lost: number
  held: HeldTurns | undefined
}

/** Responses held for a later read, and the Claude Code version that wrote the turn their read stopped at, where it names one. */
export interface HeldTurns {
  version?: string
  turns: number
}

/** A transcript's lines; the empty segment after the last line end is no line. */
export const linesOf = (text: string): string[] => (text === '' ? [] : (text.endsWith('\n') ? text.slice(0, -1) : text).split('\n'))

/**
 * The lines from `from` on, read up to the first held turn or a last line that isn't JSON yet: each response's line
 * from its last line read, the line read up to, how many were skipped as lost, and how many assistant lines are held.
 * A read that stops partway leaves to a later read, whole, the response it stopped in; and at a cut-off last line the
 * response it read last too, which that line may go on: read now, its later line, with more output, would be skipped
 * by its id.
 */
function readPast(lines: readonly string[], from: number, sessionId: string, line: (turn: Turn) => UsageRecord[] | undefined): FileRead {
  const responses = new Map<string, { records: UsageRecord[]; first: number }>()
  const lost: number[] = []
  let latest: string | undefined
  for (let i = from; i < lines.length; i += 1) {
    const read = readTranscriptLine(lines[i]!, sessionId)
    const records = read.kind === 'turn' ? line(read.turn) : undefined
    const cutOff = read.kind === 'notJson' && i === lines.length - 1
    if (cutOff || read.kind === 'held' || (read.kind === 'turn' && records === undefined)) {
      let to = i
      for (const key of [cutOff ? latest : undefined, read.kind === 'held' ? read.key : read.kind === 'turn' ? read.turn.key : undefined]) {
        const open = key === undefined ? undefined : responses.get(key)
        if (key === undefined || open === undefined) continue
        to = Math.min(to, open.first)
        responses.delete(key)
      }
      return { records: recordsOf(responses), to, lost: lost.filter((at) => at < to).length, held: cutOff ? undefined : heldPast(lines, i, sessionId) }
    }
    if (read.kind === 'notJson') lost.push(i)
    if (read.kind === 'turn' && records) {
      const first = responses.get(read.turn.key)?.first ?? i
      responses.delete(read.turn.key)
      responses.set(read.turn.key, { records, first })
      latest = read.turn.key
    }
  }
  return { records: recordsOf(responses), to: lines.length, lost: lost.length, held: undefined }
}

/**
 * The responses from `from` on, all held for a later read, each once however many lines it spans, by the Claude Code
 * version of the first, the turn the read stopped at; none where no response is held.
 */
function heldPast(lines: readonly string[], from: number, sessionId: string): HeldTurns | undefined {
  const keys = new Set<string>()
  let turns = 0
  let first: { version: string | undefined } | undefined
  for (const rest of lines.slice(from)) {
    const read = readTranscriptLine(rest, sessionId)
    if (read.kind !== 'turn' && read.kind !== 'held') continue
    const key = read.kind === 'turn' ? read.turn.key : read.key
    first ??= { version: read.kind === 'turn' ? read.turn.harnessVersion : read.version }
    if (key !== undefined && keys.has(key)) continue
    if (key !== undefined) keys.add(key)
    turns += 1
  }
  return first && { ...(first.version !== undefined && { version: first.version }), turns }
}

/**
 * The turns held past a session's cursor, as its next read would hold them, in each of its transcript files still on
 * disk, the session's own and its subagents', writing nothing.
 */
export async function heldPastCursor(sessionId: string, cursor: SessionCursor, now: string): Promise<HeldTurns[]> {
  const own = ownTranscript(cursor)
  if (own === undefined) return []
  // the ticket a turn names doesn't hold it, so none is read
  const { files } = await readFilesPast(own, cursor, sessionId, () => (turn) => lineFor(turn, undefined, 'hook', now))
  return files.flatMap(({ read }) => (read.held ? [read.held] : []))
}

const recordsOf = (responses: Map<string, { records: UsageRecord[] }>): UsageRecord[] => [...responses.values()].flatMap((one) => one.records)

/**
 * The ledger lines of `turn`, one per model it ran on; none where a line it makes isn't one, such as an effort its
 * harness doesn't have.
 */
function lineFor(turn: Turn, ticket: UsageTicket | undefined, recorder: UsageRecorder, now: string): UsageRecord[] | undefined {
  const records: UsageRecord[] = []
  for (const share of turn.models) {
    const record = modelLine(turn, share, ticket, recorder, now)
    if (record === undefined) return undefined
    records.push(record)
  }
  return records
}

/** The ledger line of one model's share of `turn`; none where it isn't a readable usage record. */
function modelLine(
  turn: Turn,
  { key, model, tokens }: ModelTokens,
  ticket: UsageTicket | undefined,
  recorder: UsageRecorder,
  now: string,
): UsageRecord | undefined {
  const { input, cacheRead, cacheWrite, output } = tokens
  const record = {
    'forecaster.record.version': 1,
    'forecaster.record.id': `claudeCode:${createHash('sha256').update(key).digest('hex')}`,
    'forecaster.record.kind': 'response',
    'forecaster.recorder': recorder,
    time: turn.time,
    'forecaster.recorded_at': now,
    'forecaster.harness.name': 'claudeCode',
    'forecaster.harness.version': turn.harnessVersion,
    'gen_ai.provider.name': 'anthropic',
    'gen_ai.response.model': model,
    'gen_ai.request.reasoning.level': turn.effort,
    'gen_ai.conversation.id': turn.sessionId,
    'gen_ai.usage.input_tokens': input + cacheRead + cacheWrite,
    'gen_ai.usage.cache_read.input_tokens': cacheRead,
    'gen_ai.usage.cache_write.input_tokens': cacheWrite,
    'gen_ai.usage.output_tokens': output,
    ...(ticket ? { 'forecaster.ticket': ticket } : {}),
  }
  const read = readUsageRecord(JSON.stringify(record))
  return read.status === 'read' ? read.record : undefined
}
