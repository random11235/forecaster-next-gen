import { describe, expect, test } from 'vitest'
import { memoryStore } from '../memoryStore.js'
import { forecastingForTest, mediumGrowth, TEAM, type ForecastingForTest } from './forecastingForTest.js'
import { inBrowser } from './forecastLedgerScenario.js'
import { enter } from './forecastViewScenario.js'

// Seam B: the figure set of the forecast as it stands names the forecast log that is it (`logId`), by the rule the
// ledger logs by, so the export gives that forecast once: the history's set of the same log is today's.

const RANGE = (low: string, high = low) => ({ low, high })

/** A team whose milestone has `remaining` tickets at 5 a week, growing not at all. */
async function team(remaining = '10'): Promise<ForecastingForTest> {
  const forecasting = await forecastingForTest()
  mediumGrowth(forecasting, { low: 1, high: 1 })
  await enter(forecasting, { startDate: '2026-09-01', ticketsRemaining: remaining }, RANGE('5'))
  return forecasting
}

const logIds = async (forecasting: Pick<ForecastingForTest, 'figureHistory'>) => (await forecasting.figureHistory()).sets.map(({ logId }) => logId)

describe('the figure set of the forecast as it stands', () => {
  test('names the log the ledger kept of it, the first time it is shown', async () => {
    const forecasting = await team()

    const set = await forecasting.figureSet()

    expect(set?.logId).toBe(forecasting.storage.forecastLogs(TEAM).at(-1)?.id)
    expect(await logIds(forecasting)).toEqual([set?.logId])
  })

  test('shown again unchanged, names the same log, as the ledger logs it once', async () => {
    const forecasting = await team()
    const first = await forecasting.figureSet()

    const again = await forecasting.figureSet()

    expect(again?.logId).toBe(first?.logId)
    expect(await logIds(forecasting)).toEqual([first?.logId])
  })

  test('names the last log alone where an earlier forecast had the same figures', async () => {
    const forecasting = await team('10')
    const first = await forecasting.figureSet()
    await enter(forecasting, { startDate: '2026-09-01', ticketsRemaining: '20' }, RANGE('5'))
    const second = await forecasting.figureSet()
    await enter(forecasting, { startDate: '2026-09-01', ticketsRemaining: '10' }, RANGE('5'))

    const third = await forecasting.figureSet()

    expect(third?.figures).toEqual(first?.figures)
    expect(await logIds(forecasting)).toEqual([first?.logId, second?.logId, third?.logId])
    expect(new Set([first?.logId, second?.logId, third?.logId]).size).toBe(3)
  })

  test('names no log where the ledger kept none of it, as one browser storage can’t read', async () => {
    const store = memoryStore()
    store.items.set('forecaster.ledger', 'not json')
    const forecasting = inBrowser(store)
    await enter(forecasting, { startDate: '2026-09-01', ticketsRemaining: '10' }, RANGE('5'))

    const set = await forecasting.figureSet()

    expect(set && 'logId' in set).toBe(false)
    expect(await forecasting.figureHistory()).toEqual({ sets: [], leftOut: 0, ledgerUnreadable: true })
  })
})
