import { describe, expect, test } from 'vitest'
import { forecastingForTest } from './forecastingForTest.js'

// Seam B's wiring of costing (Seam D): the handle passes its cost calls on to the costing it was opened with, and
// without one, offers none.

describe('a handle with a costing', () => {
  test.each([
    ['the local server build', false],
    ['the browser build', true],
  ])('in %s, costs, and gives the costing’s Agent setups screen', async (_, browser) => {
    const team = await forecastingForTest({ costing: true, browser })

    expect(team.costs).toBe(true)
    expect(await team.agentSetupsView()).toEqual({ setups: [] })
  })
})

describe('a handle without a costing', () => {
  test('costs nothing, and refuses the Agent setups screen by throwing', async () => {
    const team = await forecastingForTest()

    expect(team.costs).toBe(false)
    await expect(team.agentSetupsView()).rejects.toThrow('This build or launch costs nothing.')
  })
})
