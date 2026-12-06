import { describe, expect, test } from 'vitest'
import { simulateCase, type ScopeEntry, type SimulationCase } from '../../src/engine/index.js'

function epic(overrides: Partial<ScopeEntry> = {}): ScopeEntry {
  return {
    epicId: 'EPIC-1',
    rank: 1,
    baseCount: 10,
    currentCount: 10,
    doneCount: 0,
    growth: [1],
    ...overrides,
  }
}

function whenCase(overrides: Partial<SimulationCase> = {}): SimulationCase {
  return {
    engineVersion: '1',
    seed: 42,
    trials: 1_000,
    maxPeriods: 156,
    question: { kind: 'when' },
    startDate: '2026-01-05',
    periodDays: 7,
    scope: [epic()],
    throughputSamples: [2],
    epicSizeSamples: [8],
    percentiles: [50, 70, 85, 95],
    ...overrides,
  }
}

describe('simulateCase: kept trials', () => {
  const kept = (overrides: Partial<SimulationCase> = {}) => simulateCase(whenCase(overrides), { keepTrials: true })

  test('with keepTrials, the result and caseHash are those of the same case without it', () => {
    const simulationCase = whenCase({ scope: [epic({ growth: [1, 1.5, 2] })], throughputSamples: [1, 2, 3] })

    expect(simulateCase(simulationCase, { keepTrials: true }).result).toEqual(simulateCase(simulationCase))
  })

  test("each trial's remaining work is grown, its fractions kept, summed over the epics", () => {
    // 10 × 1.25 = 12.5, 3 done → 9.5; 4 × 1.25 = 5 → 14.5 in every trial
    const { trials } = kept({
      scope: [epic({ growth: [1.25], doneCount: 3 }), epic({ epicId: 'EPIC-2', rank: 2, baseCount: 4, currentCount: 4, growth: [1.25] })],
    })

    expect(trials).toHaveLength(1_000)
    expect(trials.every((trial) => trial.remaining === 14.5)).toBe(true)
  })

  test("the trials' finish periods agree with finishCounts, and a trial beyond the horizon has none", () => {
    const { result, trials } = kept({ throughputSamples: [0, 1, 2, 3], maxPeriods: 6 })
    const counts: number[] = []
    for (const { finishPeriod } of trials) if (finishPeriod !== null) counts[finishPeriod] = (counts[finishPeriod] ?? 0) + 1

    expect(Array.from(counts, (count) => count ?? 0)).toEqual(result.finishCounts)
    expect(trials.filter((trial) => trial.finishPeriod === null)).toHaveLength(result.diagnostics.trialsHittingHorizon)
    expect(result.diagnostics.trialsHittingHorizon).toBeGreaterThan(0)
  })

  test('each trial pairs its own remaining work with its own finish period, in trial order', () => {
    // At 1 a period, a trial with 12.5 left finishes in period 13; sorted arrays would still pair up, so check order too
    const { trials } = kept({ scope: [epic({ growth: { low: 1, high: 2 } })], throughputSamples: [1] })
    const remaining = trials.map((trial) => trial.remaining)

    expect(trials.every((trial) => trial.finishPeriod === Math.ceil(trial.remaining))).toBe(true)
    expect(remaining).not.toEqual([...remaining].sort((a, b) => a - b))
  })

  test("a 'howMany' case with keepTrials is refused", () => {
    expect(() => kept({ question: { kind: 'howMany', byDate: '2026-03-02' } })).toThrow(/keepTrials/)
  })
})
