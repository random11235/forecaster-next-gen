import { describe, expect, test } from 'vitest'
import { forecastingForTest, type ForecastingForTest } from './forecastingForTest.js'

// Seam B: a new cadence saved clears the typed counts, which were counts of the old periods, and the Inputs screen
// says so (#522, ADR 0007).

const TYPED_WEEKLY = '2, 4, 6, 8, 4, 5, 3, 3, 0, 5'

/** The team's handle with a milestone and counts typed weekly; connected to GitHub when `connected`, else the browser build. */
async function typedWeekly({ connected = false } = {}): Promise<ForecastingForTest> {
  const team = await forecastingForTest(connected ? { connected: true } : { browser: true })
  await team.submit({ form: 'inputs', edit: { kind: 'setMilestone', name: 'Checkout v2', startDate: '2026-11-02', ticketsRemaining: '40' } })
  await team.submit({ form: 'inputs', edit: { kind: 'setPaceCounts', counts: TYPED_WEEKLY } })
  await team.submit({ form: 'inputs', edit: { kind: 'setPaceMode', paceMode: 'counts' } })
  return team
}

const cadence = (cadenceDays: string) => ({ form: 'inputs', edit: { kind: 'setCadence', cadenceDays } }) as const

describe('a new cadence clears the typed counts', () => {
  test('saved in place, the counts are cleared and the Inputs screen says why, offering GitHub', async () => {
    const team = await typedWeekly({ connected: true })

    const submitted = await team.submit(cadence('3'), { inPlace: true })

    expect(submitted).toMatchObject({
      kind: 'savedInPlace',
      view: {
        inputs: {
          milestone: { cadenceDays: 3, paceCounts: [] },
          countsCleared: 'Typed counts cleared: 10 were counts of weeks, and the cadence is now 3 days. Type counts of 3-day sprints, or follow GitHub.',
        },
      },
    })
  })

  test('the same cadence saved again clears nothing and says nothing', async () => {
    const team = await typedWeekly({ connected: true })

    const submitted = await team.submit(cadence('7'), { inPlace: true })

    expect(submitted).toMatchObject({ kind: 'savedInPlace', view: { inputs: { milestone: { cadenceDays: 7, paceCounts: [2, 4, 6, 8, 4, 5, 3, 3, 0, 5] } } } })
    expect(submitted.kind === 'savedInPlace' && submitted.view.inputs.countsCleared).toBeUndefined()
  })

  test('saved by its button, it goes to the Inputs screen naming what was cleared, which that screen says; in the browser build, offering the range', async () => {
    const team = await typedWeekly()

    const submitted = await team.submit(cadence('14'))

    const countsCleared = { counts: 10, typedAtDays: 7 }
    expect(submitted).toEqual({ kind: 'saved', next: { kind: 'screen', screen: 'inputs', countsCleared } })
    expect((await team.inputsScreen({ countsCleared })).inputs).toMatchObject({
      milestone: { cadenceDays: 14, paceCounts: [] },
      countsCleared:
        'Typed counts cleared: 10 were counts of weeks, and the cadence is now 14 days. Type counts of 14-day sprints, or switch pace to the range.',
    })
  })

  test('a cadence changed back doesn’t bring the counts back', async () => {
    const team = await typedWeekly()
    await team.submit(cadence('3'))

    const submitted = await team.submit(cadence('7'), { inPlace: true })

    expect(submitted).toEqual({
      kind: 'savedInPlace',
      view: expect.objectContaining({ inputs: expect.not.objectContaining({ countsCleared: expect.anything() }) }),
    })
    expect((await team.inputsScreen()).inputs.milestone.paceCounts).toEqual([])
  })

  test('with no counts typed, a new cadence clears nothing to say', async () => {
    const team = await forecastingForTest({ browser: true })
    await team.submit({ form: 'inputs', edit: { kind: 'setMilestone', name: 'Checkout v2', startDate: '2026-11-02', ticketsRemaining: '40' } })

    expect(await team.submit(cadence('14'))).toEqual({ kind: 'saved', next: { kind: 'screen', screen: 'inputs' } })
  })

  test('the notice is gone once counts are typed again, or the cadence is back where they were typed', async () => {
    const team = await typedWeekly()
    await team.submit(cadence('3'))
    const countsCleared = { counts: 10, typedAtDays: 7 }
    await team.submit({ form: 'inputs', edit: { kind: 'setPaceCounts', counts: '1, 2' } })

    expect((await team.inputsScreen({ countsCleared })).inputs.countsCleared).toBeUndefined()

    await team.submit({ form: 'inputs', edit: { kind: 'setPaceCounts', counts: '' } })
    await team.submit(cadence('7'))
    expect((await team.inputsScreen({ countsCleared })).inputs.countsCleared).toBeUndefined()
  })

  test('one count cleared, typed at 3 days, is said singly', async () => {
    const team = await typedWeekly()
    await team.submit(cadence('3'))
    await team.submit({ form: 'inputs', edit: { kind: 'setPaceCounts', counts: '4' } })

    const submitted = await team.submit(cadence('7'), { inPlace: true })

    expect(submitted).toMatchObject({
      view: {
        inputs: {
          countsCleared:
            'Typed counts cleared: 1 was a count of a 3-day period, and the cadence is now 7 days. Type counts of weeks, or switch pace to the range.',
        },
      },
    })
  })
})
