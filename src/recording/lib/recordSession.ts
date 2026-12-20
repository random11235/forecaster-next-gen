import { createHash } from 'node:crypto'
import { readUsageRecord, type UsageRecord, type UsageRecorder } from '../../cost/usageRecord.js'
import { readTranscriptLine, type Turn } from './claudeCodeTranscript.js'
import { readIfThere } from './folder.js'
import { appendToLedger, readLedger } from './ledgerFiles.js'
import { isSessionId, readSession, writeSession } from './sessions.js'
import { readTeams } from './teams.js'
import { originOf, ticketRule, type TicketOf } from './tickets.js'

// Recording a session (ADRs 0009 to 0011, as #596 proposes to amend them): its transcript's lines past the session's
// cursor, read until the first held turn or a cut-off last line, each response written once to the ledger, by its id,
// with its last line's tokens, labelled with the ticket its branch names; then the cursor moved past what was read.

/** A session that ended, as the hook is told of it: its id, its transcript's path, and the checkout it ran in. */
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

/** Records `session`'s responses past its cursor, as `recorder`, at `now`. Runs inside one of the folder's turns. */
export async function recordSession(folder: string, session: SessionEnd, recorder: UsageRecorder, now: string): Promise<Recorded> {
  if (!isSessionId(session.sessionId)) throw new Error('The session id can’t name a file')
  const teams = await readTeams(folder)
  if (teams.status === 'newer' || teams.status === 'unreadable') return { status: 'stopped', why: teams.status, file: teams.file }
  const stored = await readSession(folder, session.sessionId)
  if (stored.status === 'newer' || stored.status === 'unreadable') return { status: 'stopped', why: stored.status, file: stored.file }
  const ledger = await readLedger(folder)
  if (ledger.newer !== undefined) return { status: 'stopped', why: 'newer', file: ledger.newer }

  const known = teams.status === 'read' ? teams.value : []
  const ticketOf = ticketRule(known, known.some((team) => team.tracker === 'github') ? await originOf(session.cwd) : undefined)
  const cursor = stored.status === 'read' ? stored.value : { transcripts: [], lost: 0 }
  const from = cursor.transcripts.find((one) => one.path === session.path)?.lines ?? 0
  const read = readPast(linesOf((await readIfThere(session.path)) ?? ''), from, session.sessionId, (turn) => lineFor(turn, ticketOf, recorder, now))

  const ids = new Set(ledger.records.map((record) => record['forecaster.record.id']))
  const fresh = [...read.responses.values()].filter((record) => !ids.has(record['forecaster.record.id']))
  await appendToLedger(folder, fresh)
  const transcripts = [...cursor.transcripts.filter((one) => one.path !== session.path), { path: session.path, lines: read.to }]
  await writeSession(folder, session.sessionId, { transcripts, lost: cursor.lost + read.lost })
  return { status: 'recorded', written: fresh.length, held: read.held, lost: read.lost }
}

/** A transcript's lines; the empty segment after the last line end is no line. */
const linesOf = (text: string): string[] => (text === '' ? [] : (text.endsWith('\n') ? text.slice(0, -1) : text).split('\n'))

/**
 * The lines from `from` on, read up to the first held turn or a last line that isn't JSON yet: each response's line
 * from its last line read, the line read up to, how many were skipped as lost, and how many assistant turns are held.
 */
function readPast(lines: readonly string[], from: number, sessionId: string, line: (turn: Turn) => UsageRecord | undefined) {
  const responses = new Map<string, UsageRecord>()
  let lost = 0
  let to = from
  for (let i = from; i < lines.length; i += 1) {
    const read = readTranscriptLine(lines[i]!, sessionId)
    if (read.kind === 'notJson' && i === lines.length - 1) break
    if (read.kind === 'notJson') lost += 1
    const record = read.kind === 'turn' ? line(read.turn) : undefined
    if (read.kind === 'held' || (read.kind === 'turn' && record === undefined)) {
      // a response held at any of its lines is held whole: its earlier lines' tokens aren't its own
      const key = read.kind === 'held' ? read.key : read.turn.key
      if (key !== undefined) responses.delete(key)
      return { responses, to, lost, held: lines.slice(i).filter((rest) => ['turn', 'held'].includes(readTranscriptLine(rest, sessionId).kind)).length }
    }
    if (read.kind === 'turn' && record) {
      responses.delete(read.turn.key)
      responses.set(read.turn.key, record)
    }
    to = i + 1
  }
  return { responses, to, lost, held: 0 }
}

/** The ledger line of `turn`; none where the line it makes isn't one, such as an effort its harness doesn't have. */
function lineFor(turn: Turn, ticketOf: TicketOf, recorder: UsageRecorder, now: string): UsageRecord | undefined {
  const ticket = ticketOf(turn.branch)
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
