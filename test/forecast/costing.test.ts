import { describe, expect, test } from 'vitest'
import type { CostEdit } from '../../src/forecast/index.js'
import { forecastingForTest } from './forecastingForTest.js'

// Seam B's wiring of costing (Seam D): the handle passes its cost calls on to the costing it was opened with, adding the
// team and today, and without one, offers none.

const ADD: CostEdit = { kind: 'addSetup', harness: 'claudeCode', effort: 'medium', provider: 'anthropic', model: 'claude-opus-5-5' }

describe('a handle with a costing', () => {
  test('costs, and gives the costing’s Agent setups screen', async () => {
    const team = await forecastingForTest({ costing: true })

    expect(team.costs).toBe(true)
    expect(await team.agentSetupsView()).toMatchObject({ setups: [] })
  })

  test('a cost edit saved goes to the Agent setups screen at the setup, the team’s', async () => {
    const team = await forecastingForTest({ costing: true })

    expect(await team.submit({ form: 'cost', edit: ADD })).toEqual({ kind: 'saved', next: { kind: 'agentSetups', opening: { setup: 1 } } })
    expect((await team.agentSetupsView({ setup: 1 })).form?.name).toBe('Claude Code · claude-opus-5-5 · medium')
  })

  test('saved in place, answers with the Agent setups screen; refused, with it again as typed', async () => {
    const team = await forecastingForTest({ costing: true })

    const saved = await team.submit({ form: 'cost', edit: ADD }, { inPlace: true })
    const refused = await team.submit({ form: 'cost', edit: ADD })

    expect(saved).toMatchObject({ kind: 'savedOnAgentSetups', view: { form: { id: 1 } } })
    expect(refused).toMatchObject({ kind: 'refusedOnAgentSetups', view: { adding: { error: 'Claude Code · claude-opus-5-5 · medium is already a setup.' } } })
  })
})

describe('a handle without a costing', () => {
  test('costs nothing, and refuses the Agent setups screen and a cost edit by throwing', async () => {
    const team = await forecastingForTest()

    expect(team.costs).toBe(false)
    await expect(team.agentSetupsView()).rejects.toThrow('This build or launch costs nothing.')
    await expect(team.submit({ form: 'cost', edit: ADD })).rejects.toThrow('This build or launch costs nothing.')
  })
})
