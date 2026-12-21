import type { StoredRecordedTicket, StoredUsageRecords, UsageCommentV2 } from '../costStorage.js'
import { exportUsageComment } from './commentExport.js'
import { orderedTicket, readUsageRecords } from './ledgerLine.js'
import { sha256Hex } from './sha256.js'
import { isTicketAt } from './usageComment.js'

// This computer's ledger, counted at once (spec #489, "Counted at once"; #604): its lines, handed through the costing
// port by app/'s wiring, grouped by ticket as the usage comments they would export as (one per ticket, session,
// harness and effort), and laid beside the tracker's comments on the ticket each names, so they are read under the
// same rules: counted once, spread as shared usage, matched to setups. A line with no ticket is in no ticket's usage,
// and is counted apart. A line the reader can't read, or of a newer version, counts nowhere here.

/** The ledger's lines, as cost/ counts them: those naming a ticket as comments, and how many name none. */
export interface LedgerUsage {
  comments: UsageCommentV2[]
  /** Lines naming no ticket. */
  noTicket: number
}

/** The ledger's lines `lines`, each as written, grouped by ticket. */
export function ledgerUsage(lines: readonly string[]): LedgerUsage {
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
  const comments = [...groups].flatMap(([key, group]) => {
    const exported = exportUsageComment(group, uuidOf(key))
    return exported.ok ? [exported.comment] : []
  })
  return { comments, noTicket }
}

/** The tickets' tickets the ledger has a ticket's lines for, refs and all, as `readTickets` asks for them. */
export const ledgerRefs = ({ comments }: LedgerUsage): string[] => [...new Set(comments.map(({ ticket }) => ticket.ref))]

/** Whether a ledger comment is on the ticket the tracker shows at `url`. */
export const isOn = (comment: UsageCommentV2, url: string): boolean => isTicketAt(comment.ticket, url)

/** The records as read from the tracker, each ticket with the ledger's comments on it beside its own. */
export function withLedger(stored: StoredUsageRecords | undefined, ledger: LedgerUsage | undefined): StoredUsageRecords | undefined {
  if (!stored || !ledger || ledger.comments.length === 0) return stored
  const tickets = stored.tickets.map((ticket): StoredRecordedTicket => {
    const ours = ledger.comments.filter((comment) => isOn(comment, ticket.url))
    return ours.length === 0 ? ticket : { ...ticket, records: [...ticket.records, ...ours] }
  })
  return { ...stored, tickets }
}

/** A lowercase uuid's shape, made from `key`'s hash. */
function uuidOf(key: string): string {
  const hash = sha256Hex(key)
  return `${hash.slice(0, 8)}-${hash.slice(8, 12)}-4${hash.slice(13, 16)}-8${hash.slice(17, 20)}-${hash.slice(20, 32)}`
}
