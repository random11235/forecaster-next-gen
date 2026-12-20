import { createRandom } from '../../engine/random.js'
import type { MeasuredUsageShown, TokenKind } from '../../forecast/costingPort.js'
import type { StoredAgentSetup, StoredTokenRange, StoredUsageRecords, UsageComment } from '../costStorage.js'
import type { CostSettings } from './settings.js'
import { countedOnce, mainModel, ticketSetup } from './countedComments.js'
import { byKind, TOKEN_KINDS } from './typed.js'

// Measured usage (docs/design/cost.md, "Measured usage"): a setup's measured tickets, the finished tickets whose usage
// comments, counted once (countedComments.ts), name its harness, model and effort alone, the harness version aside;
// each ticket's runs summed, every model in a record summed into the setup's; a finished ticket with no records, or of
// mixed setups, left out, never zero. Drawn
// by a Bayesian bootstrap of their average (ADR-0001), each ticket's four kinds kept together.

/** The tokens of each kind a measured ticket took, its runs summed. */
export type TicketTokens = Record<TokenKind, number>

const KINDS = Object.keys(TOKEN_KINDS) as TokenKind[]

/** Whether the record is the setup's: the same harness and effort, the harness version aside, and the setup's model its main one. */
export function recordMatches(record: UsageComment, setup: Pick<StoredAgentSetup, 'harness' | 'model' | 'effort'>): boolean {
  const { provider, id } = mainModel(record)
  return record.harness === setup.harness && record.effort === setup.effort && provider === setup.model.provider && id === setup.model.id
}

/** The setup's measured tickets, the newest finished first, up to `most`, as `measuredById` gives them. */
export const measuredTickets = (records: StoredUsageRecords | undefined, setup: StoredAgentSetup, most: number): TicketTokens[] =>
  measuredById(records, setup)
    .slice(0, most)
    .map(({ tokens }) => tokens)

/** Every finished ticket read, its comments counted once, the newest finished first, with the setup they name. */
function countedTickets(records: StoredUsageRecords | undefined) {
  const newestFirst = [...(records?.tickets ?? [])].sort((a, b) => (a.finishedAt < b.finishedAt ? 1 : a.finishedAt > b.finishedAt ? -1 : 0))
  return countedOnce(newestFirst).map(({ id, records: counted }) => ({ id, setup: ticketSetup(counted), tokens: tokensOf(counted) }))
}

/** A ticket's tokens of each kind: its comments summed, every model in a comment into one. */
const tokensOf = (comments: readonly UsageComment[]): TicketTokens =>
  byKind((kind) => comments.reduce((sum, { models }) => sum + models.reduce((each, { tokens: used }) => each + used[kind], 0), 0))

/** Whether the setup a ticket's comments name is `setup`. */
const isSetup = (named: ReturnType<typeof ticketSetup>, setup: StoredAgentSetup): boolean =>
  typeof named === 'object' &&
  named.harness === setup.harness &&
  named.effort === setup.effort &&
  named.model.provider === setup.model.provider &&
  named.model.id === setup.model.id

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
