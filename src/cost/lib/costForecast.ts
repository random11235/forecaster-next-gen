import { createRandom } from '../../engine/random.js'
import type {
  CostAtPercent,
  CostedSetup,
  CostForecast,
  CostForecastInput,
  CostRerun,
  CostShown,
  CostTrial,
  KindShare,
  OtherSetupCost,
  SetupNeed,
} from '../../forecast/costingPort.js'
import type { CostStorage, StoredAgentSetup, TokenKind } from '../costStorage.js'
import { nameOf, needsOf } from './agentSetups.js'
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
  usage: Record<TokenKind, Range>
  prices: Record<TokenKind, number>
}

/** Everything a metered cost is drawn from, besides the trials: what the log keeps, so it re-runs alone. */
interface MeteredDraw extends MeteredRates {
  seed: number
  percentiles: readonly number[]
}

/** A logged cost: the setup it costed, what it drew from, and what it came to. */
interface CostLog extends MeteredDraw {
  version: typeof COST_LOG_VERSION
  setup: CostedSetup
  costs: CostAtPercent[]
}

const KINDS = Object.keys(TOKEN_KINDS) as TokenKind[]

/**
 * The cost of the forecast shown, the costed setup's, with every other setup against it at 85%; what that setup needs
 * first; or none with no costed setup.
 */
export function costForecast(storage: CostStorage, { context, trials, seed, percentiles }: CostForecastInput): CostForecast | undefined {
  const { teamId } = context
  const costedId = storage.costedSetup(teamId)
  const setups = storage.agentSetups(teamId)
  const costed = setups.find(({ id }) => id === costedId)
  if (!costed) return undefined
  const priced = (setup: StoredAgentSetup) => pricedSetup(storage, teamId, setup)
  const costedPriced = priced(costed)
  const { setup } = costedPriced
  if (!costedPriced.ok) return { shown: { kind: 'needs', setup, needs: costedPriced.needs } }
  const draw: MeteredDraw = { seed, percentiles: [...percentiles], ...costedPriced.rates }
  const draws = drawsFor(seed, trials)
  const shown = meteredCost(draw, trials, draws)
  const compared = compareOthers(
    setups.filter((other) => other !== costed).map(priced),
    (rates) => nearestRank(trialCosts(rates, trials, draws).sort(), COMPARED_AT),
    costedPriced.rates,
  )
  const others = { percent: COMPARED_AT, setups: compared }
  const log: CostLog = { version: COST_LOG_VERSION, setup, ...draw, costs: shown.costs }
  return { shown: { kind: 'costed', setup, ...shown, others }, log: JSON.stringify(log) }
}

/** Each other setup's bill at 85% less the costed setup's, `billAt` reading each on the same trials and draws; or what it needs. */
function compareOthers(others: readonly PricedSetup[], billAt: (rates: MeteredRates) => number, costed: MeteredRates): OtherSetupCost[] {
  if (others.length === 0) return []
  const costedAt = billAt(costed)
  return others.map((other) =>
    other.ok ? { kind: 'differs', setup: other.setup, dollars: billAt(other.rates) - costedAt } : { kind: 'needs', setup: other.setup, needs: other.needs },
  )
}

/** A setup as the forecast names it, and what it bills from, whole; or what it needs first. */
type PricedSetup = { ok: true; setup: CostedSetup; rates: MeteredRates } | { ok: false; setup: CostedSetup; needs: readonly SetupNeed[] }

/** A setup as the forecast names it, and what it bills from, whole; or what it needs first. */
function pricedSetup(storage: CostStorage, teamId: string, stored: StoredAgentSetup): PricedSetup {
  const setup: CostedSetup = { id: stored.id, name: nameOf(stored), plan: stored.plan }
  const typedPrices = storage.modelPrices(teamId, stored.model)
  const needs = needsOf(stored, typedPrices)
  if (needs.length > 0) return { ok: false, setup, needs }
  // whole, as `needsOf` found them
  return {
    ok: true,
    setup,
    rates: {
      usage: byKind((kind) => ({ low: stored.usage[kind].low ?? 0, high: stored.usage[kind].high ?? 0 })),
      prices: byKind((kind) => typedPrices[kind] ?? 0),
    },
  }
}

/** A logged cost re-run on `trials`, the trials of its case re-run; refused for a log this version didn't write. */
export function rerunCost(logged: string, trials: readonly CostTrial[]): CostRerun {
  const log = readLog(logged)
  if (!log.ok) return { kind: 'otherVersion', loggedWith: log.version === undefined ? 'unknown' : String(log.version), running: String(COST_LOG_VERSION) }
  const { costs } = meteredCost(log.log, trials, drawsFor(log.log.seed, trials))
  return { kind: 'rerun', costs, same: JSON.stringify(costs) === JSON.stringify(log.log.costs) }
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
const perTicketByKind = ({ usage, prices }: MeteredRates, u: number): Record<TokenKind, number> =>
  byKind((kind) => ((usage[kind].low + u * (usage[kind].high - usage[kind].low)) * prices[kind]) / 1_000_000)

const sum = (byKindCost: Record<TokenKind, number>): number => KINDS.reduce((total, kind) => total + byKindCost[kind], 0)

/** Each trial's bill: its grown remaining work × what a ticket bills on its draw; every trial, those beyond the horizon too. */
const trialCosts = (rates: MeteredRates, trials: readonly CostTrial[], draws: Float64Array): Float64Array =>
  Float64Array.from(trials, ({ remaining }, trial) => remaining * sum(perTicketByKind(rates, draws[trial]!)))

/**
 * A metered setup's cost over the trials: each trial bills its grown remaining work × the usage its draw gives × the
 * price, summed over the kinds; every trial counted, those beyond the horizon too. Each confidence level is the cost's
 * own nearest-rank percentile, as the engine reads a date's.
 */
function meteredCost(
  { percentiles, usage, prices }: MeteredDraw,
  trials: readonly CostTrial[],
  draws: Float64Array,
): Omit<Extract<CostShown, { kind: 'costed' }>, 'kind' | 'setup' | 'others'> {
  const rates = { usage, prices }
  const costs = trialCosts(rates, trials, draws).sort()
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
  return isCostLog(value) ? { ok: true, log: value } : { ok: false, version: undefined }
}

const isNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value)
const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null

const isCostLog = (value: Record<string, unknown>): value is Record<string, unknown> & CostLog =>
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
