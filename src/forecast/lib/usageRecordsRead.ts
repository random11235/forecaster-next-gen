import type { Connector, FailedCall } from '../../connectors/connector.js'
import type { CostContext, MarkedTicketsRead, TicketsByRefRead } from '../costingPort.js'
import { teamConnection } from './connection.js'
import type { TeamCall } from './teamCall.js'

// The costing's reads of the tracker (spec #451, "Reading marked comments"): forecast/ owns the connection, so it reads
// the marked comments the costing asks for, with the marker it names, and hands them over; it knows nothing of records.

/** The most finished tickets with marked comments a read gives, the newest finished. */
export const MARKED_TICKETS_CAP = 200

/** Why a read of the tracker for the costing gave nothing. */
type Unread = Extract<MarkedTicketsRead, { ok: false }>

/**
 * What a cost call is made with: the team, today, and, in the local server build, a reader of the tracker's marked
 * comments through the team's connection, up to `MARKED_TICKETS_CAP` tickets, and of tickets by ref; the browser
 * build reads none.
 */
export function costContext({ teamId, at, reading }: TeamCall): CostContext {
  const context: CostContext = { teamId, today: at.today }
  if (!reading) return context
  const using = reading
  /** `read` through the team's connector; why not, where there is no connection, no token, or no such read. */
  async function through<T extends { ok: true }>(read: (connector: Connector) => Promise<T | FailedCall> | undefined): Promise<T | Unread> {
    const connected = await teamConnection(using, teamId)
    if (!connected) return { ok: false, failure: 'notConnected' }
    const { connector } = connected
    if (connector === 'keychainFailed') return { ok: false, failure: 'keychainFailed' }
    const answer = await read(connector)
    if (!answer) return { ok: false, failure: 'notRead' }
    return answer.ok ? answer : { ok: false, failure: answer.failure }
  }
  return {
    ...context,
    readMarked: (marker): Promise<MarkedTicketsRead> => through((connector) => connector.markedTickets?.(marker, MARKED_TICKETS_CAP)),
    readTickets: (refs): Promise<TicketsByRefRead> => through((connector) => connector.ticketsByRef?.(refs)),
  }
}

/**
 * With a milestone's read (setup's "Use these", a query edit read, Read again), the costing's usage records read
 * again, as pace's reads are; nothing without a costing, or in the browser build, which reads no tracker.
 */
export async function recordsReadWithMilestone(team: TeamCall): Promise<void> {
  if (team.costing && team.reading) await team.costing.readRecords(costContext(team))
}
