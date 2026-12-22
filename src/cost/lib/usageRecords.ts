import type { CostContext, MarkedTicket, MarkedTicketsRead, RecordsShown, TicketLink, UnmatchedSetup } from '../../forecast/costingPort.js'
import type { CostStorage, StoredAgentSetup, StoredRecordedTicket, StoredUsageRecords, UsageComment } from '../costStorage.js'
import { ledgerUsage, type LedgerUsage } from './ledgerUsage.js'
import { isTicketAt } from './usageComment.js'
import { readUsageComment, USAGE_COMMENT_MARKER_V1, USAGE_COMMENT_MARKER_V2 } from '../usageRecord.js'
import { HARNESSES } from './harnesses.js'
import { countedOnce, mainModel } from './countedComments.js'
import { mixedTickets, recordMatches, unspreadUsage } from './measuredUsage.js'

// Usage comments read from the tracker (spec #451, "Reading records"; spec #489, "Run ids and reading records"):
// through the context's reader, under both markers cost/ names, so the command-line recorder's comments and those
// exported from a ledger both count; each marked comment parsed strictly, keeping only the record's fields, never its text or author, so
// records from any commenter count. What they come to on Agent setups: when read, those matching no setup, and those
// that couldn't be read, with their tickets.

/** Why a read of records failed, as Agent setups says it after "The read on 6 Dec 2026 failed: ". */
const FAILED: Record<Extract<MarkedTicketsRead, { ok: false }>['failure'], string> = {
  unavailable: 'the tracker can’t be reached just now, or is limiting requests',
  unauthorised: 'the tracker refused the token',
  notFound: 'the tracker can’t find the connection’s repo or project',
  invalidQuery: 'the tracker refused the search',
  outOfScope: 'the tracker refused the search',
  keychainFailed: 'this computer’s keychain couldn’t give the token',
  notConnected: 'no tracker is connected',
  notRead: 'records can’t be read from this tracker yet',
}

/**
 * Reads the team's usage records through the context's reader, at `now`, replacing those last read; a failed read
 * keeps them, saying why. Nothing without a reader, as in the browser build.
 */
export async function readRecords(storage: CostStorage, context: CostContext, now: string): Promise<void> {
  const { teamId, readMarked } = context
  if (!readMarked) return
  const reads: { marker: string; tickets: readonly MarkedTicket[] }[] = []
  for (const marker of MARKERS) {
    const read = await readMarked(marker)
    if (!read.ok) {
      const kept = storage.usageRecords(teamId) ?? { readAt: undefined, tickets: [] }
      storage.saveUsageRecords(teamId, { ...kept, failed: { at: now, reason: FAILED[read.failure] } })
      return
    }
    reads.push({ marker, tickets: read.tickets })
  }
  const read = merged(reads)
  const before = storage.usageRecords(teamId)?.tickets ?? []
  const byRef = await ledgerTickets(context, read, before)
  // counted once as read, while the tickets' parents are known: a run on a leaf and its parent is kept on the leaf
  const tickets = countedOnce(read.map((ticket) => ({ ...recordedTicket(ticket), parentId: ticket.parentId })))
  const failed = byRef.failure === undefined ? undefined : { at: now, reason: FAILED[byRef.failure] }
  storage.saveUsageRecords(teamId, { readAt: now, tickets: [...tickets.map(({ parentId: _, ...ticket }) => ticket), ...byRef.tickets], failed })
}

const MARKERS = [USAGE_COMMENT_MARKER_V1, USAGE_COMMENT_MARKER_V2] as const

/**
 * The finished tickets, and the parents finished or not, this computer's ledger names that the marked read didn't give,
 * read by ref and kept with no comments, a parent with its leaves (ADR 0012), so a ticket whose only usage is in the
 * ledger counts (#604); none without a ledger or a read by ref. An open leaf counts once it finishes and is read again. A read by ref that fails keeps those it read `before`, saying
 * why, and never the marked read's tickets from being kept.
 */
async function ledgerTickets(
  context: CostContext,
  read: readonly MarkedTicket[],
  before: readonly StoredRecordedTicket[],
): Promise<{ tickets: StoredRecordedTicket[]; failure?: Extract<MarkedTicketsRead, { ok: false }>['failure'] }> {
  if (!context.ledger || !context.readTickets) return { tickets: [] }
  const known = new Set(read.map(({ id }) => id))
  const comments = ledgerUsage(await context.ledger()).comments.filter((comment) => !read.some(({ url }) => isTicketAt(comment.ticket, url)))
  const refs = [...new Set(comments.map(({ ticket }) => ticket.ref))]
  if (refs.length === 0) return { tickets: [] }
  const found = await context.readTickets(refs)
  if (!found.ok) {
    const kept = before.filter(({ id, records, unreadable }) => records.length === 0 && unreadable === 0 && !known.has(id))
    return { tickets: kept, failure: found.failure }
  }
  const counted = found.tickets.filter(({ id, finishedAt, leaves }) => (finishedAt !== undefined || leaves) && !known.has(id))
  return { tickets: counted.map((ticket) => recordedTicket({ ...ticket, comments: [] })) }
}

/**
 * Each ticket read under either marker once, in the order first read, holding the comments that open with each
 * marker it was read under: a tracker's search may find a ticket under both, or give comments under another marker.
 */
function merged(reads: readonly { marker: string; tickets: readonly MarkedTicket[] }[]): MarkedTicket[] {
  const tickets = new Map<string, MarkedTicket>()
  for (const { marker, tickets: read } of reads) {
    for (const ticket of read) {
      const comments = ticket.comments.filter((comment) => comment.trimStart().startsWith(marker))
      const kept = tickets.get(ticket.id)
      tickets.set(ticket.id, kept ? { ...kept, comments: [...kept.comments, ...comments] } : { ...ticket, comments })
    }
  }
  return [...tickets.values()]
}

/** A marked ticket's records, each comment parsed strictly: its fields kept, or counted as unreadable. */
function recordedTicket({ id, url, finishedAt, comments, leaves }: MarkedTicket): StoredRecordedTicket {
  const records: UsageComment[] = []
  let unreadable = 0
  for (const comment of comments) {
    const read = readUsageComment(comment, url)
    if (read.ok) records.push(read.record)
    else unreadable += 1
  }
  return { id, url, ...(finishedAt !== undefined && { finishedAt }), records, unreadable, ...(leaves && { leaves: leaves.map((leaf) => ({ ...leaf })) }) }
}

/** A ticket as a screen names it: `#12` for an issue numbered 12, else the last part of where it is shown (`ABC-12`). */
function ticketLink(url: string): TicketLink {
  const trimmed = url.replace(/\/+$/, '')
  const last = trimmed.slice(trimmed.lastIndexOf('/') + 1)
  return { url, name: /^\d+$/.test(last) ? `#${last}` : last }
}

/**
 * The records last read, this computer's ledger's lines beside them, as Agent setups says them, against the team's
 * setups as they are now, with the ledger's lines naming no ticket counted apart; none in the browser build, which reads none. Each run is counted once, as countedComments.ts counts them, before it is matched.
 */
export function recordsShown(
  stored: StoredUsageRecords | undefined,
  { readMarked }: CostContext,
  setups: readonly StoredAgentSetup[],
  ledger: LedgerUsage | undefined,
): RecordsShown | undefined {
  if (!readMarked) return undefined
  const runs = countedOnce(stored?.tickets ?? []).flatMap(({ records }) => records)
  const unmatched = runs.filter((record) => !setups.some((setup) => recordMatches(record, setup)))
  const withUnreadable = (stored?.tickets ?? []).filter(({ unreadable }) => unreadable > 0)
  return {
    ...(stored?.readAt !== undefined && { readAt: stored.readAt }),
    ...(stored?.failed && { failed: stored.failed }),
    unmatched: unmatched.length,
    mixed: mixedTickets(stored),
    unspread: unspreadUsage(stored).reduce((sum, { runs }) => sum + runs, 0),
    ...(ledger && { noTicket: ledger.noTicket }),
    unmatchedSetups: unmatchedSetups(unmatched),
    unreadable: {
      count: withUnreadable.reduce((sum, { unreadable }) => sum + unreadable, 0),
      tickets: withUnreadable.map(({ url }) => ticketLink(url)),
    },
  }
}

/** Runs matching no setup, grouped by harness, model and effort, each group as a setup to add; the most runs first, then by name. */
function unmatchedSetups(runs: readonly UsageComment[]): UnmatchedSetup[] {
  const groups = new Map<string, UnmatchedSetup>()
  for (const run of runs) {
    const { harness, effort } = run
    // a run naming no effort can't be added as a setup: it is counted as matching none, and offered as none
    if (effort === null) continue
    // a run of several models is grouped under the one it used most tokens of
    const main = mainModel(run)
    const key = JSON.stringify([harness, main.provider, main.id, effort])
    const group = groups.get(key) ?? {
      name: `${HARNESSES[harness].name} · ${main.id} · ${effort}`,
      harness,
      effort,
      provider: main.provider,
      model: main.id,
      runs: 0,
    }
    group.runs += 1
    groups.set(key, group)
  }
  return [...groups.values()].sort((a, b) => b.runs - a.runs || a.name.localeCompare(b.name))
}
