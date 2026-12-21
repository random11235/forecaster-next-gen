import type { StoredRecordedTicket, StoredUsageRecords, UsageCommentV2 } from '../costStorage.js'
import { exportUsageComment, type UsageCommentExport } from './commentExport.js'
import { orderedTicket, readUsageRecords } from './ledgerLine.js'
import { sha256Hex } from './sha256.js'
import { isTicketAt } from './usageComment.js'

// This computer's ledger, counted at once (spec #489, "Counted at once"; #604): its lines, handed through the costing
// port by app/'s wiring, grouped by ticket as the usage comments they would export as (one per ticket, session,
// harness and effort), and laid beside the tracker's comments on the ticket each names, so they are read under the
// same rules: counted once, spread as shared usage, matched to setups. A line with no ticket is in no ticket's usage,
// and is counted apart. A line the reader can't read, or of a newer version, counts nowhere here. A tracker's comment
// whose run id is in this computer's export log (#606) was exported from these lines, so it counts nowhere beside them.

/** The ledger's lines, as cost/ counts them: those naming a ticket as comments, and how many name none. */
export interface LedgerUsage {
  comments: UsageCommentV2[]
  /** Lines naming no ticket. */
  noTicket: number
  /** The run ids of the usage comments these lines were exported as, from the export log. */
  exported: ReadonlySet<string>
}

/** The ledger's lines `lines`, each as written, grouped by ticket; `exported`, the run ids its export log names. */
export function ledgerUsage(lines: readonly string[], exported: readonly string[] = []): LedgerUsage {
  const { records } = readUsageRecords(lines.join('\n'))
  const groups = new Map<string, typeof records>()
  let noTicket = 0
  const ids = new Set<string>()
  for (const record of records) {
    // each response once, by its id, as its first line has it: a writer never writes one twice, but a copied file might
    if (ids.has(record['forecaster.record.id'])) continue
    ids.add(record['forecaster.record.id'])
    const ticket = record['forecaster.ticket']
    if (!ticket) {
      noTicket += 1
      continue
    }
    const key = JSON.stringify([
      orderedTicket(ticket),
      record['gen_ai.conversation.id'],
      record['forecaster.harness.name'],
      record['gen_ai.request.reasoning.level'],
    ])
    groups.set(key, [...(groups.get(key) ?? []), record])
  }
  // each group's run id is the session's hash and a uuid made from the group, so the same lines always make the same run
  // a group is one ticket's, session's, harness's and effort's lines, which always export
  const comments = [...groups]
    .map(([key, group]) => exportUsageComment(group, uuidOf(key)))
    .filter((exported): exported is Extract<UsageCommentExport, { ok: true }> => exported.ok)
    .map(({ comment }) => comment)
  return { comments, noTicket, exported: new Set(exported) }
}

/**
 * The records as read from the tracker, each ticket with the ledger's comments on it beside its own, less those the
 * ledger's lines were exported as, which the lines already count.
 */
export function withLedger(stored: StoredUsageRecords | undefined, ledger: LedgerUsage | undefined): StoredUsageRecords | undefined {
  if (!stored || !ledger || (ledger.comments.length === 0 && ledger.exported.size === 0)) return stored
  const tickets = stored.tickets.map((ticket): StoredRecordedTicket => {
    const ours = ledger.comments.filter((comment) => isTicketAt(comment.ticket, ticket.url))
    const theirs = ticket.records.filter(({ runId }) => !ledger.exported.has(runId))
    return ours.length === 0 && theirs.length === ticket.records.length ? ticket : { ...ticket, records: [...theirs, ...ours] }
  })
  return { ...stored, tickets }
}

/** A lowercase uuid's shape, made from `key`'s hash. */
function uuidOf(key: string): string {
  const hash = sha256Hex(key)
  return `${hash.slice(0, 8)}-${hash.slice(8, 12)}-4${hash.slice(13, 16)}-8${hash.slice(17, 20)}-${hash.slice(20, 32)}`
}
