import { describe, expect, test } from 'vitest'
import type { Ticket } from '../../src/connectors/connector.js'
import type { CostEdit, Forecasting, MarkedTicket } from '../../src/forecast/index.js'
import { CHECKOUT, checkoutFixture, forecastingForTest, pick, type ForecastingForTest } from './forecastingForTest.js'
import { enter } from './forecastViewScenario.js'

// Seam B: the figure set's per-ticket figures (ticket #630), from the costing call that gives the Milestone forecast
// its cost: each finished ticket measured for a metered setup, a row per token kind and one for its price, under the
// ticket's key and the setup's harness, model and effort; the costed setup's prices summing to spent so far's measured part.

const READ_AT = '2026-11-12T09:00:00Z'
const START = '2026-10-05'
const TICKETS: Ticket[] = [{ id: 'o1' }, { id: 'f1', finishedAt: '2026-10-06T10:00:00Z' }, { id: 'f2', finishedAt: '2026-10-20T10:00:00Z' }]

const MARKER = 'Forecaster usage record v1'
const OPUS = { harness: 'claudeCode', model: 'claude-opus-5-5', effort: 'medium' }

/** Ticket `id`, issue `number`, finished at `finishedAt`, with a usage comment of `input` and `output` tokens at `effort`. */
function recorded(id: string, number: number, finishedAt: string, input: number, output = 0, effort = 'medium'): MarkedTicket {
  const fields = {
    version: 1,
    runId: `run-${id}`,
    timestamp: finishedAt,
    harness: 'claudeCode',
    harnessVersion: '2.1.0',
    effort,
    models: [{ provider: 'anthropic', id: 'claude-opus-5-5', tokens: { input, output, cacheWrite: 0, cacheRead: 0 } }],
  }
  return {
    id,
    url: `https://github.com/shop-team/shop/issues/${number}`,
    finishedAt,
    comments: [`${MARKER}\n\n\`\`\`json\n${JSON.stringify(fields, null, 2)}\n\`\`\`\n`],
  }
}

const F1 = (input: number, effort?: string) => recorded('f1', 1, '2026-10-06T10:00:00Z', input, 0, effort)
const F2 = recorded('f2', 2, '2026-10-20T10:00:00Z', 1_000_000, 2_000_000)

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

/** A team connected to GitHub, its milestone started on `START` with 30 tickets at 3–8 a week, `commented` read, set up with `edits`. */
async function team({ edits = METERED, commented = [F2] }: { edits?: CostEdit[]; commented?: MarkedTicket[] } = {}): Promise<ForecastingForTest> {
  const fixture = { ...checkoutFixture(), commented }
  fixture.reads[CHECKOUT.query] = { tickets: TICKETS, incomplete: false }
  const forecasting = await forecastingForTest({ costing: true, connected: true, fixture, clock: { now: READ_AT } })
  await pick(forecasting, READ_AT)
  await enter(forecasting, { startDate: START, ticketsRemaining: '30' }, { low: '3', high: '8' })
  for (const each of edits) await forecasting.submit({ form: 'cost', edit: each })
  return forecasting
}

const TICKET_FIGURES = ['ticketUsage', 'ticketUsagePriced']

async function ticketFigures(forecasting: Pick<Forecasting, 'figureSet'>) {
  return ((await forecasting.figureSet())?.figures ?? []).filter(({ figure }) => TICKET_FIGURES.includes(figure))
}

describe('the figure set’s per-ticket figures', () => {
  test('are a row per token kind of each measured finished ticket’s usage, then its price, after the milestone’s figures', async () => {
    const figures = (await (await team()).figureSet())?.figures ?? []

    expect(figures.slice(figures.findIndex(({ figure }) => figure === 'ticketUsage'))).toEqual([
      { figure: 'ticketUsage', ticket: '#2', setup: OPUS, tokenKind: 'input', tokens: 1_000_000 },
      { figure: 'ticketUsage', ticket: '#2', setup: OPUS, tokenKind: 'output', tokens: 2_000_000 },
      { figure: 'ticketUsage', ticket: '#2', setup: OPUS, tokenKind: 'cacheWrite', tokens: 0 },
      { figure: 'ticketUsage', ticket: '#2', setup: OPUS, tokenKind: 'cacheRead', tokens: 0 },
      { figure: 'ticketUsagePriced', ticket: '#2', setup: OPUS, dollars: 3.37 },
    ])
  })

  test('the costed setup’s prices sum to the spent so far the screen shows, every finished ticket measured', async () => {
    const forecasting = await team({ commented: [F1(2_000_000), F2] })
    const view = await forecasting.milestoneForecastView()
    if (view.kind !== 'forecast' || view.cost?.kind !== 'costed' || view.cost.billing !== 'metered') throw new Error('no metered cost')

    const priced = (await ticketFigures(forecasting)).flatMap((figure) => (figure.figure === 'ticketUsagePriced' ? [figure.dollars] : []))

    expect(view.cost.spent?.measured).toBe(2)
    expect(priced).toEqual([3.37, 2.74])
    expect(view.cost.spent?.costs.find(({ percent }) => percent === 85)?.dollars).toBeCloseTo(3.37 + 2.74, 10)
  })

  test('none for a ticket whose usage comments match no setup', async () => {
    const figures = await ticketFigures(await team({ commented: [F1(1000, 'low')] }))

    expect(figures).toEqual([])
  })

  test('none for a subscription costed setup’s tickets', async () => {
    expect(await ticketFigures(await team({ edits: SUBSCRIPTION }))).toEqual([])
  })

  test('none with no costed setup', async () => {
    expect(await ticketFigures(await team({ edits: [ADD] }))).toEqual([])
  })
})
