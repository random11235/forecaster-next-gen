import { describe, expect, test } from 'vitest'
import { open, versionOf, writeFile } from './migrationsHarness.js'
import { TEAM, VERSION_22_SCHEMA } from './pastSchemas.js'

// Opening a data file an earlier release left: see migrationsHarness.ts.

describe('step 23: a data file from schema version 22, from before cost', () => {
  test('keeps the team’s inputs, and has no agent setups, no prices and no costed setup, which it then keeps', () => {
    const file = writeFile('v22.db', VERSION_22_SCHEMA, 22)
    const opus = { provider: 'anthropic', id: 'claude-opus-5-5' }
    const none = { low: undefined, high: undefined }
    const setup = {
      harness: 'claudeCode',
      model: opus,
      effort: 'medium',
      plan: 'subscription',
      usage: { input: none, output: none, cacheWrite: none, cacheRead: none },
      subscription: { seats: 4, fee: 100, feeAsOf: '2026-12-01' },
      usageSource: 'measured',
    } as const

    const opened = open(file)
    const costs = opened.costStore()

    expect(opened.milestoneInputs(TEAM)).toMatchObject({ name: 'Launch' })
    expect(costs.agentSetups(TEAM)).toEqual([])
    expect(costs.costedSetup(TEAM)).toBeUndefined()
    expect(costs.modelPrices(TEAM, opus).fetchedAt).toBeUndefined()
    expect(costs.priceFetch(TEAM)).toBeUndefined()
    costs.addAgentSetup(TEAM, setup)
    const prices = { typed: 5, typedAt: '2026-12-01T09:00:00Z', fetched: 4 }
    costs.saveModelPrices(TEAM, opus, {
      prices: { input: prices, output: prices, cacheWrite: prices, cacheRead: prices },
      fetchedAt: '2026-12-01T09:00:00Z',
      delisted: false,
    })
    costs.saveCostedSetup(TEAM, 1)
    expect(open(file).costStore().agentSetups(TEAM)).toEqual([{ id: 1, ...setup }])
    expect(open(file).costStore().costedSetup(TEAM)).toBe(1)
    expect(open(file).costStore().modelPrices(TEAM, opus).prices.input).toEqual(prices)
    expect(versionOf(file)).toBe(24)
  })
})
