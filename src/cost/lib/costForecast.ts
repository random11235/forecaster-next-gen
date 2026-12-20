import { createRandom } from '../../engine/random.js'
import type {
  CostAtPercent,
  CostedSetup,
  CostForecast,
  CostForecastInput,
  CostRerun,
  CostTrial,
  FinishedTicket,
  KindShare,
  MeteredBreakdown,
  MeteredSpent,
  OtherSetupCost,
  SetupNeed,
} from '../../forecast/costingPort.js'
import type { ModelPrices, StoredAgentSetup, TokenKind } from '../costStorage.js'
import { measuredOf, nameOf, needsOf, type Kept } from './agentSetups.js'
import { bootstrapAverages, measuredInUse, pricedById, unspreadUsage, type TicketTokens } from './measuredUsage.js'
import type { Unspread } from './sharedUsage.js'
import { billedOver, DAYS_A_MONTH, daysBetween, planSaid, wholeSubscription, type Subscription } from './plans.js'
import { byKind, pricesWhole, TOKEN_KINDS, usageWhole } from './typed.js'

// The forecast's cost (docs/design/cost.md, "Drawing cost"): the costed setup's, drawn over the engine's kept trials,
// on a stream of its own, and logged as cost/'s own versioned JSON, which re-runs on the same trials to the same cost.

/** The version of the log this costing writes, and the only one it re-runs. */
const COST_LOG_VERSION = 1

/** Added to the case's seed to seed cost's own stream, so its draws are never the engine's ("cost" in ASCII). */
const COST_STREAM = 0x636f7374

/** Added to the case's seed to seed measured usage's bootstrap, a stream of its own, so typed draws stay as they were ("boot"). */
const BOOTSTRAP_STREAM = 0x626f6f74

type Range = { low: number; high: number }

/** The confidence level every other setup is compared with the costed one at. */
const COMPARED_AT = 85

/**
 * Usage per ticket: typed, a whole range per kind of token; or measured, the tokens of each kind each measured ticket
 * took, the newest finished first.
 */
type MeteredUsage = { usage: Record<TokenKind, Range>; measured?: undefined } | { measured: TicketTokens[]; usage?: undefined }

/** What a metered setup bills from: usage per ticket, and the price per million tokens of each kind, in US dollars. */
type MeteredRates = { billing: 'metered'; prices: Record<TokenKind, number> } & MeteredUsage

/** What a subscription bills from: its seats and fee per seat a month, in US dollars, as of `feeAsOf`. */
interface SubscriptionRates extends Subscription {
  billing: 'subscription'
  feeAsOf?: string
}

type Rates = MeteredRates | SubscriptionRates

/** The forecast's periods: how long each is, and how many reach the horizon. */
interface Periods {
  periodDays: number
  maxPeriods: number
}

/** Everything a metered cost is drawn from, besides the trials: what the log keeps, so it re-runs alone, the measured tickets' tokens too. */
type MeteredDraw = {
  /** Written on every log since #458; a log from before it names none, and is metered. */
  billing?: 'metered'
  seed: number
  percentiles: readonly number[]
  prices: Record<TokenKind, number>
} & MeteredUsage

/** Everything a subscription's cost comes from, besides the trials: what its log keeps, so it re-runs alone. */
interface SubscriptionDraw extends Subscription, Periods {
  billing: 'subscription'
  percentiles: readonly number[]
}

/** A logged cost: the setup it costed, what it drew from, and what it came to; a metered one's log names no billing. */
type CostLog = { version: typeof COST_LOG_VERSION; setup: CostedSetup; costs: CostAtPercent[] } & (MeteredDraw | SubscriptionDraw)

const KINDS = Object.keys(TOKEN_KINDS) as TokenKind[]

/**
 * The cost of the forecast shown, the costed setup's, with every other setup against it at 85%; what that setup needs
 * first; or none with no costed setup.
 */
export function costForecast(
  kept: Kept,
  { context, trials, seed, percentiles, startDate, periodDays, maxPeriods, finished, open }: CostForecastInput,
): CostForecast | undefined {
  const { storage, book } = kept
  const { teamId } = context
  const costedId = storage.costedSetup(teamId)
  const setups = storage.agentSetups(teamId)
  const costed = setups.find(({ id }) => id === costedId)
  if (!costed) return undefined
  const measured = (setup: StoredAgentSetup) => measuredInUse(setup, measuredOf(kept, teamId, setup), kept.settings)
  const priced = (setup: StoredAgentSetup) => pricedSetup(book.inUse(teamId, setup.model), setup, measured(setup))
  const costedPriced = priced(costed)
  const { setup } = costedPriced
  if (!costedPriced.ok) return { shown: { kind: 'needs', setup, needs: costedPriced.needs } }
  // the prices the cost shown is read at: the metered setups' it bills or compares
  const pricedModels = setups.filter((each) => each.plan === 'metered' && (each === costed || priced(each).ok)).map(({ model }) => model)
  const warnings = book.warnings(teamId, pricedModels)
  const warned = warnings.length > 0 ? { warnings } : {}
  const periods: Periods = { periodDays, maxPeriods }
  const draws = drawsFor(seed, trials)
  const compared = compareOthers(
    setups.filter((other) => other !== costed).map(priced),
    (rates) => nearestRank(trialCosts(rates, trials, draws, periods, seed).sort(), COMPARED_AT),
    costedPriced.rates,
    monthsAt(trials, periods, COMPARED_AT).moreThan === true,
  )
  const others = { percent: COMPARED_AT, setups: compared }
  const rates = costedPriced.rates
  if (rates.billing === 'metered') {
    const { billing: _, ...meteredRates } = rates
    const draw: MeteredDraw = { billing: 'metered', seed, percentiles: [...percentiles], ...meteredRates }
    const { shown, perTrial } = meteredCost(draw, trials, draws)
    const log: CostLog = { version: COST_LOG_VERSION, setup, ...draw, costs: shown.costs }
    // the milestone's finished tickets only where it is connected, its read whole and reaching the start date; none
    // without finished tickets
    const records = storage.usageRecords(teamId)
    const milestone = finished && { finished, open: open ?? [] }
    const spent =
      milestone && finished.length > 0 && spentSoFar(milestone, pricedById(records, costed), unspreadUsage(records), rates.prices, perTrial, percentiles)
    return { shown: { kind: 'costed', billing: 'metered', setup, ...shown, ...(spent && { spent }), others }, ...warned, log: JSON.stringify(log) }
  }
  const draw: SubscriptionDraw = { billing: 'subscription', seats: rates.seats, fee: rates.fee, ...periods, percentiles: [...percentiles] }
  const costs = subscriptionCosts(draw, trials)
  const months = { percent: COMPARED_AT, ...monthsAt(trials, periods, COMPARED_AT) }
  const log: CostLog = { version: COST_LOG_VERSION, setup, ...draw, costs }
  return {
    shown: {
      kind: 'costed',
      billing: 'subscription',
      setup,
      costs,
      seats: rates.seats,
      fee: rates.fee,
      ...(rates.feeAsOf !== undefined && { feeAsOf: rates.feeAsOf }),
      months,
      spent: billedOver(rates, daysBetween(startDate, context.today)),
      others,
    },
    ...warned,
    log: JSON.stringify(log),
  }
}

/** Each other setup's bill at 85% less the costed setup's, `billAt` reading each on the same trials and draws; or what it needs. */
function compareOthers(others: readonly PricedSetup[], billAt: (rates: Rates) => number, costed: Rates, beyondHorizon: boolean): OtherSetupCost[] {
  if (others.length === 0) return []
  const costedAt = billAt(costed)
  // a subscription at a level beyond the horizon bills only to the horizon, so the difference is to the horizon too
  const toHorizon = (rates: Rates): boolean => beyondHorizon && (rates.billing === 'subscription' || costed.billing === 'subscription')
  return others.map((other) =>
    other.ok
      ? { kind: 'differs', setup: other.setup, dollars: billAt(other.rates) - costedAt, ...(toHorizon(other.rates) && { toHorizon: true as const }) }
      : { kind: 'needs', setup: other.setup, needs: other.needs },
  )
}

/** A setup as the forecast names it, and what it bills from, whole; or what it needs first. */
type PricedSetup = { ok: true; setup: CostedSetup; rates: Rates } | { ok: false; setup: CostedSetup; needs: readonly SetupNeed[] }

/** A setup as the forecast names it, and what it bills from, whole; or what it needs first. */
function pricedSetup(prices: ModelPrices, stored: StoredAgentSetup, measured: readonly TicketTokens[] | undefined): PricedSetup {
  const setup: CostedSetup = { id: stored.id, name: nameOf(stored), plan: planSaid(stored) }
  // what it needs, as `needsOf` says it, when it isn't whole
  const needs = (): PricedSetup => ({ ok: false, setup, needs: needsOf(stored, prices, measured !== undefined) })
  if (stored.plan === 'subscription') {
    const subscription = wholeSubscription(stored.subscription)
    if (!subscription) return needs()
    const { feeAsOf } = stored.subscription
    return { ok: true, setup, rates: { billing: 'subscription', ...subscription, ...(feeAsOf !== undefined && { feeAsOf }) } }
  }
  const typed = stored.usage
  const usage: MeteredUsage | undefined = measured
    ? { measured: measured.map((ticket) => ({ ...ticket })) }
    : usageWhole(typed)
      ? { usage: byKind((kind) => ({ low: typed[kind].low, high: typed[kind].high })) }
      : undefined
  if (!usage || !pricesWhole(prices)) return needs()
  return { ok: true, setup, rates: { billing: 'metered', prices: byKind((kind) => prices[kind]), ...usage } }
}

/** A logged cost re-run on `trials`, the trials of its case re-run; refused for a log this version didn't write. */
export function rerunCost(logged: string, trials: readonly CostTrial[]): CostRerun {
  const log = readLog(logged)
  if (!log.ok) return { kind: 'otherVersion', loggedWith: log.version === undefined ? 'unknown' : String(log.version), running: String(COST_LOG_VERSION) }
  const draw = log.log
  const costs = draw.billing === 'subscription' ? subscriptionCosts(draw, trials) : meteredCost(draw, trials, drawsFor(draw.seed, trials)).shown.costs
  return { kind: 'rerun', costs, same: JSON.stringify(costs) === JSON.stringify(draw.costs) }
}

/**
 * Each trial's one draw, `u`, on cost's own stream seeded from the case's seed: shared by every kind's range and by
 * every setup costed in the trial, so the setups differ by what they are, not by chance.
 */
function drawsFor(seed: number, trials: readonly CostTrial[]): Float64Array {
  const random = createRandom(seed + COST_STREAM)
  return Float64Array.from(trials, () => random())
}

/**
 * Each trial's usage per ticket, by kind of token. Typed: each range at the trial's draw `u`. Measured: the trial's
 * Bayesian bootstrap of the measured tickets' average, on a stream of its own seeded from the case's seed, so setups on
 * the same tickets draw the same averages.
 */
function usageByTrial(usage: MeteredUsage, seed: number, draws: Float64Array): (trial: number) => Record<TokenKind, number> {
  if (usage.measured) {
    const averages = bootstrapAverages(usage.measured, seed + BOOTSTRAP_STREAM, draws.length)
    return (trial) => byKind((kind) => averages[trial * KINDS.length + KINDS.indexOf(kind)]!)
  }
  const ranges = usage.usage
  return (trial) => byKind((kind) => ranges[kind].low + draws[trial]! * (ranges[kind].high - ranges[kind].low))
}

/** What `tokens` of each kind bill at `prices` per million, by kind of token. */
const billedByKind = (prices: Record<TokenKind, number>, tokens: Record<TokenKind, number>): Record<TokenKind, number> =>
  byKind((kind) => (tokens[kind] * prices[kind]) / 1_000_000)

const sum = (byKindCost: Record<TokenKind, number>): number => KINDS.reduce((total, kind) => total + byKindCost[kind], 0)

/**
 * Each trial's days from the start date to the end of the period it finishes in; `Infinity` for one beyond the
 * horizon, which a subscription bills to the horizon's end.
 */
const finishDays = (trials: readonly CostTrial[], { periodDays }: Periods): Float64Array =>
  Float64Array.from(trials, ({ finishPeriod }) => (finishPeriod === null ? Infinity : finishPeriod * periodDays))

/**
 * Each trial's bill. Metered: its grown remaining work × what a ticket bills on its draw; every trial, those beyond
 * the horizon too. A subscription: seats × fee × the months to the end of the period it finishes in, to the horizon
 * beyond it, whatever its work.
 */
function trialCosts(rates: Rates, trials: readonly CostTrial[], draws: Float64Array, periods: Periods, seed: number): Float64Array {
  if (rates.billing === 'subscription') {
    const horizon = periods.maxPeriods * periods.periodDays
    return finishDays(trials, periods).map((days) => billedOver(rates, Math.min(days, horizon)))
  }
  const usageAt = usageByTrial(rates, seed, draws)
  return Float64Array.from(trials, ({ remaining }, trial) => remaining * sum(billedByKind(rates.prices, usageAt(trial))))
}

/**
 * The months from the start date to the end of the period the trial at the `p`th nearest-rank percentile finishes in;
 * a level landing beyond the horizon reads as the horizon's, more than.
 */
function monthsAt(trials: readonly CostTrial[], periods: Periods, p: number): { months: number; moreThan?: true } {
  const at = nearestRank(finishDays(trials, periods).sort(), p)
  const months = Math.min(at, periods.maxPeriods * periods.periodDays) / DAYS_A_MONTH
  return at === Infinity ? { months, moreThan: true } : { months }
}

/**
 * A subscription's cost over the trials: each level is the cost's own nearest-rank percentile, a level landing on a
 * trial beyond the horizon costed to the horizon and read as more than.
 */
function subscriptionCosts({ percentiles, ...draw }: SubscriptionDraw, trials: readonly CostTrial[]): CostAtPercent[] {
  const horizon = draw.maxPeriods * draw.periodDays
  const days = finishDays(trials, draw).sort()
  return percentiles.map((percent) => {
    const at = nearestRank(days, percent)
    const dollars = billedOver(draw, Math.min(at, horizon))
    return at === Infinity ? { percent, dollars, moreThan: true } : { percent, dollars }
  })
}

/**
 * A metered setup's spent so far, estimated: the milestone's `finished` tickets measured for the setup, or worked with
 * mixed setups (`measured`, by id), at their own tokens at today's `prices`; the rest at their count × each trial's
 * cost per ticket (`perTrial`, sorted, its cost ÷ its grown remaining work), read at each level as its own nearest-rank
 * percentile; and the shares of shared usage not yet spread (`unspread`) its tickets, finished or `open`, take, at
 * today's prices: a parent's records split evenly over all its leaves, so another milestone prices the other shares.
 */
function spentSoFar(
  { finished, open }: { finished: readonly FinishedTicket[]; open: readonly string[] },
  measured: readonly { id: string; tokens: TicketTokens }[],
  unspread: readonly Unspread[],
  prices: Record<TokenKind, number>,
  perTrial: Float64Array,
  percentiles: readonly number[],
): MeteredSpent {
  const recorded = new Map(measured.map(({ id, tokens }) => [id, tokens]))
  const measuredTokens = finished.flatMap(({ id }) => recorded.get(id) ?? [])
  const priced = measuredTokens.reduce((total, tokens) => total + sum(billedByKind(prices, tokens)), 0)
  const estimated = finished.length - measuredTokens.length
  const mine = new Set([...finished.map(({ id }) => id), ...open])
  const sharing = new Set<string>()
  let shared = 0
  for (const { tokens, leaves } of unspread) {
    const own = leaves.filter((id) => mine.has(id))
    own.forEach((id) => sharing.add(id))
    shared += (sum(billedByKind(prices, tokens)) * own.length) / leaves.length
  }
  const costs = percentiles.map((percent) => ({ percent, dollars: priced + shared + estimated * nearestRank(perTrial, percent) }))
  return { costs, finished: finished.length, measured: measuredTokens.length, ...(sharing.size > 0 && { shared: { tickets: sharing.size, dollars: shared } }) }
}

/** What a metered cost shows, besides the setup, the others and spent so far. */
type MeteredShown = { costs: CostAtPercent[] } & Omit<MeteredBreakdown, 'billing' | 'spent'>

/**
 * A metered setup's cost over the trials: each trial bills its grown remaining work × the usage its draw gives × the
 * price, summed over the kinds; every trial counted, those beyond the horizon too. Each confidence level is the cost's
 * own nearest-rank percentile, as the engine reads a date's. With it, each trial's cost per ticket, sorted (`perTrial`).
 */
function meteredCost(draw: MeteredDraw, trials: readonly CostTrial[], draws: Float64Array): { shown: MeteredShown; perTrial: Float64Array } {
  const { percentiles, prices, seed } = draw
  const usageAt = usageByTrial(draw, seed, draws)
  const perTicket = new Float64Array(trials.length)
  const shares = byKind(() => 0)
  let billed = 0
  draws.forEach((_, trial) => {
    const byKindCost = billedByKind(prices, usageAt(trial))
    const ticket = sum(byKindCost)
    perTicket[trial] = ticket
    if (ticket > 0) {
      billed += 1
      for (const kind of KINDS) shares[kind] += byKindCost[kind] / ticket
    }
  })
  const costs = Float64Array.from(trials, ({ remaining }, trial) => remaining * perTicket[trial]!).sort()
  perTicket.sort()
  const split = KINDS.map((kind): KindShare => ({ kind, name: TOKEN_KINDS[kind], share: billed === 0 ? 0 : shares[kind] / billed }))
  const atPercent = percentiles.map((percent) => ({ percent, dollars: nearestRank(costs, percent) }))
  const typical = nearestRank(perTicket, 50)
  if (draw.measured) {
    // measured: the 5th to 95th percentile of the trials' averages, priced
    const range = { typical, low: nearestRank(perTicket, 5), high: nearestRank(perTicket, 95) }
    return { shown: { costs: atPercent, split, perTicket: range, measured: { tickets: draw.measured.length } }, perTrial: perTicket }
  }
  const usage = draw.usage
  const priced = (end: 'low' | 'high'): number => KINDS.reduce((total, kind) => total + (usage[kind][end] * prices[kind]) / 1_000_000, 0)
  return { shown: { costs: atPercent, split, perTicket: { typical, low: priced('low'), high: priced('high') } }, perTrial: perTicket }
}

/** The `p`th nearest-rank percentile of `sorted`, 0 for none. */
function nearestRank(sorted: Float64Array, p: number): number {
  if (sorted.length === 0) return 0
  return sorted[Math.max(0, Math.ceil((p / 100) * sorted.length) - 1)]!
}

/** A log as written, if this version wrote it; else the version it gives, none for one that isn't a log at all or a version-1 log of another shape. */
function readLog(logged: string): { ok: true; log: CostLog } | { ok: false; version: unknown } {
  let value: unknown
  try {
    value = JSON.parse(logged)
  } catch {
    return { ok: false, version: undefined }
  }
  if (!isRecord(value)) return { ok: false, version: undefined }
  if (value.version !== COST_LOG_VERSION) return { ok: false, version: value.version }
  return isCostLog(value) || isSubscriptionLog(value) ? { ok: true, log: value } : { ok: false, version: undefined }
}

const isNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value)
const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null

const isSubscriptionLog = (value: Record<string, unknown>): value is Record<string, unknown> & CostLog =>
  value.billing === 'subscription' &&
  [value.seats, value.fee, value.periodDays, value.maxPeriods].every(isNumber) &&
  Array.isArray(value.percentiles) &&
  value.percentiles.every(isNumber) &&
  Array.isArray(value.costs)

/** A log's usage: typed ranges, or the measured tickets' tokens, at least one; never both. */
const isLoggedUsage = ({ usage, measured }: Record<string, unknown>): boolean =>
  measured === undefined
    ? isRecord(usage) &&
      KINDS.every((kind) => {
        const range = usage[kind]
        return isRecord(range) && isNumber(range.low) && isNumber(range.high)
      })
    : usage === undefined &&
      Array.isArray(measured) &&
      measured.length > 0 &&
      measured.every((ticket) => isRecord(ticket) && KINDS.every((kind) => isNumber(ticket[kind])))

const isCostLog = (value: Record<string, unknown>): value is Record<string, unknown> & CostLog =>
  (value.billing === undefined || value.billing === 'metered') &&
  isNumber(value.seed) &&
  Array.isArray(value.percentiles) &&
  value.percentiles.every(isNumber) &&
  isLoggedUsage(value) &&
  isRecord(value.prices) &&
  Array.isArray(value.costs) &&
  KINDS.every((kind) => isNumber((value.prices as Record<string, unknown>)[kind]))
