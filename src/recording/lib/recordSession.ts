import { createHash } from 'node:crypto'
import { readUsageRecord, type UsageRecord, type UsageRecorder, type UsageTicket } from '../../cost/usageRecord.js'
import { readTranscriptLine, type Turn } from './claudeCodeTranscript.js'
import { readIfThere } from './folder.js'
import { appendToLedger, readLedger } from './ledgerFiles.js'
import { isSessionId, readSession, writeSession, type SessionCursor } from './sessions.js'
import { readTeams } from './teams.js'
import { originOf, ticketRule } from './tickets.js'
import { isSubagentTranscript, subagentsOf, type Subagent } from './claudeCodeSubagents.js'
import { keptMonths, pastCutoff } from './retention.js'

// Recording a session (ADRs 0009 to 0011, as #596 proposes to amend them): its transcript's lines past the session's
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
 * as lost; or that a file in the folder stopped it, being newer than this reader knows or unreadable, writing nothing.
 */
export type Recorded = { status: 'recorded'; written: number; held: number; lost: number } | { status: 'stopped'; why: 'newer' | 'unreadable'; file: string }

/**
 * Records `session`'s responses past its cursor, as `recorder`, at `now`: what it came to, and the lines it wrote. Runs
 * inside one of the folder's turns.
 */
export async function recordSession(
  folder: string,
  session: SessionEnd,
  recorder: UsageRecorder,
  now: string,
): Promise<{ recorded: Recorded; fresh: readonly UsageRecord[] }> {
  const read = await readSessionPast(folder, session, recorder, now)
  if (read.status === 'stopped') return { recorded: read, fresh: [] }
  await appendToLedger(folder, read.fresh)
  await writeSession(folder, session.sessionId, read.cursor)
  return { recorded: { status: 'recorded', written: read.fresh.length, held: read.held, lost: read.lost }, fresh: read.fresh }
}

/** What recording `session` would write: its lines not yet in the ledger, and its cursor moved past what was read; or what stops it. */
export type SessionPast = { status: 'read'; fresh: UsageRecord[]; cursor: SessionCursor; held: number; lost: number } | Extract<Recorded, { status: 'stopped' }>

/** Reads `session`'s responses past its cursor, as `recorder` would record them at `now`, writing nothing. */
export async function readSessionPast(folder: string, session: SessionEnd, recorder: UsageRecorder, now: string): Promise<SessionPast> {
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
  const ticketOf = ticketRule(known, known.some((team) => team.tracker === 'github') && session.cwd !== '' ? await originOf(session.cwd) : undefined)
  const cursor = stored.status === 'read' ? stored.value : { transcripts: [], lost: 0 }
  const files: Subagent[] = [{ path: session.path, worktree: { branch: undefined } }, ...(await subagentsOf(session.path))]
  const ids = new Set(ledger.records.map((record) => record['forecaster.record.id']))
  const fresh: UsageRecord[] = []
  const transcripts = cursor.transcripts.filter((one) => !files.some((file) => file.path === one.path))
  let held = 0
  let lost = 0
  for (const { path, worktree } of files) {
    const from = cursor.transcripts.find((one) => one.path === path)?.lines ?? 0
    const lines = linesOf((await readIfThere(path)) ?? '')
    const ticketFor = (turn: Turn) => (worktree === 'held' || worktree.branch === undefined ? undefined : ticketOf(worktree.branch)) ?? ticketOf(turn.branch)
    const read =
      worktree === 'held'
        ? { records: [], to: from, lost: 0, held: heldPast(lines, from, session.sessionId) }
        : readPast(lines, from, session.sessionId, (turn) => lineFor(turn, ticketFor(turn), recorder, now))
    for (const record of read.records) {
      // a response from a month the ledger no longer keeps isn't recorded again: its cursor moves past it all the same
      if (ids.has(record['forecaster.record.id']) || pastCutoff(record.time.slice(0, 7), now, kept.months)) continue
      ids.add(record['forecaster.record.id'])
      fresh.push(record)
    }
    transcripts.push({ path, lines: read.to })
    held += read.held.length
    lost += read.lost
  }
  return { status: 'read', fresh, cursor: { transcripts, lost: cursor.lost + lost }, held, lost }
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
function readPast(lines: readonly string[], from: number, sessionId: string, line: (turn: Turn) => UsageRecord | undefined) {
  const responses = new Map<string, { record: UsageRecord; first: number }>()
  const lost: number[] = []
  let latest: string | undefined
  for (let i = from; i < lines.length; i += 1) {
    const read = readTranscriptLine(lines[i]!, sessionId)
    const record = read.kind === 'turn' ? line(read.turn) : undefined
    const cutOff = read.kind === 'notJson' && i === lines.length - 1
    if (cutOff || read.kind === 'held' || (read.kind === 'turn' && record === undefined)) {
      let to = i
      for (const key of [cutOff ? latest : undefined, read.kind === 'held' ? read.key : read.kind === 'turn' ? read.turn.key : undefined]) {
        const open = key === undefined ? undefined : responses.get(key)
        if (key === undefined || open === undefined) continue
        to = Math.min(to, open.first)
        responses.delete(key)
      }
      return { records: recordsOf(responses), to, lost: lost.filter((at) => at < to).length, held: cutOff ? [] : heldPast(lines, i, sessionId) }
    }
    if (read.kind === 'notJson') lost.push(i)
    if (read.kind === 'turn' && record) {
      const first = responses.get(read.turn.key)?.first ?? i
      responses.delete(read.turn.key)
      responses.set(read.turn.key, { record, first })
      latest = read.turn.key
    }
  }
  return { records: recordsOf(responses), to: lines.length, lost: lost.length, held: [] }
}

/** The lines from `from` on that are a response's, all held for a later read: each by the Claude Code version that wrote it, where it names one. */
function heldPast(lines: readonly string[], from: number, sessionId: string): (string | undefined)[] {
  return lines.slice(from).flatMap((rest) => {
    const read = readTranscriptLine(rest, sessionId)
    return read.kind === 'turn' ? [read.turn.harnessVersion] : read.kind === 'held' ? [read.version] : []
  })
}

/**
 * The turns held past a session's cursor, as its next read would hold them: each by the Claude Code version that wrote
 * it, where it names one. Read from the transcripts the cursor names that are still on disk, the session's own and its
 * subagents', writing nothing; a subagent's transcript the cursor doesn't name yet waits for a read, held by none.
 */
export async function heldPastCursor(sessionId: string, cursor: SessionCursor, now: string): Promise<(string | undefined)[]> {
  const own = cursor.transcripts.find(({ path }) => !isSubagentTranscript(path))
  if (own === undefined) return []
  const files: Subagent[] = [{ path: own.path, worktree: { branch: undefined } }, ...(await subagentsOf(own.path))]
  const held: (string | undefined)[] = []
  for (const { path, worktree } of files) {
    const from = cursor.transcripts.find((one) => one.path === path)?.lines
    if (from === undefined) continue
    const lines = linesOf((await readIfThere(path)) ?? '')
    // the ticket a turn names doesn't hold it, so none is read
    held.push(
      ...(worktree === 'held' ? heldPast(lines, from, sessionId) : readPast(lines, from, sessionId, (turn) => lineFor(turn, undefined, 'hook', now)).held),
    )
  }
  return held
}

const recordsOf = (responses: Map<string, { record: UsageRecord }>): UsageRecord[] => [...responses.values()].map((one) => one.record)

/** The ledger line of `turn`; none where the line it makes isn't one, such as an effort its harness doesn't have. */
function lineFor(turn: Turn, ticket: UsageTicket | undefined, recorder: UsageRecorder, now: string): UsageRecord | undefined {
  const { input, cacheRead, cacheWrite, output } = turn.tokens
  const record = {
    'forecaster.record.version': 1,
    'forecaster.record.id': `claudeCode:${createHash('sha256').update(turn.key).digest('hex')}`,
    'forecaster.record.kind': 'response',
    'forecaster.recorder': recorder,
    time: turn.time,
    'forecaster.recorded_at': now,
    'forecaster.harness.name': 'claudeCode',
    'forecaster.harness.version': turn.harnessVersion,
    'gen_ai.provider.name': 'anthropic',
    'gen_ai.response.model': turn.model,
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
