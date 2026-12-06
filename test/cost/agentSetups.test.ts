import { describe, expect, test } from 'vitest'
import { costingForTest } from './costingForTest.js'

describe('the Agent setups screen', () => {
  test('with nothing stored, lists no agent setups, and fetches no prices', async () => {
    const costing = costingForTest()

    expect(await costing.agentSetupsView(costing.context)).toEqual({ setups: [] })
    expect(costing.prices.reads).toBe(0)
  })
})
