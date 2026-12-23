import { randomUUID } from 'node:crypto'
import { appendFile, mkdir, readdir, unlink } from 'node:fs/promises'
import { join } from 'node:path'
import { exportUsageComment, isUsageTicket, usageCommentKey, writeUsageComment, type UsageRecord, type UsageTicket } from '../../cost/usageRecord.js'
import { readIfThere, readWhole, writeWhole, FILE_VERSION } from './folder.js'
import { readLedger } from './ledgerFiles.js'
import { withPostedModel } from './postedModel.js'
import { readTeams, type RecordingTeam } from './teams.js'

// The export queue and the export log (spec #489, "Exporting to tickets"; ADR 0013). Each ticket's lines not yet
// exported are summed, one session's and one month's at a time, into one version 2 usage comment, queued in `queue/`
// (one file per comment, named by its run id's uuid, written whole) to post with its team's recording token. The
// export log beside each month's ledger file (`usage/2026-12.exports.jsonl`, appended to) names each comment's run id
// and the ledger ids it summed, so no line is exported twice, and this copy of the app skips the comment when the
// tracker gives it back, as its lines already count. A line naming no ticket, or a ticket of no team, is never queued.

/** A usage comment waiting to post: its run id, the team whose recording token posts it, its ticket, and its text. */
export interface Queued {
  runId: string
  team: string
  ticket: UsageTicket
  /** The comment, as it is posted. */
  comment: string
  /** When it was queued, a UTC instant. */
  queuedAt: string
  /** Its file in `queue/`. */
  file: string
}

/** One line of a month's export log: a comment's run id and the ledger ids it summed. */
interface Exported {
  runId: string
  ids: string[]
}

/** Why a reader stopped: a file newer than it knows, or one it can't read. */
export type Stopped = { status: 'stopped'; why: 'newer' | 'unreadable'; file: string }

const usageFolder = (folder: string) => join(folder, 'usage')
const queueFolder = (folder: string) => join(folder, 'queue')
const EXPORT_LOG = /^(\d{4}-\d{2})\.exports\.jsonl$/
const QUEUED = /^[0-9a-f-]{36}\.json$/

/** Every month's export log, read: its comments' run ids and the ledger ids they summed; or the newer line that stops it. */
export async function readExportLogs(folder: string): Promise<{ status: 'read'; exported: Exported[] } | Stopped> {
  const exported: Exported[] = []
  for (const name of await namesIn(usageFolder(folder), EXPORT_LOG)) {
    const file = join(usageFolder(folder), name)
    for (const line of ((await readIfThere(file)) ?? '').split('\n')) {
      if (line.trim() === '') continue
      const read = exportedOf(line)
      if (read === 'newer') return { status: 'stopped', why: 'newer', file }
      // a line cut off by a write that never finished counts nowhere: its comment is dropped, and its lines exported afresh
      if (read) exported.push(read)
    }
  }
  return { status: 'read', exported }
}

/**
 * Queues one usage comment for each ticket, session and month among the ledger's lines not yet exported, at `now`:
 * how many it queued; or the file that stops it. Each comment is queued before it is logged, and one no log names is
 * dropped first, its lines queued afresh: a write cut off between the two left it, never posted, as only a comment
 * listed after exporting posts. So no line is posted twice, and none is lost. Runs inside one of the folder's turns.
 */
export async function exportLines(folder: string, now: string): Promise<{ status: 'exported'; queued: number } | Stopped> {
  const teams = await readTeams(folder)
  if (teams.status === 'newer' || teams.status === 'unreadable') return { status: 'stopped', why: teams.status, file: teams.file }
  const ledger = await readLedger(folder)
  if (ledger.newer !== undefined) return { status: 'stopped', why: 'newer', file: ledger.newer }
  const log = await readExportLogs(folder)
  if (log.status === 'stopped') return log
  const queue = await readQueue(folder)
  if (queue.status === 'stopped') return queue
  const logged = new Set(log.exported.map(({ runId }) => runId))
  for (const one of queue.queued) if (!logged.has(one.runId)) await unqueue(folder, one)
  const done = new Set(log.exported.flatMap(({ ids }) => ids))
  const known = teams.status === 'read' ? teams.value : []
  const groups = new Map<string, { team: RecordingTeam; month: string; lines: UsageRecord[] }>()
  for (const line of ledger.records) {
    const id = line['forecaster.record.id']
    const ticket = line['forecaster.ticket']
    const team = ticket && known.find((one) => ownsTicket(one, ticket))
    if (done.has(id) || !team) continue
    done.add(id)
    const month = line.time.slice(0, 7)
    const key = JSON.stringify([month, usageCommentKey(line)])
    const group = groups.get(key) ?? { team, month, lines: [] }
    group.lines.push(line)
    groups.set(key, group)
  }
  let queued = 0
  for (const { team, month, lines } of groups.values()) {
    const uuid = randomUUID()
    const exported = exportUsageComment(lines.map(withPostedModel), uuid)
    if (!exported.ok) continue
    const { comment } = exported
    await writeWhole(join(queueFolder(folder), `${uuid}.json`), {
      runId: comment.runId,
      team: team.id,
      ticket: comment.ticket,
      comment: writeUsageComment(comment),
      queuedAt: now,
    })
    await appendExported(folder, month, { runId: comment.runId, ids: lines.map((line) => line['forecaster.record.id']) })
    queued += 1
  }
  return { status: 'exported', queued }
}

/** The comments waiting, oldest first: by when they were queued, those queued together by their run ids. */
export async function readQueue(folder: string): Promise<{ status: 'read'; queued: Queued[] } | Stopped> {
  const queued: Queued[] = []
  for (const name of await namesIn(queueFolder(folder), QUEUED)) {
    const read = await readWhole(join(queueFolder(folder), name), queuedOf)
    if (read.status === 'newer' || read.status === 'unreadable') return { status: 'stopped', why: read.status, file: read.file }
    if (read.status === 'read') queued.push({ ...read.value, file: name })
  }
  queued.sort((a, b) => a.queuedAt.localeCompare(b.queuedAt) || a.runId.localeCompare(b.runId))
  return { status: 'read', queued }
}

/** Takes `queued` out of the queue: posted, or removed from the page. Whether it was there. */
export async function unqueue(folder: string, { file }: Pick<Queued, 'file'>): Promise<boolean> {
  try {
    await unlink(join(queueFolder(folder), file))
    return true
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return false
    throw error
  }
}

/** Whether `ticket` is one of `team`'s: its connected repo's, or one of its Jira projects'. */
export function ownsTicket(team: RecordingTeam, ticket: UsageTicket): boolean {
  if (ticket.tracker === 'github') return team.tracker === 'github' && ticket.project.toLowerCase() === team.repo.toLowerCase()
  return team.tracker === 'jira' && ticket.site === team.site && team.projects.includes(ticket.project)
}

/** Whether a queued comment is `one`'s to post: queued for it, on a ticket of the repo or project it connects now. */
export const isTeams = ({ team, ticket }: Queued, one: RecordingTeam): boolean => one.id === team && ownsTicket(one, ticket)

async function appendExported(folder: string, month: string, { runId, ids }: Exported): Promise<void> {
  await mkdir(usageFolder(folder), { recursive: true })
  const file = join(usageFolder(folder), `${month}.exports.jsonl`)
  const before = (await readIfThere(file)) ?? ''
  await appendFile(file, `${before === '' || before.endsWith('\n') ? '' : '\n'}${JSON.stringify({ version: FILE_VERSION, runId, ids })}\n`)
}

/** A log line: what it names; `newer` for a version this reader doesn't know; none where it can't be read. */
function exportedOf(line: string): Exported | 'newer' | undefined {
  let fields: unknown
  try {
    fields = JSON.parse(line)
  } catch {
    return undefined
  }
  if (typeof fields !== 'object' || fields === null || Array.isArray(fields)) return undefined
  const { version, runId, ids } = fields as Record<string, unknown>
  if (typeof version === 'number' && Number.isSafeInteger(version) && version > FILE_VERSION) return 'newer'
  if (version !== FILE_VERSION || Object.keys(fields).sort().join() !== 'ids,runId,version') return undefined
  if (typeof runId !== 'string' || !Array.isArray(ids) || !ids.every((id) => typeof id === 'string')) return undefined
  return { runId, ids }
}

function queuedOf(fields: Record<string, unknown>): Omit<Queued, 'file'> | undefined {
  const { runId, team, ticket, comment, queuedAt } = fields
  if (Object.keys(fields).sort().join() !== 'comment,queuedAt,runId,team,ticket,version') return undefined
  if (typeof runId !== 'string' || typeof team !== 'string' || typeof comment !== 'string' || typeof queuedAt !== 'string') return undefined
  if (!isUsageTicket(ticket) || Number.isNaN(Date.parse(queuedAt)) || !comment.includes(runId)) return undefined
  return { runId, team, ticket, comment, queuedAt }
}

async function namesIn(path: string, pattern: RegExp): Promise<string[]> {
  try {
    return (await readdir(path)).filter((name) => pattern.test(name)).sort()
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return []
    throw error
  }
}
