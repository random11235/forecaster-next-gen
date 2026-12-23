import { createRandom } from '../../engine/random.js'
import type { MeasuredTicket, MeasuredUsageShown, TokenKind } from '../../forecast/costingPort.js'
import type { StoredAgentSetup, StoredTokenRange, StoredUsageRecords, UsageComment } from '../costStorage.js'
import type { CostSettings } from './settings.js'
import { countedOnce, mainModel, sameSetup, ticketSetup, type TicketSetup } from './countedComments.js'
import { spread, summed, type Unspread } from './sharedUsage.js'
import { byKind, KINDS } from './typed.js'
import { ticketLink } from './ticketLink.js'

// Measured usage (docs/design/cost.md, "Measured usage"): a setup's measured tickets, the finished tickets whose usage
// comments, counted once (countedComments.ts), name its harness, model and effort alone, the harness version aside;
// each ticket's runs summed, every model in a record summed into the setup's; a finished ticket with no records, or of
// mixed setups, left out, never zero. Drawn
// by a Bayesian bootstrap of their average (ADR-0001), each ticket's four kinds kept together.

/** The tokens of each kind a measured ticket took, its runs summed. */
export type TicketTokens = Record<TokenKind, number>

/** Whether the record is the setup's: the same harness and effort, the harness version aside, and the setup's model its main one. */
export function recordMatches(record: UsageComment, setup: TicketSetup): boolean {
  const { provider, id } = mainModel(record)
  return record.effort !== null && sameSetup({ harness: record.harness, model: { provider, id }, effort: record.effort }, setup)
}

/** The setup's measured tickets, the newest finished first, up to `most`, as `measuredById` gives them. */
export const measuredTickets = (records: StoredUsageRecords | undefined, setup: StoredAgentSetup, most: number): TicketTokens[] =>
  measuredById(records, setup)
    .slice(0, most)
    .map(({ tokens }) => tokens)

/**
 * Every finished leaf read, its comments counted once and its shares of its parents' added (sharedUsage.ts), the
 * newest finished first, with the setup they name; a parent's own comments on none.
 */
function countedTickets(records: StoredUsageRecords | undefined) {
  const read = records?.tickets ?? []
  const urls = new Map(read.map(({ id, url }) => [id, url]))
  const { leaves } = spread(countedOnce(read))
  const newestFirst = leaves.sort((a, b) => Date.parse(b.finishedAt) - Date.parse(a.finishedAt))
  return newestFirst.map(({ id, records: counted }) => ({ id, url: urls.get(id), setup: ticketSetup(counted), tokens: summed(counted) }))
}

/** The parents read with no finished leaf, their records unspread (sharedUsage.ts): measured for no setup. */
export const unspreadUsage = (records: StoredUsageRecords | undefined): Unspread[] => spread(countedOnce(records?.tickets ?? [])).unspread

/** Whether the setup a ticket's comments name is `setup`. */
const isSetup = (named: ReturnType<typeof ticketSetup>, setup: StoredAgentSetup): boolean => typeof named === 'object' && sameSetup(named, setup)

/**
 * Every ticket measured for the setup, by its id, the newest finished first, with its tokens: a ticket whose comments,
 * counted once (countedComments.ts), name the setup alone, every comment and every model in it summed. A ticket of
 * mixed setups, or whose comments all name no effort, is measured for none.
 */
const measuredById = (records: StoredUsageRecords | undefined, setup: StoredAgentSetup): { id: string; tokens: TicketTokens }[] =>
  countedTickets(records)
    .filter(({ setup: named }) => isSetup(named, setup))
    .map(({ id, tokens }) => ({ id, tokens }))

/**
 * The milestone's `finished` tickets measured for each metered setup of `setups`, in their order, each's newest finished
 * first, by the ticket's key (where the tracker shows it, else its id) and the setup's names, priced by `priceOf` the
 * setup's model, which gives none where its prices aren't whole (ticket #630). The `costed` setup's are those spent so
 * far prices from their own tokens, a ticket worked with mixed setups among them, so their prices sum to its measured
 * part. A ticket of none of the setups, or of mixed setups with no setup costed, and a record naming no ticket, give none.
 */
export function measuredFinished(
  records: StoredUsageRecords | undefined,
  setups: readonly StoredAgentSetup[],
  costed: StoredAgentSetup,
  finished: readonly { id: string }[],
  priceOf: (setup: StoredAgentSetup, tokens: TicketTokens) => number | undefined,
): MeasuredTicket[] {
  const milestone = new Set(finished.map(({ id }) => id))
  const counted = countedTickets(records)
  return setups
    .filter(({ plan }) => plan === 'metered')
    .flatMap((setup) => {
      const names = { harness: setup.harness, model: setup.model.id, effort: setup.effort }
      return counted
        .filter(({ id, setup: named }) => milestone.has(id) && (isSetup(named, setup) || (setup === costed && named === 'mixed')))
        .map(({ id, url, tokens }): MeasuredTicket => {
          const dollars = priceOf(setup, tokens)
          return { ticket: url === undefined ? id : ticketLink(url).name, setup: names, tokens, ...(dollars !== undefined && { dollars }) }
        })
    })
}

/**
 * The tickets spent so far prices from their own comments while the setup is costed, by id: those measured for it, and
 * those worked with mixed setups, which are measured for none.
 */
export const pricedById = (records: StoredUsageRecords | undefined, setup: StoredAgentSetup): { id: string; tokens: TicketTokens }[] =>
  countedTickets(records)
    .filter(({ setup: named }) => named === 'mixed' || isSetup(named, setup))
    .map(({ id, tokens }) => ({ id, tokens }))

/** How many finished tickets read were worked with mixed setups, and so measured for none. */
export const mixedTickets = (records: StoredUsageRecords | undefined): number => countedTickets(records).filter(({ setup }) => setup === 'mixed').length

/** The average tokens per ticket of each kind over `tickets`, which hold at least one. */
export const averageOf = (tickets: readonly TicketTokens[]): TicketTokens =>
  byKind((kind) => tickets.reduce((sum, ticket) => sum + ticket[kind], 0) / tickets.length)

/** The setup's measured tickets when Measured is chosen and it has enough of them; else none, and the typed ranges are used. */
export const measuredInUse = (setup: StoredAgentSetup, tickets: readonly TicketTokens[], settings: CostSettings): readonly TicketTokens[] | undefined =>
  setup.usageSource === 'measured' && tickets.length >= settings.measuredUsage.offeredFrom ? tickets : undefined

/** Whether `value` falls outside the typed range, both its ends typed. */
const outside = ({ low, high }: StoredTokenRange, value: number): boolean => low !== undefined && high !== undefined && (value < low || value > high)

/** A setup's measured usage, as its form shows it beside the typed ranges. */
export function measuredShown(setup: StoredAgentSetup, tickets: readonly TicketTokens[], settings: CostSettings): MeasuredUsageShown {
  const { offeredFrom } = settings.measuredUsage
  const offered = tickets.length >= offeredFrom
  const average = tickets.length > 0 ? averageOf(tickets) : undefined
  return {
    tickets: tickets.length,
    offeredFrom,
    ...(average && { average }),
    fallsBack: setup.usageSource === 'measured' && !offered,
    inUse: measuredInUse(setup, tickets, settings) !== undefined,
    readsDifferently: offered && average !== undefined && KINDS.some((kind) => outside(setup.usage[kind], average[kind])),
  }
}

/**
 * Each trial's average usage per ticket, by a Bayesian bootstrap of `tickets`: fresh Dirichlet(1, …, 1) weights over
 * the tickets each trial, on a stream seeded from `seed`, each ticket's four kinds weighted together. One ticket gives
 * its own usage every trial. Kind by kind, trial after trial: `[trial × 4 + kind]`, in `TOKEN_KINDS`' order.
 */
export function bootstrapAverages(tickets: readonly TicketTokens[], seed: number, trials: number): Float64Array {
  const random = createRandom(seed)
  const averages = new Float64Array(trials * KINDS.length)
  const weights = new Float64Array(tickets.length)
  for (let trial = 0; trial < trials; trial++) {
    let total = 0
    for (let ticket = 0; ticket < tickets.length; ticket++) {
      // an Exp(1) draw: 1 − u lies in (0, 1], so its log is finite; held above 0, so the total never is, and a trial
      // whose every draw is exactly 0 weighs the tickets evenly
      weights[ticket] = Math.max(-Math.log(1 - random()), Number.MIN_VALUE)
      total += weights[ticket]!
    }
    KINDS.forEach((kind, k) => {
      let sum = 0
      for (let ticket = 0; ticket < tickets.length; ticket++) sum += (weights[ticket]! / total) * tickets[ticket]![kind]
      averages[trial * KINDS.length + k] = sum
    })
  }
  return averages
}
