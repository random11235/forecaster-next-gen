import { describe, expect, test } from 'vitest'
import { mediumGrowth } from './forecastingForTest.js'
import { TODAY, newTeam, enter, view, inputsScreenView } from './forecastViewScenario.js'

// Seam B: a start date gone by. Tickets remaining are today's, so the forecast starts today, saying so (#466).

describe('a start date in the past', () => {
  test('is stated as such, with the exact number of days before today, naming the start date', async () => {
    const team = await newTeam()

    await enter(team, { startDate: '2026-05-24', ticketsRemaining: '100' }, { low: '4', high: '8' })

    expect(await view(team)).toMatchObject({
      warnings: [{ input: 'startDate', message: "Start date is 92 days before today; the forecast starts today, from today's tickets remaining." }],
    })
  })

  test.each(['2026-08-24', '2026-08-25'])('a start date of today or later, %s, has no note', async (startDate) => {
    const team = await newTeam()

    await enter(team, { startDate, ticketsRemaining: '100' }, { low: '4', high: '8' })

    expect(await view(team)).toMatchObject({ warnings: [] })
  })

  test('a start date the day before today says 1 day', async () => {
    const team = await newTeam()

    await enter(team, { startDate: '2026-08-23', ticketsRemaining: '100' }, { low: '4', high: '8' })

    expect(await view(team)).toMatchObject({
      warnings: [{ input: 'startDate', message: "Start date is 1 day before today; the forecast starts today, from today's tickets remaining." }],
    })
  })
})

describe('a start date in the past, on the Inputs screen', () => {
  test('shows the same note beside the start date', async () => {
    const team = await newTeam()

    await enter(team, { startDate: '2026-05-24', ticketsRemaining: '100' }, { low: '4', high: '8' })

    expect((await inputsScreenView(team)).milestone.notes).toEqual([
      { input: 'startDate', message: "Start date is 92 days before today; the forecast starts today, from today's tickets remaining." },
    ])
  })
})

describe('a forecast from a start date in the past', () => {
  test('starts today, from today’s tickets remaining: 10 tickets at exactly 5 a week finish 2 weeks after it', async () => {
    const team = await newTeam()
    mediumGrowth(team, { low: 1, high: 1 })

    // started on 3 Aug, three weeks before today; the 10 tickets are what is left today
    await enter(team, { startDate: '2026-08-03', ticketsRemaining: '10' }, { low: '5', high: '5' })

    expect(await view(team)).toMatchObject({
      startDate: TODAY,
      dates: [50, 70, 85, 95].map((percent) => ({ percent, date: '2026-09-07' })),
      horizonDate: '2029-08-20',
      finishGraph: {
        bars: [
          { period: 0, date: TODAY, share: 0, finishedBy: 0, capacity: 100 },
          { period: 1, date: '2026-08-31', share: 0, finishedBy: 0, capacity: 100 },
          { period: 2, date: '2026-09-07', share: 1, finishedBy: 1, capacity: 100 },
        ],
      },
    })
  })

  test('no date is before today', async () => {
    const team = await newTeam()

    await enter(team, { startDate: '2026-03-02', ticketsRemaining: '40' }, { low: '4', high: '8' })

    const forecast = await view(team)
    expect(forecast.kind === 'forecast' && forecast.dates.filter(({ date }) => date !== null && date < TODAY)).toEqual([])
  })

  test('never finishing, its dates are later than the horizon counted from today', async () => {
    const team = await newTeam()

    await enter(team, { startDate: '2026-05-24', ticketsRemaining: '10' }, { low: '0', high: '0' })

    expect(await view(team)).toMatchObject({
      dates: [50, 70, 85, 95].map((percent) => ({ percent, date: null })),
      horizonDate: '2029-08-20',
    })
  })
})
