import { describe, expect, test } from 'vitest'
import type { Ticket } from '../../src/connectors/connector.js'
import pkg from '../../package.json' with { type: 'json' }
import type { Forecasting } from '../../src/forecast/index.js'
import { CHECKOUT, checkoutFixture, forecastingForTest, pick } from './forecastingForTest.js'
import { enter, newTeam } from './forecastViewScenario.js'

// Seam B: the figure set the export gives out (spec #627), gathered from the same forecast the Milestone forecast view
// is built from, so its dates and ticket counts are the view's.

/** The view's finish dates within the horizon and its tickets remaining, as figures. */
async function viewFigures(team: Pick<Forecasting, 'milestoneForecastView'>) {
  const view = await team.milestoneForecastView()
  if (view.kind !== 'forecast') throw new Error('no forecast')
  return [
    ...view.dates.flatMap(({ percent, date }) => (date === null ? [] : [{ figure: 'finishDate', percent, date }])),
    { figure: 'ticketsRemaining', count: view.ticketsRemaining },
  ]
}

describe('the figure set', () => {
  test('has the view’s finish date at each level and its tickets remaining, with the team, milestone and when', async () => {
    const team = await newTeam()
    await enter(team, { startDate: '2026-09-01', ticketsRemaining: '100' }, { low: '4', high: '8' })

    expect(await team.figureSet()).toEqual({
      at: '2026-08-24T09:00:00Z',
      day: '2026-08-24',
      team: 'My team',
      milestone: 'Checkout v2',
      release: pkg.version,
      logId: 1,
      figures: [
        { figure: 'finishDate', percent: 50, date: '2027-03-02' },
        { figure: 'finishDate', percent: 70, date: '2027-03-23' },
        { figure: 'finishDate', percent: 85, date: '2027-04-06' },
        { figure: 'finishDate', percent: 95, date: '2027-04-20' },
        { figure: 'ticketsRemaining', count: 100 },
      ],
    })
    expect((await team.figureSet())?.figures).toEqual(await viewFigures(team))
  })

  test('leaves out a finish date beyond the horizon', async () => {
    const team = await newTeam()
    await enter(team, { startDate: '2026-09-01', ticketsRemaining: '10' }, { low: '0', high: '0' })

    expect((await team.figureSet())?.figures).toEqual([{ figure: 'ticketsRemaining', count: 10 }])
  })

  test('is none without a forecast', async () => {
    expect(await (await newTeam()).figureSet()).toBeUndefined()
  })
})

describe('tickets finished', () => {
  const READ_AT = '2026-11-12T09:00:00Z'
  const TICKETS: Ticket[] = [
    { id: 'o1' },
    // before the start date: not the milestone's
    { id: 'f0', finishedAt: '2026-09-30T10:00:00Z' },
    { id: 'f1', finishedAt: '2026-10-06T10:00:00Z' },
    { id: 'f2', finishedAt: '2026-10-20T10:00:00Z' },
  ]

  async function connectedTeam(incomplete = false) {
    const fixture = checkoutFixture()
    fixture.reads[CHECKOUT.query] = { tickets: TICKETS, incomplete }
    const team = await forecastingForTest({ connected: true, fixture, clock: { now: READ_AT } })
    await pick(team, READ_AT)
    await enter(team, { startDate: '2026-10-05', ticketsRemaining: '30' }, { low: '3', high: '8' })
    return team
  }

  test('are the milestone’s finished since its start date, as the tracker gives them', async () => {
    const team = await connectedTeam()

    const figures = (await team.figureSet())?.figures

    expect(figures?.at(-1)).toEqual({ figure: 'ticketsFinished', count: 2 })
    expect(figures?.slice(0, -1)).toEqual(await viewFigures(team))
  })

  test('are left out where the tracker’s read is incomplete', async () => {
    const team = await connectedTeam(true)

    expect((await team.figureSet())?.figures.map(({ figure }) => figure)).not.toContain('ticketsFinished')
  })
})
