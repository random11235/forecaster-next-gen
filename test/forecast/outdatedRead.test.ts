import { describe, expect, test } from 'vitest'
import { CHECKOUT, checkoutFixture, forecastingForTest, pick, TEAM, type ForecastingForTest } from './forecastingForTest.js'

// Seam B: a read saved by a release before #524 (marked outdated as the file opens, migration step 24) holds tickets
// closed as not planned as finished, reaches back less than the fixed reach, and says no choices; the Inputs screen
// says so and offers Read again, whose read is never outdated.

const READ_AT = '2026-11-12T09:00:00Z'
const OUTDATED =
  'The last read was made by an earlier version of the Forecaster, which counted tickets closed as not planned as finished and read less far back. Read again to bring it up to date.'

/** A team connected to GitHub, its milestone read at `READ_AT`, that read then marked outdated, as step 24 marks one. */
async function outdatedTeam(): Promise<ForecastingForTest> {
  const fixture = checkoutFixture()
  fixture.reads[CHECKOUT.query] = { tickets: [{ id: 'o1' }], incomplete: false }
  const team = await forecastingForTest({ connected: true, fixture, clock: { now: READ_AT } })
  await pick(team, READ_AT)
  const query = { teamId: TEAM, query: CHECKOUT.query }
  const read = team.storage.savedRead(query)
  if (!read) throw new Error('no read')
  team.storage.saveRead(query, { ...read, outdated: true })
  return team
}

async function flags(team: ForecastingForTest): Promise<string[]> {
  const { setup } = await team.inputsScreen()
  if (setup?.kind !== 'summary') throw new Error('no summary')
  return setup.flags.map(({ flag }) => flag)
}

describe('an outdated read', () => {
  test('the summary says so, offering Read again', async () => {
    expect(await flags(await outdatedTeam())).toEqual([OUTDATED])
  })

  test('read again, the summary no longer says so', async () => {
    const team = await outdatedTeam()

    await team.submit({ form: 'readAgain' })

    expect(await flags(team)).toEqual([])
  })
})
