import { describe, expect, test } from 'vitest'
import { openForecasting, type CostEdit, type Forecasting } from '../../src/forecast/index.js'
import { memoryStore } from '../memoryStore.js'
import { forecastingForTest, mediumGrowth, NOW, TEAM, type ForecastingForTest } from './forecastingForTest.js'
import { inBrowser } from './forecastLedgerScenario.js'
import { enter } from './forecastViewScenario.js'

// Seam B: the figure sets of the forecast ledger's history (ticket #631), one per forecast logged, on a ledger written
// by showing forecasts: each its finish dates and tickets remaining as the forecast shown then gave them, and, where it
// was costed, its cost at each level as logged, stamped with when it was logged and the release that made it.

type FigureSet = NonNullable<Awaited<ReturnType<Forecasting['figureSet']>>>

const RANGE = (low: string, high = low) => ({ low, high })
const COSTED: CostEdit[] = [
  { kind: 'addSetup', harness: 'claudeCode', effort: 'medium', provider: 'anthropic', model: 'claude-opus-5-5' },
  { kind: 'setUsage', setup: 1, usage: { input: RANGE('1000000', '3000000'), output: RANGE('0'), cacheWrite: RANGE('0'), cacheRead: RANGE('0') } },
  { kind: 'setPrices', setup: 1, prices: { input: '1.37', output: '1', cacheWrite: '1', cacheRead: '1' } },
  { kind: 'costWith', setup: 1 },
]

/** A team whose milestone has `remaining` tickets at 5 a week, growing not at all. */
async function team({ costing = false, remaining = '10' } = {}): Promise<ForecastingForTest> {
  const forecasting = await forecastingForTest({ costing })
  mediumGrowth(forecasting, { low: 1, high: 1 })
  await enter(forecasting, { startDate: '2026-09-01', ticketsRemaining: remaining }, RANGE('5'))
  return forecasting
}

/** The figure set shown, as it would be logged: its finish dates, tickets remaining and cost at each level. */
async function shown(forecasting: Pick<Forecasting, 'figureSet'>): Promise<FigureSet> {
  const set = await forecasting.figureSet()
  if (!set) throw new Error('no forecast')
  return { ...set, figures: set.figures.filter(({ figure }) => ['finishDate', 'ticketsRemaining', 'cost'].includes(figure)) }
}

async function cost(forecasting: ForecastingForTest) {
  for (const edit of COSTED) await forecasting.submit({ form: 'cost', edit })
}

describe('the forecast ledger’s history', () => {
  test('has a set per forecast shown, oldest first, as shown, stamped with when it was logged and its release', async () => {
    const forecasting = await team()
    const first = await shown(forecasting)
    await enter(forecasting, { startDate: '2026-09-01', ticketsRemaining: '20' }, RANGE('5'))
    const second = await shown(forecasting)
    const logs = forecasting.storage.forecastLogs(TEAM)

    expect(await forecasting.figureHistory()).toEqual({
      sets: [first, second].map((set, at) => ({
        ...set,
        at: logs[at]?.createdAt,
        day: logs[at]?.createdAt.slice(0, 10),
        release: logs[at]?.appVersion,
      })),
      leftOut: 0,
    })
  })

  test('a forecast logged without a cost has no cost; one logged with a cost, its cost at each level as logged', async () => {
    const forecasting = await team({ costing: true })
    const uncosted = await shown(forecasting)
    await cost(forecasting)
    const costed = await shown(forecasting)

    const { sets } = await forecasting.figureHistory()
    expect(sets.map(({ figures }) => figures)).toEqual([uncosted.figures, costed.figures])
    expect(costed.figures.filter(({ figure }) => figure === 'cost')).toHaveLength(4)
  })

  test('in a build without cost, a costed forecast gives its dates and tickets remaining, and no cost', async () => {
    const forecasting = await team({ costing: true })
    await cost(forecasting)
    const costed = await shown(forecasting)
    const withoutCost = openForecasting({ storage: forecasting.storage, clock: { now: () => NOW, timeZone: 'UTC' } })

    const { sets } = await withoutCost.figureHistory()
    expect(sets.map(({ figures }) => figures)).toEqual([costed.figures.filter(({ figure }) => figure !== 'cost')])
  })

  test.each([
    ['another engine’s case', { simulationCase: { engineVersion: '1' } }],
    ['another version’s cost log', { costLog: '{"version":2}' }],
  ])('leaves out a forecast logged with %s, saying how many it left out', async (_, other) => {
    const forecasting = await team({ costing: true })
    await cost(forecasting)
    const costed = await shown(forecasting)
    const [logged] = forecasting.storage.forecastLogs(TEAM)
    if (!logged) throw new Error('nothing logged')
    const { simulationCase = {}, ...rest } = other as { simulationCase?: object; costLog?: string }
    forecasting.storage.saveForecastLog({ ...logged, ...rest, simulationCase: { ...logged.simulationCase, ...simulationCase } })

    const history = await forecasting.figureHistory()
    expect({ figures: history.sets.map(({ figures }) => figures), leftOut: history.leftOut }).toEqual({ figures: [costed.figures], leftOut: 1 })
  })

  test('is none, with no forecast shown', async () => {
    expect(await (await forecastingForTest()).figureHistory()).toEqual({ sets: [], leftOut: 0 })
  })
})

describe('the hosted page’s history', () => {
  test('holds the forecasts its bounded ledger keeps, and none it has dropped', async () => {
    const store = memoryStore()
    const forecasting = inBrowser(store)
    mediumGrowth(forecasting, { low: 1, high: 1 })
    for (const remaining of ['10', '20', '30']) {
      await enter(forecasting, { startDate: '2026-09-01', ticketsRemaining: remaining }, RANGE('5'))
      await forecasting.milestoneForecastView()
    }
    // as the bound drops the oldest log once the ledger passes its limit
    const ledger = JSON.parse(store.items.get('forecaster.ledger') ?? '{}')
    ledger[TEAM].logs.shift()
    store.items.set('forecaster.ledger', JSON.stringify(ledger))

    const { sets } = await forecasting.figureHistory()
    expect(sets.map(({ figures }) => figures.find(({ figure }) => figure === 'ticketsRemaining'))).toEqual([
      { figure: 'ticketsRemaining', count: 20 },
      { figure: 'ticketsRemaining', count: 30 },
    ])
  })

  test('leaves out a forecast whose case browser storage can’t read, keeping the others, saying how many it left out', async () => {
    const store = memoryStore()
    const forecasting = inBrowser(store)
    mediumGrowth(forecasting, { low: 1, high: 1 })
    for (const remaining of ['10', '20']) {
      await enter(forecasting, { startDate: '2026-09-01', ticketsRemaining: remaining }, RANGE('5'))
      await forecasting.milestoneForecastView()
    }
    // as a later engine would log a case of a shape this version doesn't know
    const ledger = JSON.parse(store.items.get('forecaster.ledger') ?? '{}')
    ledger[TEAM].logs[0].simulationCase = { engineVersion: '3', shape: 'unknown' }
    store.items.set('forecaster.ledger', JSON.stringify(ledger))

    const { sets, leftOut } = await forecasting.figureHistory()
    expect({ remaining: sets.map(({ figures }) => figures.find(({ figure }) => figure === 'ticketsRemaining')), leftOut }).toEqual({
      remaining: [{ figure: 'ticketsRemaining', count: 20 }],
      leftOut: 1,
    })
  })

  test('whose ledger browser storage can’t read gives no history, saying the ledger was unreadable, and doesn’t fail', async () => {
    const store = memoryStore()
    store.items.set('forecaster.ledger', 'not json')

    expect(await inBrowser(store).figureHistory()).toEqual({ sets: [], leftOut: 0, ledgerUnreadable: true })
  })
})
