import { beforeEach, describe, expect, test } from 'vitest'
import type { Choice, Ticket } from '../../src/connectors/connector.js'
import type { InputsEdit } from '../../src/forecast/index.js'
import { finishedInWeeks as finishedInWeeksOf } from '../trackerScenario.js'
import { CHECKOUT, checkoutFixture, CONNECTIONS, forecastingForTest, pick, type ForecastingForTest, readingShown } from './forecastingForTest.js'

// Pace falling back to the milestone's own (#521): with comparable work finishing no tickets in the periods read, the
// milestone's own is the pace basis, and wherever pace is shown, it says so, and why.

// Thursday 12 Nov; the last 8 of the 25 whole weeks the fixed reach (#516) reads, the current one, of 9 Nov, left out
const READ_AT = '2026-11-12T09:00:00Z'
const WEEKS = ['2026-09-14', '2026-09-21', '2026-09-28', '2026-10-05', '2026-10-12', '2026-10-19', '2026-10-26', '2026-11-02']
const finishedInWeeks = (counts: number[], prefix?: string): Ticket[] => finishedInWeeksOf(WEEKS, counts, prefix)

const SPIKE: Choice = { kind: 'label', name: 'spike', query: 'label:"spike"' }
const BUGS: Choice = { kind: 'label', name: 'bugs', query: 'label:"bugs"' }

const FELL_BACK = 'Pace is the milestone’s own: comparable work (spike) finished no tickets in the 25 weeks read, so its pace can’t be the basis.'

let team: ForecastingForTest

beforeEach(async () => {
  team = await forecastingForTest({ fixture: checkoutFixture([{ id: 'o1' }, ...finishedInWeeks([0, 0, 1, 2, 0, 3, 1, 2])]) })
  await team.submit({ form: 'connection', edit: CONNECTIONS.github })
  team.fixture.milestoneChoices = [
    { kind: 'milestone', choices: [CHECKOUT], pastLimit: false },
    { kind: 'label', choices: [SPIKE, BUGS], pastLimit: false },
  ]
  const edit = (edit: InputsEdit) => team.submit({ form: 'inputs', edit })
  await edit({ kind: 'setMilestone', name: 'Checkout v2', startDate: '2026-09-14', ticketsRemaining: '30' })
  await edit({ kind: 'setCadence', cadenceDays: '7' })
  await edit({ kind: 'setPaceMode', paceMode: 'tracker' })
  await pick(team, READ_AT)
})

/** Comparable work, `choice`, reads `tickets`, picked at the read. */
async function comparableWork(choice: Choice, tickets: Ticket[]): Promise<void> {
  team.fixture.reads[choice.query] = { tickets, incomplete: false }
  await pick(team, READ_AT, choice, 'comparableWork')
}

const reading = async () => readingShown((await team.inputsScreen()).inputs.milestone.trackerPace)

describe('comparable work finishing no tickets in the periods read', () => {
  beforeEach(async () => {
    await comparableWork(SPIKE, [{ id: 'spike-open' }])
  })

  test('the Inputs screen’s pace says it is the milestone’s own, and why', async () => {
    expect(await reading()).toMatchObject({ counts: [1, 2, 0, 3, 1, 2], fellBack: FELL_BACK })
  })

  test('the forecast’s pace says so too', async () => {
    expect(await team.milestoneForecastView()).toMatchObject({ kind: 'forecast', pace: { source: 'tracker', said: { fellBack: FELL_BACK } } })
  })
})

test('at a 2-week cadence, the periods read are sprints', async () => {
  await team.submit({ form: 'inputs', edit: { kind: 'setCadence', cadenceDays: '14' } })
  await comparableWork(SPIKE, [{ id: 'spike-open' }])

  expect(await reading()).toMatchObject({
    fellBack: 'Pace is the milestone’s own: comparable work (spike) finished no tickets in the 12 sprints read, so its pace can’t be the basis.',
  })
})

test('with two picks, it names both', async () => {
  team.fixture.reads[`${SPIKE.query} OR ${BUGS.query}`] = { tickets: [{ id: 'spike-open' }], incomplete: false }
  await comparableWork(SPIKE, [{ id: 'spike-open' }])
  await comparableWork(BUGS, [])

  expect(await reading()).toMatchObject({
    fellBack: 'Pace is the milestone’s own: comparable work (spike, bugs) finished no tickets in the 25 weeks read, so its pace can’t be the basis.',
  })
})

test('with comparable work finishing tickets, pace is its own, and nothing says it fell back', async () => {
  await comparableWork(SPIKE, [{ id: 'spike-open' }, ...finishedInWeeks([1, 1, 1, 1, 1, 1, 1, 1], 'spike')])

  expect(await reading()).toMatchObject({ counts: [1, 1, 1, 1, 1, 1, 1, 1], fellBack: undefined })
  const view = await team.milestoneForecastView()
  expect(view.kind === 'forecast' && view.pace.source === 'tracker' && view.pace.said.fellBack).toBeUndefined()
})

test('comparable work, open, finishing only before the last 8 weeks read, stays the basis: its 8 quiet weeks', async () => {
  await comparableWork(SPIKE, [{ id: 'spike-open' }, { id: 's1', finishedAt: '2026-07-22T10:00:00Z' }, { id: 's2', finishedAt: '2026-08-05T10:00:00Z' }])

  expect(await reading()).toMatchObject({ counts: [0, 0, 0, 0, 0, 0, 0, 0], fellBack: undefined })
})

test('with no comparable work, nothing says pace fell back', async () => {
  expect(await reading()).toMatchObject({ fellBack: undefined })
})
