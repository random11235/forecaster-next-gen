import { constants } from 'node:fs'
import { access, readdir, stat } from 'node:fs/promises'
import { basename, join } from 'node:path'
import type { UsageRecord, UsageRecorder, UsageTicket } from '../../cost/usageRecord.js'
import { readTranscript, subagentPaths, subagentsOf } from './claudeCodeSubagents.js'
import { inTurn } from './folder.js'
import { linesOf, readSessionPast, recordSession, type Recorded, type SessionEnd } from './recordSession.js'
import { isSessionId, readSession } from './sessions.js'

// Past sessions (spec #489, "Past sessions" and "The app"; #604): the sessions Claude Code still keeps in its
// `projects/` folder, one folder per project and a transcript per session, named by its id, with any subagents'
// transcripts in a folder beside it. Each one with lines past its cursor is counted before recording is turned on, and
// swept into the ledger under the hook's rules, oldest session first, each in one of the folder's turns, so a hook
// ending a session meanwhile takes its own turn between them.

/** What turning recording on would record: sessions, the tickets they name, those naming none, and the oldest response's time. */
export type PastSessions =
  { status: 'counted'; sessions: number; tickets: number; noTicket: number; oldest?: string } | Extract<Recorded, { status: 'stopped' }>

/**
 * What a sweep recorded: how many sessions it wrote lines of, and how many lines; and where there were any, how many
 * transcripts and folders of them it couldn't read, left to the next sweep.
 */
export type Swept = { status: 'swept'; sessions: number; written: number; unread?: number } | Extract<Recorded, { status: 'stopped' }>

type Clocked = { folder: string; now: () => string }

/** Counts the sessions in `projects` past their cursors, as recording them would, writing nothing. */
export async function countPastSessions({ folder, now }: Clocked, projects: string): Promise<PastSessions> {
  const seen = new Set<string>()
  const tickets = new Set<string>()
  let sessions = 0
  let noTicket = 0
  let oldest: string | undefined
  for (const session of (await waiting(folder, projects)).sessions) {
    const done = await inTurn(folder, now, () => readSessionPast(folder, session, 'sweep', now()))
    if (!done) continue
    if (done.done.status === 'stopped') return done.done
    // a fork's copies carry its source's responses: each counts once, in whichever session is read first
    const fresh = done.done.fresh.filter((line) => !seen.has(line['forecaster.record.id']))
    if (fresh.length === 0) continue
    for (const line of fresh) seen.add(line['forecaster.record.id'])
    const named = fresh.flatMap((line) => (line['forecaster.ticket'] ? [JSON.stringify(line['forecaster.ticket'])] : []))
    for (const ticket of named) tickets.add(ticket)
    sessions += 1
    if (named.length === 0) noTicket += 1
    const first = earliest(fresh)
    if (oldest === undefined || first < oldest) oldest = first
  }
  return { status: 'counted', sessions, tickets: tickets.size, noTicket, ...(oldest !== undefined && { oldest }) }
}

/**
 * Records every session in `projects` past its cursor, oldest first, as the sweep, or as `recorder` with `fallback`
 * (the CI step, ADR 0010). A session whose turn never comes is left to the next sweep.
 */
export async function sweepPastSessions(
  { folder, now }: Clocked,
  projects: string,
  { recorder = 'sweep', fallback }: { recorder?: UsageRecorder; fallback?: UsageTicket } = {},
): Promise<Swept> {
  let sessions = 0
  let written = 0
  const past = await waiting(folder, projects)
  let { unread } = past
  for (const session of past.sessions) {
    const done = await inTurn(folder, now, async () => (await recordSession(folder, session, recorder, now(), fallback)).recorded)
    if (!done) continue
    if (done.done.status === 'stopped') return done.done
    if (done.done.written > 0) sessions += 1
    written += done.done.written
    unread += done.done.unread ?? 0
  }
  return { status: 'swept', sessions, written, ...(unread > 0 && { unread }) }
}

const earliest = (lines: readonly UsageRecord[]): string => new Date(Math.min(...lines.map((line) => Date.parse(line.time)))).toISOString()

/**
 * The sessions in `projects` with lines past their cursors in any of their transcripts, oldest first: by the first time
 * a line of the transcript names. Each is given the `cwd` its lines name, the checkout whose `origin` its branch rule
 * reads, or none. A transcript or project folder that can't be read is only counted, and never stops the others.
 */
async function waiting(folder: string, projects: string): Promise<{ sessions: SessionEnd[]; unread: number }> {
  const found: (SessionEnd & { first: string })[] = []
  let unread = 0
  for (const project of await names(projects)) {
    const inProject = await names(join(projects, project)).catch(() => undefined)
    if (inProject === undefined) unread += 1
    for (const name of inProject ?? []) {
      const sessionId = basename(name, '.jsonl')
      if (!name.endsWith('.jsonl') || !isSessionId(sessionId)) continue
      const path = join(projects, project, name)
      const text = await readTranscript(path)
      if (text === undefined) unread += 1
      if (text === undefined || !(await hasLinesPast(folder, sessionId, path, text))) continue
      const { cwd, first } = startOf(text)
      found.push({ sessionId, path, cwd, first })
    }
  }
  found.sort((a, b) => a.first.localeCompare(b.first) || a.path.localeCompare(b.path))
  return { sessions: found.map(({ sessionId, path, cwd }) => ({ sessionId, path, cwd })), unread }
}

/**
 * How many of the sessions in `projects` have a transcript, their own or a subagent's, that is there but can't be read,
 * with each folder of them that can't be listed. It opens no transcript, so a page can ask each time it is shown.
 */
export async function unreadSessions(projects: string): Promise<number> {
  const found = await names(projects).catch(() => undefined)
  if (found === undefined) return 1
  let unread = 0
  for (const project of found) {
    const inProject = await names(join(projects, project)).catch(() => undefined)
    if (inProject === undefined) unread += 1
    for (const name of inProject ?? []) {
      if (!name.endsWith('.jsonl') || !isSessionId(basename(name, '.jsonl'))) continue
      const path = join(projects, project, name)
      const transcripts = [path, ...(await subagentPaths(path))]
      if ((await Promise.all(transcripts.map(unreadable))).includes(true)) unread += 1
    }
  }
  return unread
}

/** Whether `path` is there but isn't a file this user can read. */
async function unreadable(path: string): Promise<boolean> {
  try {
    await access(path, constants.R_OK)
    return !(await stat(path)).isFile()
  } catch (error) {
    return (error as NodeJS.ErrnoException).code !== 'ENOENT'
  }
}

/** Whether any of the session's transcripts has more lines than its cursor read, or can't be read; a cursor that can't be read is left to the read to say. */
async function hasLinesPast(folder: string, sessionId: string, path: string, text: string): Promise<boolean> {
  const stored = await readSession(folder, sessionId)
  if (stored.status !== 'read') return true
  const read = (file: string) => stored.value.transcripts.find((one) => one.path === file)?.lines ?? 0
  if (linesOf(text).length > read(path)) return true
  for (const subagent of await subagentsOf(path)) {
    const lines = await readTranscript(subagent.path)
    if (lines === undefined || linesOf(lines).length > read(subagent.path)) return true
  }
  return false
}

/** The `cwd` and `timestamp` the transcript's first lines name, each read alone, and never anything else of a line; blank where none does. */
export function startOf(text: string): { cwd: string; first: string } {
  let cwd = ''
  let first = ''
  for (const line of text.split('\n')) {
    let entry: unknown
    try {
      entry = JSON.parse(line)
    } catch {
      continue
    }
    if (typeof entry !== 'object' || entry === null) continue
    const { cwd: at, timestamp } = entry as Record<string, unknown>
    if (cwd === '' && typeof at === 'string') cwd = at
    if (first === '' && typeof timestamp === 'string') first = timestamp
    if (cwd !== '' && first !== '') break
  }
  return { cwd, first }
}

/** The names in `folder`, sorted; none where it isn't there or isn't a folder. */
async function names(folder: string): Promise<string[]> {
  try {
    return (await readdir(folder)).sort()
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code
    if (code === 'ENOENT' || code === 'ENOTDIR') return []
    throw error
  }
}
