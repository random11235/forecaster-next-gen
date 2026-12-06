import { createRandom } from '../../engine/random.js'
import type { CostAtPercent, CostedSetup, CostForecast, CostForecastInput, CostRerun, CostShown, CostTrial, KindShare } from '../../forecast/costingPort.js'
import type { CostStorage, TokenKind } from '../costStorage.js'
import { nameOf, needsOf } from './agentSetups.js'
import { byKind, TOKEN_KINDS } from './typed.js'

// The forecast's cost (docs/design/cost.md, "Drawing cost"): the costed setup's, drawn over the engine's kept trials,
// on a stream of its own, and logged as cost/'s own versioned JSON, which re-runs on the same trials to the same cost.

/** The version of the log this costing writes, and the only one it re-runs. */
const COST_LOG_VERSION = 1

/** Added to the case's seed to seed cost's own stream, so its draws are never the engine's ("cost" in ASCII). */
const COST_STREAM = 0x636f7374

type Range = { low: number; high: number }

/** Everything a metered cost is drawn from, besides the trials: what the log keeps, so it re-runs alone. */
interface MeteredDraw {
  seed: number
  percentiles: readonly number[]
  /** Usage per ticket, a whole range per kind of token. */
  usage: Record<TokenKind, Range>
  /** Price per million tokens of each kind, in US dollars. */
  prices: Record<TokenKind, number>
}

/** A logged cost: the setup it costed, what it drew from, and what it came to. */
interface CostLog extends MeteredDraw {
  version: typeof COST_LOG_VERSION
  setup: CostedSetup
  costs: CostAtPercent[]
}

const KINDS = Object.keys(TOKEN_KINDS) as TokenKind[]

/** The cost of the forecast shown, the costed setup's; what that setup needs first; or none with no costed setup. */
export function costForecast(storage: CostStorage, { context, trials, seed, percentiles }: CostForecastInput): CostForecast | undefined {
  const { teamId } = context
  const costedId = storage.costedSetup(teamId)
  const costed = storage.agentSetups(teamId).find(({ id }) => id === costedId)
  if (!costed) return undefined
  const setup: CostedSetup = { id: costed.id, name: nameOf(costed), plan: costed.plan }
  const typedPrices = storage.modelPrices(teamId, costed.model)
  const needs = needsOf(costed, typedPrices)
  if (needs.length > 0) return { shown: { kind: 'needs', setup, needs } }
  // whole, as `needsOf` found them
  const draw: MeteredDraw = {
    seed,
    percentiles: [...percentiles],
    usage: byKind((kind) => ({ low: costed.usage[kind].low ?? 0, high: costed.usage[kind].high ?? 0 })),
    prices: byKind((kind) => typedPrices[kind] ?? 0),
  }
  const shown = meteredCost(draw, trials)
  const log: CostLog = { version: COST_LOG_VERSION, setup, ...draw, costs: shown.costs }
  return { shown: { kind: 'costed', setup, ...shown }, log: JSON.stringify(log) }
}

/** A logged cost re-run on `trials`, the trials of its case re-run; refused for a log this version didn't write. */
export function rerunCost(logged: string, trials: readonly CostTrial[]): CostRerun {
  const log = readLog(logged)
  if (!log.ok) return { kind: 'otherVersion', loggedWith: log.version === undefined ? 'unknown' : String(log.version), running: String(COST_LOG_VERSION) }
  const { costs } = meteredCost(log.log, trials)
  return { kind: 'rerun', costs, same: JSON.stringify(costs) === JSON.stringify(log.log.costs) }
}

/**
 * A metered setup's cost over the trials: each trial draws one `u`, which every kind's range shares, and bills its grown
 * remaining work × the usage drawn × the price, summed over the kinds; every trial counted, those beyond the horizon
 * too. Each confidence level is the cost's own nearest-rank percentile, as the engine reads a date's.
 */
function meteredCost(
  { seed, percentiles, usage, prices }: MeteredDraw,
  trials: readonly CostTrial[],
): Omit<Extract<CostShown, { kind: 'costed' }>, 'kind' | 'setup'> {
  const random = createRandom(seed + COST_STREAM)
  const costs = new Float64Array(trials.length)
  const perTicket = new Float64Array(trials.length)
  const shares = byKind(() => 0)
  let billed = 0
  trials.forEach(({ remaining }, trial) => {
    const u = random()
    const byKindCost = byKind((kind) => ((usage[kind].low + u * (usage[kind].high - usage[kind].low)) * prices[kind]) / 1_000_000)
    const ticket = KINDS.reduce((sum, kind) => sum + byKindCost[kind], 0)
    perTicket[trial] = ticket
    costs[trial] = remaining * ticket
    if (ticket > 0) {
      billed += 1
      for (const kind of KINDS) shares[kind] += byKindCost[kind] / ticket
    }
  })
  costs.sort()
  perTicket.sort()
  const priced = (end: 'low' | 'high'): number => KINDS.reduce((sum, kind) => sum + (usage[kind][end] * prices[kind]) / 1_000_000, 0)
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
