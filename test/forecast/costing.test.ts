import { describe, expect, test } from 'vitest'
import { openForecasting, type CostEdit, type Forecasting } from '../../src/forecast/index.js'
import { forecastingForTest, TEAM } from './forecastingForTest.js'
import { edit, enter } from './forecastViewScenario.js'

// Seam B's wiring of costing (Seam D): the handle passes its cost calls on to the costing it was opened with, adding the
// team and today, and without one, offers none.

const ADD: CostEdit = { kind: 'addSetup', harness: 'claudeCode', effort: 'medium', provider: 'anthropic', model: 'claude-opus-5-5' }

describe('a handle with a costing', () => {
  test('costs, and gives the costing’s Agent setups screen', async () => {
    const team = await forecastingForTest({ costing: true })

    expect(team.costs).toBe(true)
    expect(await team.agentSetupsView()).toMatchObject({ setups: [] })
  })

  test('gives the costing’s Recording usage page', async () => {
    const team = await forecastingForTest({ costing: true })

    expect(await team.recordingUsageView()).toMatchObject({ marker: 'Forecaster usage record v1', harness: { harness: 'claudeCode' } })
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
    expect(refused).toMatchObject({
      kind: 'refusedOnAgentSetups',
      view: { adding: { error: 'Claude Code · claude-opus-5-5 · medium on the metered plan is already a setup.' } },
    })
  })
})

describe('a handle without a costing', () => {
  test('costs nothing, and refuses the Agent setups screen, Recording usage and a cost edit by throwing', async () => {
    const team = await forecastingForTest()

    expect(team.costs).toBe(false)
    await expect(team.agentSetupsView()).rejects.toThrow('This build or launch costs nothing.')
    await expect(team.recordingUsageView()).rejects.toThrow('This build or launch costs nothing.')
    await expect(team.submit({ form: 'cost', edit: ADD })).rejects.toThrow('This build or launch costs nothing.')
  })
})

// The forecast's cost (ticket #456): the forecast shown, its trials kept and costed by the costing, its figures placed
// in the view as the costing gives them and its log kept in the ledger; the runs it is only compared with carry none.

const TODAY = '2026-08-24'
const RANGE = (low: string, high: string) => ({ low, high })
const USAGE = { input: RANGE('20000', '60000'), output: RANGE('8000', '30000'), cacheWrite: RANGE('0', '0'), cacheRead: RANGE('600000', '1500000') }
const PRICES = { input: '5', output: '25', cacheWrite: '6.25', cacheRead: '0.5' }

/** A costing team on `TODAY` with a forecast to show: 40 tickets at 3–8 a week from 1 Sep 2026; and setup 1, its usage and prices typed. */
async function costingTeam() {
  const team = await forecastingForTest({ costing: true, browser: true, clock: { now: `${TODAY}T09:00:00Z` } })
  await enter(team, { startDate: '2026-09-01', ticketsRemaining: '40' }, { low: '3', high: '8' })
  for (const edit of [ADD, { kind: 'setUsage', setup: 1, usage: USAGE }, { kind: 'setPrices', setup: 1, prices: PRICES }] as CostEdit[])
    await team.submit({ form: 'cost', edit })
  return team
}

const costWith = (team: Pick<Forecasting, 'submit'>, setup = 1) => team.submit({ form: 'cost', edit: { kind: 'costWith', setup } })
const forecastOf = async (team: Pick<Forecasting, 'milestoneForecastView'>) => {
  const view = await team.milestoneForecastView()
  if (view.kind !== 'forecast') throw new Error(`no forecast: ${view.kind}`)
  return view
}

describe('the forecast, with a costing', () => {
  test('with no costed setup, is the forecast without cost, and logs none', async () => {
    const team = await costingTeam()

    expect(await forecastOf(team)).not.toHaveProperty('cost')
    expect(team.storage.forecastLogs(TEAM).map(({ costLog }) => costLog)).toEqual([undefined])
  })

  test('with a costed setup, carries the costing’s cost at each confidence level, and its dates are those without it', async () => {
    const team = await costingTeam()
    const without = await forecastOf(team)
    await costWith(team)

    const costed = await forecastOf(team)

    expect(costed.dates).toEqual(without.dates)
    expect(costed.cost).toMatchObject({ kind: 'costed', setup: { id: 1, name: 'Claude Code · claude-opus-5-5 · medium', plan: 'metered' } })
    const costs = costed.cost?.kind === 'costed' ? costed.cost.costs : []
    expect(costs.map(({ percent }) => percent)).toEqual(without.dates.map(({ percent }) => percent))
    // more work, at most 40 tickets × 2 growth × $1.69 a ticket at the most: never above, the levels rising
    expect(costs.every(({ dollars }, at) => dollars > 0 && dollars < 40 * 2 * 1.7 && dollars >= (costs[at - 1]?.dollars ?? 0))).toBe(true)
  })

  test('with a costed setup, the Cost section gives the costing’s 50% as likely and its 85% as up to', async () => {
    const team = await costingTeam()
    await costWith(team)

    const view = await forecastOf(team)

    const costs = view.cost?.kind === 'costed' ? view.cost.costs : []
    expect(view.costSection).toEqual({
      likely: costs.find(({ percent }) => percent === 50),
      upTo: costs.find(({ percent }) => percent === 85),
    })
    expect(view.dates.every((date) => Object.keys(date).sort().join() === 'date,percent')).toBe(true)
  })

  test('with no costed setup, or one that needs prices, there is no Cost section', async () => {
    const team = await costingTeam()
    const without = await forecastOf(team)
    await team.submit({ form: 'cost', edit: { kind: 'addSetup', harness: 'codex', effort: 'high', provider: 'openai', model: 'gpt-6' } })
    await costWith(team, 2)

    expect(without).not.toHaveProperty('costSection')
    expect(await forecastOf(team)).not.toHaveProperty('costSection')
  })

  test('with capacity in use, costs only the forecast shown: its date compared at usual capacity carries none', async () => {
    const team = await costingTeam()
    await costWith(team)
    await edit(team, { kind: 'addCapacity', percent: '50', from: '2026-09-01', to: '2026-10-01', onward: false, note: '' })

    const view = await forecastOf(team)

    expect(view.comparison?.every((compared) => !('cost' in compared))).toBe(true)
    expect(view.cost?.kind).toBe('costed')
  })

  test('a costed setup needing prices says so in place of a cost', async () => {
    const team = await costingTeam()
    await team.submit({ form: 'cost', edit: { kind: 'addSetup', harness: 'codex', effort: 'high', provider: 'openai', model: 'gpt-6' } })
    await costWith(team, 2)

    expect((await forecastOf(team)).cost).toEqual({
      kind: 'needs',
      setup: { id: 2, name: 'Codex · gpt-6 · high', plan: 'metered' },
      needs: ['usage', 'prices'],
    })
  })

  test('logs the cost beside the case, which re-runs to the same cost', async () => {
    const team = await costingTeam()
    await costWith(team)
    await team.milestoneForecastView()

    const logged = team.storage.forecastLogs(TEAM).at(-1)

    expect(logged?.costLog).toEqual(expect.any(String))
    expect(logged && (await team.rerunForecast(logged))).toMatchObject({ kind: 'rerun', result: logged?.result, cost: { kind: 'rerun', same: true } })
  })
})

describe('a logged cost, re-run without a costing', () => {
  test('re-runs the case alone, saying its cost wasn’t re-checked', async () => {
    const team = await costingTeam()
    await costWith(team)
    await team.milestoneForecastView()
    const logged = team.storage.forecastLogs(TEAM).at(-1)

    const withoutCosting = openForecasting({ storage: team.storage, clock: { now: () => `${TODAY}T09:00:00Z`, timeZone: 'UTC' } })

    expect(logged && (await withoutCosting.rerunForecast(logged))).toEqual({ kind: 'rerun', result: logged?.result, cost: { kind: 'notRechecked' } })
  })
})

// With no costed setup (ticket #705): a costing's forecast says Cost needs an agent setup; one opened without a costing
// carries no Cost at all, as it has no Agent setups screen to send the EM to.

describe('the forecast, with no costed setup', () => {
  /** A costing team with a forecast to show and no setups at all. */
  async function noSetups() {
    const team = await forecastingForTest({ costing: true, clock: { now: `${TODAY}T09:00:00Z` } })
    await enter(team, { startDate: '2026-09-01', ticketsRemaining: '40' }, { low: '3', high: '8' })
    return team
  }

  test.each([
    { setups: 'no setups at all', arranged: noSetups },
    { setups: 'setups, none costed', arranged: costingTeam },
  ])('with a costing and $setups, says Cost needs an agent setup, with no figure', async ({ arranged }) => {
    const view = await forecastOf(await arranged())

    expect(view.costNeedsSetup).toBe(true)
    expect(view).not.toHaveProperty('cost')
    expect(view).not.toHaveProperty('costSection')
  })

  test('with a costed setup, does not say Cost needs one', async () => {
    const team = await costingTeam()
    await costWith(team)

    expect(await forecastOf(team)).not.toHaveProperty('costNeedsSetup')
  })

  test('opened without a costing, carries no Cost', async () => {
    const team = await forecastingForTest({ clock: { now: `${TODAY}T09:00:00Z` } })
    await enter(team, { startDate: '2026-09-01', ticketsRemaining: '40' }, { low: '3', high: '8' })

    const view = await forecastOf(team)

    expect(view).not.toHaveProperty('costNeedsSetup')
    expect(view).not.toHaveProperty('cost')
    expect(view).not.toHaveProperty('costSection')
  })
})
