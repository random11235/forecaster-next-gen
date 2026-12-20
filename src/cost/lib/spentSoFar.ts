import type { FinishedTicket, MeteredSpent } from '../../forecast/costingPort.js'
import type { TicketTokens } from './measuredUsage.js'
import type { Unspread } from './sharedUsage.js'

/**
 * A metered setup's spent so far, estimated: the milestone's `finished` tickets measured for the setup, or worked with
 * mixed setups (`measured`, by id), at their own tokens priced at today's prices (`priceOf`); the rest at their count ×
 * a trial's cost per ticket (its cost ÷ its grown remaining work) at each level's own nearest-rank percentile
 * (`perTicketAt`); and the shares of shared usage not yet spread (`unspread`) its tickets, finished or `open`, take, at
 * today's prices: a parent's records split evenly over all its leaves, so another milestone prices the other shares.
 */
export function spentSoFar(
  { finished, open }: { finished: readonly FinishedTicket[]; open: readonly string[] },
  measured: readonly { id: string; tokens: TicketTokens }[],
  unspread: readonly Unspread[],
  {
    priceOf,
    perTicketAt,
    percentiles,
  }: { priceOf: (tokens: TicketTokens) => number; perTicketAt: (percent: number) => number; percentiles: readonly number[] },
): MeteredSpent {
  const recorded = new Map(measured.map(({ id, tokens }) => [id, tokens]))
  const measuredTokens = finished.flatMap(({ id }) => recorded.get(id) ?? [])
  const priced = measuredTokens.reduce((total, tokens) => total + priceOf(tokens), 0)
  const estimated = finished.length - measuredTokens.length
  const mine = new Set([...finished.map(({ id }) => id), ...open])
  const sharing = new Set<string>()
  let shared = 0
  for (const { tokens, leaves } of unspread) {
    const own = leaves.filter((id) => mine.has(id))
    // a parent whose leaves couldn't be read has none here, and so no share in any milestone
    if (own.length === 0) continue
    own.forEach((id) => sharing.add(id))
    shared += (priceOf(tokens) * own.length) / leaves.length
  }
  const costs = percentiles.map((percent) => ({ percent, dollars: priced + shared + estimated * perTicketAt(percent) }))
  return { costs, finished: finished.length, measured: measuredTokens.length, ...(sharing.size > 0 && { shared: { tickets: sharing.size, dollars: shared } }) }
}
