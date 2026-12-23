import { describe, expect, test } from 'vitest'
import type { FigureSet, FiguresShown } from '../../src/forecast/index.js'
import { forecastingForTest } from './forecastingForTest.js'
import { enter } from './forecastViewScenario.js'

// Seam B: the port the export is handed the figures through (#634). The handle calls it once each time the Milestone
// forecast is shown, with that forecast's figure set, an unchanged forecast included, and never without a port.

const NOW = '2026-08-24T09:00:00Z'

/** A port keeping each figure set it was handed. */
function keeping(): FiguresShown & { sets: FigureSet[] } {
  const sets: FigureSet[] = []
  return { sets, shown: (set) => void sets.push(set) }
}

/** The browser build's handle on a forecast of Checkout v2, handed `figuresShown`. */
async function forecasting(figuresShown?: FiguresShown) {
  const team = await forecastingForTest({ browser: true, clock: { now: NOW }, ...(figuresShown && { figuresShown }) })
  await enter(team, { startDate: '2026-09-01', ticketsRemaining: '100' }, { low: '4', high: '8' })
  return team
}

describe('the figures shown', () => {
  test('are handed over once each time the forecast is shown, an unchanged forecast included', async () => {
    const port = keeping()
    const team = await forecasting(port)

    await team.milestoneForecastView()
    await team.milestoneForecastView({ capacityOpen: true })

    expect(port.sets).toHaveLength(2)
    expect(port.sets[1]).toEqual(port.sets[0])
  })

  test('are the forecast shown’s figure set, its values the view’s', async () => {
    const port = keeping()
    const team = await forecasting(port)

    const view = await team.milestoneForecastView()
    if (view.kind !== 'forecast') throw new Error('no forecast')

    expect(port.sets).toEqual([await team.figureSet()])
    expect(port.sets[0]?.figures).toEqual([
      ...view.dates.map(({ percent, date }) => ({ figure: 'finishDate', percent, date })),
      { figure: 'ticketsRemaining', count: view.ticketsRemaining },
    ])
  })

  test('are not handed over by the Export page’s figure set or the ledger’s history, which show no forecast', async () => {
    const port = keeping()
    const team = await forecasting(port)

    await team.figureSet()
    await team.figureHistory()

    expect(port.sets).toEqual([])
  })

  test('are handed over for no screen without a forecast', async () => {
    const port = keeping()
    const team = await forecastingForTest({ browser: true, clock: { now: NOW }, figuresShown: port })

    expect((await team.milestoneForecastView()).kind).toBe('empty')
    expect(port.sets).toEqual([])
  })

  test('leave the forecast as it was where the port throws', async () => {
    const team = await forecasting({
      shown: () => {
        throw new Error('the port failed')
      },
    })
    const without = await forecasting()

    expect(await team.milestoneForecastView()).toEqual(await without.milestoneForecastView())
  })
})
