import { describe, expect, test } from 'vitest'
import type { CostEdit, CostTrial } from '../../src/cost/index.js'
import { costingForTest, type CostingForTest } from './costingForTest.js'

// Seam D: a logged cost's cost at each confidence level, read out of the log alone for the export's history (ticket
// #631), with none of the trials `rerunCost` re-runs it on; or a log this version didn't write, said to be another's.

const range = (low: number, high = low) => ({ low: String(low), high: String(high) })
const ADD: CostEdit = { kind: 'addSetup', harness: 'claudeCode', effort: 'medium', provider: 'anthropic', model: 'claude-opus-5-5' }
const USAGE = { input: range(0, 200_000), output: range(0, 40_000), cacheWrite: range(0), cacheRead: range(0, 2_000_000) }
const PRICES = { input: '5', output: '25', cacheWrite: '6.25', cacheRead: '0.5' }
const TRIALS: CostTrial[] = [4, 9, 1, 7, 10, 2, 5, 8, 3, 6].map((remaining) => ({ remaining, finishPeriod: remaining === 10 ? null : remaining }))

/** A cost logged by a costing with `edits` saved, and what it showed. */
async function logged(...edits: CostEdit[]) {
  const costing: CostingForTest = costingForTest()
  for (const edit of edits) await costing.submit(costing.context, edit)
  const cost = await costing.costForecast({
    context: costing.context,
    trials: TRIALS,
    seed: 1,
    startDate: '2026-12-07',
    periodDays: 7,
    maxPeriods: 9,
    percentiles: [50, 85, 95],
  })
  if (cost?.shown.kind !== 'costed' || cost.log === undefined) throw new Error('not costed')
  return { costing, log: cost.log, costs: cost.shown.costs }
}

describe('a logged cost, read', () => {
  test.each([
    ['metered', [ADD, { kind: 'setUsage', setup: 1, usage: USAGE }, { kind: 'setPrices', setup: 1, prices: PRICES }] as CostEdit[]],
    ['subscription', [ADD, { kind: 'setPlan', setup: 1, plan: 'subscription', seats: '2', fee: '30', feeAsOf: '2026-12-01' }] as CostEdit[]],
  ])('a %s one gives the cost at each level it showed, by a costing with no setups', async (_, edits) => {
    const { log, costs } = await logged(...edits, { kind: 'costWith', setup: 1 })

    expect(await costingForTest().loggedCosts(log)).toEqual({ kind: 'read', costs })
  })

  test('of another version is said to be, naming both versions', async () => {
    const { costing, log } = await logged(
      ADD,
      { kind: 'setUsage', setup: 1, usage: USAGE },
      { kind: 'setPrices', setup: 1, prices: PRICES },
      { kind: 'costWith', setup: 1 },
    )
    const later = JSON.stringify({ ...JSON.parse(log), version: 2 })

    expect(await costing.loggedCosts(later)).toEqual({ kind: 'otherVersion', loggedWith: '2', running: '1' })
  })

  test('that isn’t a log at all is said to be of an unknown version', async () => {
    expect(await costingForTest().loggedCosts('not JSON')).toEqual({ kind: 'otherVersion', loggedWith: 'unknown', running: '1' })
  })
})
