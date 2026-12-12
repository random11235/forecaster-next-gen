import { beforeEach, describe, expect, test } from 'vitest'
import type { InputsEdit } from '../../src/forecast/index.js'
import { finishedInWeeks } from '../trackerScenario.js'
import { CHECKOUT, checkoutFixture, CONNECTIONS, forecastingForTest, pick, TEAM, type ForecastingForTest } from './forecastingForTest.js'

// A cadence saved before #516 capped it at 14 days: kept as saved, but pace from the tracker, which reads only the
// fixed 26 weeks, says it is over the limit, wherever pace is shown, until a cadence of at most 14 days is saved.

const READ_AT = '2026-11-12T09:00:00Z'
const WEEKS = ['2026-09-14', '2026-09-21', '2026-09-28', '2026-10-05', '2026-10-12', '2026-10-19', '2026-10-26', '2026-11-02']

const OVER = 'The cadence is 21 days, over the 14-day limit: pace reads only 26 weeks, too few for its 8 sprints. Enter a cadence of at most 14 days.'

let team: ForecastingForTest
const edit = (edit: InputsEdit) => team.submit({ form: 'inputs', edit })

/** The pace the Comparable work step leads with, setup reopened to show it. */
async function stepPace() {
  await team.submit({ form: 'setup', edit: { kind: 'change' } })
  const { step } = await team.inputsScreen({ step: 'comparableWork' })
  return step?.kind === 'comparableWorkStep' ? step.pace : undefined
}

beforeEach(async () => {
  team = await forecastingForTest({ fixture: checkoutFixture([{ id: 'o1' }, ...finishedInWeeks(WEEKS, [1, 2, 1, 3, 1, 2, 1, 2])]) })
  await team.submit({ form: 'connection', edit: CONNECTIONS.github })
  await edit({ kind: 'setMilestone', name: 'Checkout v2', startDate: '2026-06-01', ticketsRemaining: '30' })
  await edit({ kind: 'setPaceMode', paceMode: 'tracker' })
  await pick(team, READ_AT)
  // as saved before the cap: no Inputs form saves it now
  const saved = team.storage.milestoneInputs(TEAM)
  if (saved) team.storage.saveMilestoneInputs({ ...saved, cadenceDays: 21 })
})

describe('a saved cadence over 14 days, with pace from the tracker', () => {
  test('the Inputs screen keeps it, and says beside pace that it is over the limit', async () => {
    const { milestone } = (await team.inputsScreen()).inputs
    expect(milestone.cadenceDays).toBe(21)
    expect(milestone.notes).toContainEqual({ input: 'pace', message: OVER })
  })

  test('the Comparable work step says it too, beside the pace it leads with', async () => {
    expect((await stepPace())?.said.overLimit).toBe(OVER)
  })

  test('Check’s pace row says it too, beside the tracker’s pace', async () => {
    await team.submit({ form: 'setup', edit: { kind: 'change' } })
    const setup = (await team.inputsScreen({ step: 'check' })).setup

    expect(setup?.kind === 'steps' && setup.check?.pace).toMatchObject({ reading: expect.anything(), said: { overLimit: OVER } })
  })

  test('the candidates for comparable work say it too, above their strips', async () => {
    const candidates = await (await team.openCandidates()).read([CHECKOUT])

    expect(candidates.overLimit).toBe(OVER)
  })

  test('the forecast stops, saying so', async () => {
    expect(await team.milestoneForecastView()).toMatchObject({ kind: 'problems', problems: [{ input: 'pace', message: OVER }] })
  })

  test('saving a cadence of at most 14 days clears it', async () => {
    await edit({ kind: 'setCadence', cadenceDays: '14' })

    expect((await team.inputsScreen()).inputs.milestone.notes).not.toContainEqual(expect.objectContaining({ message: OVER }))
    const pace = await stepPace()
    expect(pace?.inUse).toBeDefined()
    expect(pace?.said).not.toHaveProperty('overLimit')
    const setup = (await team.inputsScreen({ step: 'check' })).setup
    expect(setup?.kind === 'steps' && setup.check?.pace.said).not.toHaveProperty('overLimit')
    expect(await (await team.openCandidates()).read([CHECKOUT])).not.toHaveProperty('overLimit')
  })
})

test('with pace from the range, which reads nothing, nothing says so', async () => {
  await edit({ kind: 'setPaceMode', paceMode: 'range' })

  expect((await team.inputsScreen()).inputs.milestone.notes).not.toContainEqual(expect.objectContaining({ message: OVER }))
})
