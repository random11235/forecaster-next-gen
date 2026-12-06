import { periodEndDate, wholePeriodsUntil } from './dates.js'
import { hashJson } from './hash.js'
import { bayesianBootstrap, createRandom, drawFrom, drawWholeNumberIn, type PaceSampler, type Random, uniformWholeNumbers } from '../random.js'
import type { ForecastResult, ForecastSpan, GrowthRange, KeptTrial, NumberRange, ScopeEntry, SimulationCase } from './types.js'
import { assertValidCase } from './validate.js'

/** Marks a trial that hit `maxPeriods` without finishing; sorts after every real period. */
const BEYOND_HORIZON = Number.POSITIVE_INFINITY

type QuestionResult = Pick<ForecastResult, 'quantiles' | 'finishCounts' | 'finishedFraction' | 'percentileDates' | 'percentileCounts' | 'perEpic'> & {
  trialsHittingHorizon: number
  span: ForecastSpan
  keptTrials?: KeptTrial[]
}

/**
 * Runs a case. With `keepTrials`, it also gives each trial's outcome, in memory only, beside a result that
 * is the same as without it; a 'howMany' case refuses it, as its trials don't finish.
 */
export function simulateCase(simulationCase: SimulationCase): ForecastResult
export function simulateCase(simulationCase: SimulationCase, options: { keepTrials: true }): { result: ForecastResult; trials: KeptTrial[] }
export function simulateCase(simulationCase: SimulationCase, options?: { keepTrials: true }): ForecastResult | { result: ForecastResult; trials: KeptTrial[] } {
  assertValidCase(simulationCase)
  const { question, scope, throughputSamples } = simulationCase
  const keepTrials = options?.keepTrials === true
  if (keepTrials && question.kind !== 'when') throw new RangeError(`keepTrials needs a 'when' question, got '${question.kind}'`)
  const ranked = [...scope].sort((a, b) => a.rank - b.rank)
  const random = createRandom(simulationCase.seed)
  const questionResult =
    question.kind === 'when' ? simulateWhen(simulationCase, ranked, random, keepTrials) : simulateHowMany(simulationCase, question.byDate, random)

  const { trialsHittingHorizon, span, keptTrials: trials, ...questionFigures } = questionResult
  const paceVariationDiagnostic =
    !isRange(throughputSamples) && throughputSamples.length >= 2 ? { paceVariation: relativeStandardError(throughputSamples) } : {}

  const result: ForecastResult = {
    caseHash: hashJson(simulationCase),
    ...questionFigures,
    diagnostics: {
      ...paceVariationDiagnostic,
      trialsHittingHorizon,
      span,
    },
  }
  return trials === undefined ? result : { result, trials }
}

/** How much the mean of the samples could move with different weeks: sample sd / mean / √n. */
function relativeStandardError(samples: readonly number[]): number {
  const n = samples.length
  let total = 0
  for (const sample of samples) total += sample
  const mean = total / n
  if (mean === 0) return 0
  let squares = 0
  for (const sample of samples) squares += (sample - mean) ** 2
  return Math.sqrt(squares / (n - 1)) / mean / Math.sqrt(n)
}

/** `ranked` is the case's scope in rank order: work burns down the first unfinished epic. */
function simulateWhen(simulationCase: SimulationCase, ranked: readonly ScopeEntry[], random: Random, keepTrials: boolean): QuestionResult {
  const { trials, maxPeriods, throughputSamples, epicSizeSamples } = simulationCase
  const capacityAt = capacityFactors(simulationCase.capacity)
  const growthAt = ranked.map((epic) => growthRatioAt(epic.growth))
  const pace = paceSampler(random, throughputSamples)
  const remaining = new Float64Array(ranked.length)
  const epicFinishPeriods = ranked.map(() => new Float64Array(trials))
  const finishPeriods = new Float64Array(trials)
  const remainingTotals = new Float64Array(trials)
  let finishedTrials = 0

  for (let trial = 0; trial < trials; trial++) {
    pace.newTrial()
    // One draw for the whole trial: a milestone's epics tend to over-run together
    const u = random()
    for (let i = 0; i < ranked.length; i++) {
      const epic = ranked[i]!
      const drawn = hasChildren(epic.baseCount) ? withoutFloatError(epic.baseCount * growthAt[i]!(u)) : drawCount(random, epicSizeSamples)
      const total = Math.max(drawn, epic.currentCount)
      remaining[i] = Math.max(total - epic.doneCount, 0)
      remainingTotals[trial]! += remaining[i]!
      if (remaining[i] === 0) epicFinishPeriods[i]![trial] = 0
    }

    // `next` is the first ranked epic with work left; epics before it have finished
    let next = skipFinished(remaining, 0)
    let period = 0
    while (next < ranked.length && period < maxPeriods) {
      let throughput = pace.draw() * capacityAt(period)
      period++
      while (throughput > 0 && next < ranked.length) {
        const burned = Math.min(throughput, remaining[next]!)
        remaining[next] = withoutFloatError(remaining[next]! - burned)
        throughput = withoutFloatError(throughput - burned)
        if (remaining[next] === 0) {
          epicFinishPeriods[next]![trial] = period
          next = skipFinished(remaining, next + 1)
        }
      }
    }
    for (let i = next; i < ranked.length; i++) {
      if (remaining[i]! > 0) epicFinishPeriods[i]![trial] = BEYOND_HORIZON
    }

    if (next < ranked.length) {
      finishPeriods[trial] = BEYOND_HORIZON
    } else {
      finishPeriods[trial] = period
      finishedTrials++
    }
  }

  // Read before finishQuantiles and the span sort these arrays in place
  const kept = keepTrials ? keptTrials(remainingTotals, finishPeriods) : undefined
  const quantiles = finishQuantiles(finishPeriods)
  const percentileDates = Object.fromEntries(
    simulationCase.percentiles.map((p) => {
      const q = quantiles[p]!
      return [p, q === null ? null : periodEndDate(simulationCase.startDate, simulationCase.periodDays, q)]
    }),
  )

  return {
    quantiles,
    finishCounts: countFinishes(finishPeriods),
    finishedFraction: finishedTrials / trials,
    percentileDates,
    percentileCounts: {},
    perEpic: ranked.map((epic, i) => ({ epicId: epic.epicId, quantiles: finishQuantiles(epicFinishPeriods[i]!) })),
    trialsHittingHorizon: trials - finishedTrials,
    span: { periods: quantiles[50]!, tickets: nearestRankPercentile(remainingTotals.sort(), 50) },
    ...(kept === undefined ? {} : { keptTrials: kept }),
  }
}

/** Each trial's grown remaining work and its finish period, null beyond the horizon, in trial order. */
function keptTrials(remainingTotals: Float64Array, finishPeriods: Float64Array): KeptTrial[] {
  return Array.from(remainingTotals, (remaining, trial) => {
    const period = finishPeriods[trial]!
    return { remaining, finishPeriod: period === BEYOND_HORIZON ? null : period }
  })
}

/**
 * An epic's growth ratio at quantile `u` in [0, 1): the empirical quantile of its samples,
 * each covering an equal share of [0, 1), or `low + u × (high − low)` for a range.
 */
function growthRatioAt(growth: readonly number[] | GrowthRange): (u: number) => number {
  if (isRange(growth)) {
    const { low, high } = growth
    return (u) => low + u * (high - low)
  }
  const sorted = Float64Array.from(growth).sort()
  return (u) => sorted[Math.floor(u * sorted.length)]!
}

/** A null or 0 baseCount means the epic has no children, so a growth ratio has nothing to scale. */
function hasChildren(baseCount: number | null): baseCount is number {
  return baseCount !== null && baseCount > 0
}

/** The index of the first epic from `from` on with work remaining, or the epic count if none has. */
function skipFinished(remaining: Float64Array, from: number): number {
  let i = from
  while (i < remaining.length && remaining[i] === 0) i++
  return i
}

/** The trials finishing in each period, from period 0 to the last finish; trials beyond the horizon are left out. */
function countFinishes(finishPeriods: Float64Array): number[] {
  const counts: number[] = []
  for (const period of finishPeriods) {
    if (period === BEYOND_HORIZON) continue
    while (counts.length <= period) counts.push(0)
    counts[period]!++
  }
  return counts
}

/** 101 quantiles of finish periods, null where a quantile lands beyond the horizon. Sorts in place. */
function finishQuantiles(finishPeriods: Float64Array): (number | null)[] {
  finishPeriods.sort()
  return Array.from({ length: 101 }, (_, p) => {
    const q = nearestRankPercentile(finishPeriods, p)
    return q === BEYOND_HORIZON ? null : q
  })
}

function simulateHowMany(simulationCase: SimulationCase, byDate: string, random: Random): QuestionResult {
  const { trials, startDate, periodDays, throughputSamples } = simulationCase
  const periods = wholePeriodsUntil(startDate, periodDays, byDate)
  const doneCounts = new Float64Array(trials)
  const pace = paceSampler(random, throughputSamples)
  const capacityAt = capacityFactors(simulationCase.capacity)

  for (let trial = 0; trial < trials; trial++) {
    pace.newTrial()
    let done = 0
    for (let period = 0; period < periods; period++) done = withoutFloatError(done + pace.draw() * capacityAt(period))
    doneCounts[trial] = done
  }

  doneCounts.sort()
  const quantiles = Array.from({ length: 101 }, (_, p) => nearestRankPercentile(doneCounts, p))
  // "p% sure" means at least this many get done in p% of trials: the (100 − p)th percentile
  const percentileCounts = Object.fromEntries(simulationCase.percentiles.map((p) => [p, quantiles[100 - p]!]))

  return {
    quantiles,
    finishCounts: [],
    finishedFraction: 1,
    percentileDates: {},
    percentileCounts,
    perEpic: [],
    trialsHittingHorizon: 0,
    span: { periods, tickets: quantiles[50]! },
  }
}

/**
 * One period's throughput: from measured or typed counts, a Bayesian bootstrap draw whose weights are fresh
 * for each trial (ADR-0001); from a manual range, a whole number drawn uniformly from it.
 */
function paceSampler(random: Random, source: readonly number[] | NumberRange): PaceSampler {
  return isRange(source) ? uniformWholeNumbers(random, source.low, source.high) : bayesianBootstrap(random, source)
}

/**
 * An empty epic's size: a plain bootstrap draw from samples, or a whole number from the range
 * (independent of the trial's shared growth quantile).
 */
function drawCount(random: Random, source: readonly number[] | NumberRange): number {
  return isRange(source) ? drawWholeNumberIn(random, source.low, source.high) : drawFrom(random, source)
}

/**
 * A period's capacity factor, counting periods from 0: the case's factor, or 1 (usual) past the list's end.
 * Capacity scales pace in proportion (a linear assumption), and the scaled pace is not rounded.
 */
function capacityFactors(capacity: readonly number[] | undefined): (period: number) => number {
  if (capacity === undefined) return () => 1
  return (period) => capacity[period] ?? 1
}

function isRange(value: readonly number[] | NumberRange): value is NumberRange {
  return !Array.isArray(value)
}

/** Rounds to 9 decimal places: clears float noise (100 × 1.1) but keeps real fractions (12.5). */
function withoutFloatError(value: number): number {
  return Math.round(value * 1e9) / 1e9
}

/** Nearest-rank percentile of sorted values, for p in 0..100. */
function nearestRankPercentile(sorted: Float64Array, p: number): number {
  const index = Math.max(0, Math.ceil((p / 100) * sorted.length) - 1)
  return sorted[index]!
}
