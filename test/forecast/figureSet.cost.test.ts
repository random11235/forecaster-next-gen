import { describe, expect, test } from 'vitest'
import type { Ticket } from '../../src/connectors/connector.js'
import type { CostEdit, Forecasting, MarkedTicket } from '../../src/forecast/index.js'
import { CHECKOUT, checkoutFixture, forecastingForTest, pick, type ForecastingForTest } from './forecastingForTest.js'
import { enter } from './forecastViewScenario.js'

// Seam B: the figure set's cost figures (ticket #629), from the costing call that gives the Milestone forecast its
// cost, so each equals the view's for the same case, to the cent: the cost at each level, spent so far as the screen
// states it, and the finished tickets with usage comments beside the finished; none of them without a costed setup.

const READ_AT = '2026-11-12T09:00:00Z'
const START = '2026-10-05'
const TICKETS: Ticket[] = [{ id: 'o1' }, { id: 'f1', finishedAt: '2026-10-06T10:00:00Z' }, { id: 'f2', finishedAt: '2026-10-20T10:00:00Z' }]

const MARKER = 'Forecaster usage record v1'
const FIELDS = {
  version: 1,
  runId: 'run-1',
  timestamp: '2026-10-20T09:00:00Z',
  harness: 'claudeCode',
  harnessVersion: '2.1.0',
  effort: 'medium',
  models: [{ provider: 'anthropic', id: 'claude-opus-5-5', tokens: { input: 1_000_000, output: 0, cacheWrite: 0, cacheRead: 0 } }],
}
/** Ticket f2, with a usage comment of the costed setup. */
const RECORDED: MarkedTicket = {
  id: 'f2',
  url: 'https://github.com/shop-team/shop/issues/2',
  finishedAt: '2026-10-20T10:00:00Z',
  comments: [`${MARKER}\n\n\`\`\`json\n${JSON.stringify(FIELDS, null, 2)}\n\`\`\`\n`],
}

const RANGE = (low: string, high = low) => ({ low, high })
const ADD: CostEdit = { kind: 'addSetup', harness: 'claudeCode', effort: 'medium', provider: 'anthropic', model: 'claude-opus-5-5' }
const METERED: CostEdit[] = [
  ADD,
  { kind: 'setUsage', setup: 1, usage: { input: RANGE('1000000', '3000000'), output: RANGE('0'), cacheWrite: RANGE('0'), cacheRead: RANGE('0') } },
  { kind: 'setPrices', setup: 1, prices: { input: '1.37', output: '1', cacheWrite: '1', cacheRead: '1' } },
  { kind: 'costWith', setup: 1 },
]
const SUBSCRIPTION: CostEdit[] = [
  ADD,
  { kind: 'setPlan', setup: 1, plan: 'subscription', seats: '3', fee: '33.33', feeAsOf: '2026-11-01' },
  { kind: 'costWith', setup: 1 },
]

/** A team connected to GitHub, its milestone started on `START` with 30 tickets at 3–8 a week, set up with `edits`. */
async function team({ edits = METERED, costing = true, remaining = '30', low = '3', incomplete = false } = {}): Promise<ForecastingForTest> {
  const fixture = { ...checkoutFixture(), commented: [RECORDED] }
  fixture.reads[CHECKOUT.query] = { tickets: TICKETS, incomplete }
  const forecasting = await forecastingForTest({ costing, connected: true, fixture, clock: { now: READ_AT } })
  await pick(forecasting, READ_AT)
  await enter(forecasting, { startDate: START, ticketsRemaining: remaining }, { low, high: '8' })
  if (costing) for (const each of edits) await forecasting.submit({ form: 'cost', edit: each })
  return forecasting
}

async function costShown(forecasting: Pick<Forecasting, 'milestoneForecastView'>) {
  const view = await forecasting.milestoneForecastView()
  if (view.kind !== 'forecast') throw new Error('no forecast')
  return view.cost
}

const COST_FIGURES = ['cost', 'spentSoFar', 'ticketsFinishedWithUsage']

async function costFigures(forecasting: Pick<Forecasting, 'figureSet'>) {
  return ((await forecasting.figureSet())?.figures ?? []).filter(({ figure }) => COST_FIGURES.includes(figure))
}

describe('with a metered costed setup, the figure set', () => {
  test('has the view’s cost at each level, its spent so far at the level the screen states it, and its tickets measured', async () => {
    const forecasting = await team()
    const cost = await costShown(forecasting)
    if (cost?.kind !== 'costed' || cost.billing !== 'metered' || !cost.spent) throw new Error('no metered spent so far')
    const spent = cost.spent.costs.find(({ percent }) => percent === 85)

    const figures = await costFigures(forecasting)

    expect(figures).toEqual([
      ...cost.costs.map(({ percent, dollars }) => ({ figure: 'cost', percent, dollars })),
      { figure: 'spentSoFar', percent: 85, dollars: spent?.dollars },
      { figure: 'ticketsFinishedWithUsage', count: 1 },
    ])
    expect(cost.costs.map(({ percent }) => percent)).toEqual([50, 70, 85, 95])
    expect(spent?.dollars).toBeGreaterThan(0)
    expect(cost.spent).toMatchObject({ finished: 2, measured: 1 })
  })

  test('has the finished tickets with usage comments beside the tickets finished', async () => {
    const figures = (await (await team()).figureSet())?.figures.map(({ figure }) => figure)

    expect(figures?.slice(figures.indexOf('ticketsFinished'))).toEqual([
      'ticketsFinished',
      'cost',
      'cost',
      'cost',
      'cost',
      'spentSoFar',
      'ticketsFinishedWithUsage',
    ])
  })

  test('leaves out spent so far and the tickets measured where the screen shows no spent so far', async () => {
    // an incomplete read gives the costing no finished tickets
    const figures = await costFigures(await team({ incomplete: true }))

    expect(figures.map(({ figure }) => figure)).toEqual(['cost', 'cost', 'cost', 'cost'])
  })
})

describe('the figure set has no cost figure, none as zero', () => {
  test.each([
    ['with no costed setup', [ADD]],
    ['with a costed setup that still needs something', [ADD, { kind: 'costWith', setup: 1 } as const]],
  ])('%s', async (_, edits) => {
    const forecasting = await team({ edits })

    expect(await costFigures(forecasting)).toEqual([])
    expect((await forecasting.figureSet())?.figures.map(({ figure }) => figure)).toContain('ticketsFinished')
  })

  test('in a build or launch without cost', async () => {
    expect(await costFigures(await team({ costing: false }))).toEqual([])
  })
})

describe('with a subscription costed setup, the figure set', () => {
  test('has the view’s cost at each level, more than where beyond the horizon, and its spent so far at no level', async () => {
    // so slow the 95% finish is beyond the horizon
    const forecasting = await team({ edits: SUBSCRIPTION, remaining: '400', low: '0' })
    const cost = await costShown(forecasting)
    if (cost?.kind !== 'costed' || cost.billing !== 'subscription') throw new Error('no subscription cost')

    const figures = await costFigures(forecasting)

    expect(figures).toEqual([
      ...cost.costs.map(({ percent, dollars, moreThan }) => ({ figure: 'cost', percent, dollars, ...(moreThan && { moreThan }) })),
      { figure: 'spentSoFar', dollars: cost.spent },
    ])
    expect(cost.costs.some(({ moreThan }) => moreThan)).toBe(true)
  })
})
