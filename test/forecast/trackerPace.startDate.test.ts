import { beforeEach, describe, expect, test } from 'vitest'
import type { Ticket } from '../../src/connectors/connector.js'
import type { InputsEdit } from '../../src/forecast/index.js'
import { finishedInWeeks as finishedInWeeksOf } from '../trackerScenario.js'
import { CHECKOUT, checkoutFixture, CONNECTIONS, forecastingForTest, pick, type ForecastingForTest, readingShown } from './forecastingForTest.js'

// Pace following the tracker from the milestone's own finished tickets, which count whenever they finished, whatever
// its start date (#636; till then, only in the periods since it, #405).

// Thursday 12 Nov, today; the read reaches back the fixed 26 weeks, to Thursday 14 May.
const READ_AT = '2026-11-12T09:00:00Z'
// a Monday, before the 8 weeks pace counts
const START = '2026-08-31'

// The 8 whole weeks pace counts, from Monday 14 Sep; the current week, of 9 Nov, is left out.
const WEEKS = ['2026-09-14', '2026-09-21', '2026-09-28', '2026-10-05', '2026-10-12', '2026-10-19', '2026-10-26', '2026-11-02']

/** Tickets finished `counts[i]` in the week of `WEEKS[i]`, on its Tuesday. */
const finishedInWeeks = (counts: number[]): Ticket[] => finishedInWeeksOf(WEEKS, counts)

const OPEN: Ticket[] = [{ id: 'o1' }, { id: 'o2' }, { id: 'o3' }]

let team: ForecastingForTest

beforeEach(async () => {
  team = await forecastingForTest({ fixture: checkoutFixture(OPEN) })
  await team.submit({ form: 'connection', edit: CONNECTIONS.github })
})

const submit = (edit: InputsEdit) => team.submit({ form: 'inputs', edit })

const inputs = async () => (await team.inputsScreen()).inputs

const forecast = () => team.milestoneForecastView()

/** Pace following GitHub, whose read of the milestone query finished `tickets`, the milestone started on `START`. */
async function following(tickets: Ticket[]): Promise<void> {
  team.fixture.reads[CHECKOUT.query] = { tickets: [...OPEN, ...tickets], incomplete: false }
  await submit({ kind: 'setMilestone', name: 'Checkout v2', startDate: START, ticketsRemaining: '30' })
  await submit({ kind: 'setCadence', cadenceDays: '7' })
  await pick(team, READ_AT)
  await submit({ kind: 'setPaceMode', paceMode: 'tracker' })
}

describe('the milestone’s own pace, whatever its start date (#636)', () => {
  test('a start date in the current week, as today’s is, still counts the weeks GitHub finished before it', async () => {
    await following(finishedInWeeks([3, 5, 6, 4, 7, 5, 6, 8]))

    await submit({ kind: 'setMilestone', name: 'Checkout v2', startDate: '2026-11-09', ticketsRemaining: '30' })

    expect(readingShown((await inputs()).milestone.trackerPace)).toMatchObject({
      counts: [3, 5, 6, 4, 7, 5, 6, 8],
      line: 'last 8 weeks · read 12 Nov 09:00',
    })
    expect(await forecast()).toMatchObject({ kind: 'forecast', pace: { source: 'tracker', counts: [3, 5, 6, 4, 7, 5, 6, 8] } })
  })

  test('a start date within the weeks read counts the weeks before it too', async () => {
    await following(finishedInWeeks([3, 5, 6, 4, 7, 5, 6, 8]))

    await submit({ kind: 'setMilestone', name: 'Checkout v2', startDate: '2026-10-05', ticketsRemaining: '30' })

    expect(readingShown((await inputs()).milestone.trackerPace)).toMatchObject({ counts: [3, 5, 6, 4, 7, 5, 6, 8], line: 'last 8 weeks · read 12 Nov 09:00' })
  })
})
