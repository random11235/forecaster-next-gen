import { createRandom } from '../../engine/random.js'
import type {
  CostAtPercent,
  CostedSetup,
  CostForecast,
  CostForecastInput,
  CostRerun,
  CostTrial,
  KindShare,
  MeteredBreakdown,
  OtherSetupCost,
  SetupNeed,
} from '../../forecast/costingPort.js'
import type { ModelPrices, StoredAgentSetup, TokenKind } from '../costStorage.js'
import { nameOf, needsOf, type Kept } from './agentSetups.js'
import { billedOver, DAYS_A_MONTH, daysBetween, planSaid, wholeSubscription, type Subscription } from './plans.js'
import { byKind, TOKEN_KINDS } from './typed.js'

// The forecast's cost (docs/design/cost.md, "Drawing cost"): the costed setup's, drawn over the engine's kept trials,
// on a stream of its own, and logged as cost/'s own versioned JSON, which re-runs on the same trials to the same cost.

/** The version of the log this costing writes, and the only one it re-runs. */
const COST_LOG_VERSION = 1

/** Added to the case's seed to seed cost's own stream, so its draws are never the engine's ("cost" in ASCII). */
const COST_STREAM = 0x636f7374

type Range = { low: number; high: number }

/** The confidence level every other setup is compared with the costed one at. */
const COMPARED_AT = 85

/** What a metered setup bills from: usage per ticket, a whole range per kind of token, and the price per million tokens of each kind, in US dollars. */
interface MeteredRates {
  billing: 'metered'
  usage: Record<TokenKind, Range>
  prices: Record<TokenKind, number>
}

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

/** Everything a metered cost is drawn from, besides the trials: what the log keeps, so it re-runs alone. */
interface MeteredDraw extends Omit<MeteredRates, 'billing'> {
  /** Written on every log since #458; a log from before it names none, and is metered. */
  billing?: 'metered'
  seed: number
  percentiles: readonly number[]
}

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
  { storage, book }: Kept,
  { context, trials, seed, percentiles, startDate, periodDays, maxPeriods }: CostForecastInput,
): CostForecast | undefined {
  const { teamId } = context
  const costedId = storage.costedSetup(teamId)
  const setups = storage.agentSetups(teamId)
  const costed = setups.find(({ id }) => id === costedId)
  if (!costed) return undefined
  const priced = (setup: StoredAgentSetup) => pricedSetup(book.inUse(teamId, setup.model), setup)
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
    (rates) => nearestRank(trialCosts(rates, trials, draws, periods).sort(), COMPARED_AT),
    costedPriced.rates,
    monthsAt(trials, periods, COMPARED_AT).moreThan === true,
  )
  const others = { percent: COMPARED_AT, setups: compared }
  const rates = costedPriced.rates
  if (rates.billing === 'metered') {
    const { billing: _, ...meteredRates } = rates
    const draw: MeteredDraw = { billing: 'metered', seed, percentiles: [...percentiles], ...meteredRates }
    const shown = meteredCost(draw, trials, draws)
    const log: CostLog = { version: COST_LOG_VERSION, setup, ...draw, costs: shown.costs }
    return { shown: { kind: 'costed', billing: 'metered', setup, ...shown, others }, ...warned, log: JSON.stringify(log) }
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
function pricedSetup(prices: ModelPrices, stored: StoredAgentSetup): PricedSetup {
  const setup: CostedSetup = { id: stored.id, name: nameOf(stored), plan: planSaid(stored) }
  const needs = needsOf(stored, prices)
  const subscription = wholeSubscription(stored.subscription)
  if (needs.length > 0) return { ok: false, setup, needs }
  if (stored.plan === 'subscription' && subscription) {
    const { feeAsOf } = stored.subscription
    return { ok: true, setup, rates: { billing: 'subscription', ...subscription, ...(feeAsOf !== undefined && { feeAsOf }) } }
  }
  // whole, as `needsOf` found them
  return {
    ok: true,
    setup,
    rates: {
      billing: 'metered',
      usage: byKind((kind) => ({ low: stored.usage[kind].low ?? 0, high: stored.usage[kind].high ?? 0 })),
      prices: byKind((kind) => prices[kind] ?? 0),
    },
  }
}

/** A logged cost re-run on `trials`, the trials of its case re-run; refused for a log this version didn't write. */
export function rerunCost(logged: string, trials: readonly CostTrial[]): CostRerun {
  const log = readLog(logged)
  if (!log.ok) return { kind: 'otherVersion', loggedWith: log.version === undefined ? 'unknown' : String(log.version), running: String(COST_LOG_VERSION) }
  const draw = log.log
  const costs = draw.billing === 'subscription' ? subscriptionCosts(draw, trials) : meteredCost(draw, trials, drawsFor(draw.seed, trials)).costs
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

/** What a metered setup bills per ticket in a trial whose draw is `u`, by kind of token. */
const perTicketByKind = ({ usage, prices }: Omit<MeteredRates, 'billing'>, u: number): Record<TokenKind, number> =>
  byKind((kind) => ((usage[kind].low + u * (usage[kind].high - usage[kind].low)) * prices[kind]) / 1_000_000)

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
function trialCosts(rates: Rates, trials: readonly CostTrial[], draws: Float64Array, periods: Periods): Float64Array {
  if (rates.billing === 'subscription') {
    const horizon = periods.maxPeriods * periods.periodDays
    return finishDays(trials, periods).map((days) => billedOver(rates, Math.min(days, horizon)))
  }
  return Float64Array.from(trials, ({ remaining }, trial) => remaining * sum(perTicketByKind(rates, draws[trial]!)))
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
 * A metered setup's cost over the trials: each trial bills its grown remaining work × the usage its draw gives × the
 * price, summed over the kinds; every trial counted, those beyond the horizon too. Each confidence level is the cost's
 * own nearest-rank percentile, as the engine reads a date's.
 */
function meteredCost(
  { percentiles, usage, prices }: MeteredDraw,
  trials: readonly CostTrial[],
  draws: Float64Array,
): { costs: CostAtPercent[]; split: KindShare[]; perTicket: MeteredBreakdown['perTicket'] } {
  const rates = { usage, prices }
  const costs = Float64Array.from(trials, ({ remaining }, trial) => remaining * sum(perTicketByKind(rates, draws[trial]!))).sort()
  const perTicket = new Float64Array(trials.length)
  const shares = byKind(() => 0)
  let billed = 0
  draws.forEach((u, trial) => {
    const byKindCost = perTicketByKind(rates, u)
    const ticket = sum(byKindCost)
    perTicket[trial] = ticket
    if (ticket > 0) {
      billed += 1
      for (const kind of KINDS) shares[kind] += byKindCost[kind] / ticket
    }
  })
  perTicket.sort()
  const priced = (end: 'low' | 'high'): number => KINDS.reduce((total, kind) => total + (usage[kind][end] * prices[kind]) / 1_000_000, 0)
  return {
    costs: percentiles.map((percent) => ({ percent, dollars: nearestRank(costs, percent) })),
    split: KINDS.map((kind): KindShare => ({ kind, name: TOKEN_KINDS[kind], share: billed === 0 ? 0 : shares[kind] / billed })),
    perTicket: { typical: nearestRank(perTicket, 50), low: priced('low'), high: priced('high') },
  }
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

const isCostLog = (value: Record<string, unknown>): value is Record<string, unknown> & CostLog =>
  (value.billing === undefined || value.billing === 'metered') &&
  isNumber(value.seed) &&
  Array.isArray(value.percentiles) &&
  value.percentiles.every(isNumber) &&
  isRecord(value.usage) &&
  isRecord(value.prices) &&
  Array.isArray(value.costs) &&
  KINDS.every((kind) => {
    const range = (value.usage as Record<string, unknown>)[kind]
    return isRecord(range) && isNumber(range.low) && isNumber(range.high) && isNumber((value.prices as Record<string, unknown>)[kind])
  })
