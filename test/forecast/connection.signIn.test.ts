import { describe, expect, test } from 'vitest'
import type { CannedFixture } from '../../src/connectors/canned.js'
import { finishedOn, open } from '../trackerScenario.js'
import { CHECKOUT, forecastingForTest, pick, submitInputs, TEAM, type ForecastingForTest } from './forecastingForTest.js'
import { github, refusal } from './connectionScenario.js'
import { stepView } from './queryStepScenario.js'

// The web build (#545; spec #399): the EM signs in with GitHub, and the backend holds the token, so the Connect step
// takes none and the page keeps none. A refusal is then of the sign-in, which signing in again mends.

const SIGN_IN_AGAIN =
  'GitHub refused the Forecaster’s sign-in: it has ended, or its access was taken back. Sign in with GitHub again; your setup and reads are kept.'

const signedIn = (fixture?: CannedFixture) => forecastingForTest({ signIn: true, setupOpen: true, ...(fixture && { fixture }) })

describe('signed in with GitHub', () => {
  test('connects a repo with no token, keeping none, and the Milestone step is next', async () => {
    const team = await signedIn()

    expect(await team.submit({ form: 'connection', edit: github('shop-team/shop', '') })).toMatchObject({ kind: 'saved' })
    expect(team.storage.connection(TEAM)).toEqual({ tracker: 'github', owner: 'shop-team', repo: 'shop' })
    expect(team.calls.built.map(({ connection }) => connection)).toEqual([{ tracker: 'github', owner: 'shop-team', repo: 'shop' }])
    expect(await team.secrets.read(TEAM, 'trackerToken')).toBeUndefined()
    expect((await team.inputsScreen()).setup).toMatchObject({ kind: 'steps', step: 'milestone' })
  })

  test('a connect GitHub refuses says to sign in again', async () => {
    const team = await signedIn({ milestoneChoices: { failure: 'unauthorised' }, reads: {} })

    expect(refusal(await team.submit({ form: 'connection', edit: github('shop-team/shop', '') }))).toBe(SIGN_IN_AGAIN)
    expect(team.storage.connection(TEAM)).toBeUndefined()
  })

  test('disconnects, with no token to forget', async () => {
    const team = await signedIn()
    await team.submit({ form: 'connection', edit: github('shop-team/shop', '') })

    expect(await team.submit({ form: 'connection', edit: { kind: 'disconnect' } })).toMatchObject({ kind: 'saved' })
    expect(team.storage.connection(TEAM)).toBeUndefined()
  })

  describe('Read again refused', () => {
    async function setUpAndRefused(failure: 'unauthorised' | 'notFound' = 'unauthorised'): Promise<ForecastingForTest> {
      const team = await signedIn({
        milestoneChoices: [{ kind: 'milestone', choices: [CHECKOUT], pastLimit: false }],
        reads: { [CHECKOUT.query]: { tickets: open(3), incomplete: false } },
      })
      await team.submit({ form: 'connection', edit: github('shop-team/shop', '') })
      await submitInputs(team, { kind: 'setMilestone', name: 'Checkout v2', startDate: '2026-11-02', ticketsRemaining: '30' })
      await pick(team, '2026-11-12T09:05:00Z')
      await team.submit({ form: 'setup', edit: { kind: 'useThese' } })
      team.fixture.reads[CHECKOUT.query] = { failure }
      team.at('2026-11-12T14:30:00Z')
      await team.submit({ form: 'readAgain' })
      return team
    }

    test('says to sign in again, offering it, the saved reads kept', async () => {
      const team = await setUpAndRefused()

      expect((await team.inputsScreen()).setup).toMatchObject({
        kind: 'summary',
        readOn: '12 Nov 09:05',
        failing: true,
        flags: [{ flag: SIGN_IN_AGAIN, change: 'signIn' }],
      })
      expect(team.storage.savedRead({ teamId: TEAM, query: CHECKOUT.query })).toMatchObject({ tickets: { length: 3 } })
    })

    test('the repo out of the sign-in’s reach says what to check, offering Change, not to sign in again', async () => {
      const team = await setUpAndRefused('notFound')

      expect((await team.inputsScreen()).setup).toMatchObject({
        kind: 'summary',
        flags: [
          {
            flag: 'GitHub won’t let the Forecaster read shop-team/shop for you. Check the repo’s name, that the Forecaster app is installed on it, and, if its organisation uses single sign-on, that your GitHub session there is active.',
            change: 'connect',
          },
        ],
      })
    })

    test('then read again, signed in once more, no longer says so', async () => {
      const team = await setUpAndRefused()
      team.fixture.reads[CHECKOUT.query] = { tickets: finishedOn('c', '2026-11-11', 1), incomplete: false }

      await team.submit({ form: 'readAgain' })

      expect((await team.inputsScreen()).setup).toMatchObject({ kind: 'summary', readOn: '12 Nov 14:30', flags: [] })
    })
  })

  test('a Milestone step whose choices GitHub refuses says to sign in again, offering it', async () => {
    const team = await signedIn({ milestoneChoices: [{ kind: 'milestone', choices: [CHECKOUT], pastLimit: false }], reads: {} })
    await team.submit({ form: 'connection', edit: github('shop-team/shop', '') })
    await stepView(team) // the step Connect leads to, on the choices it listed
    team.fixture.milestoneChoices = { failure: 'unauthorised' }

    expect(await stepView(team)).toMatchObject({ choicesFailure: SIGN_IN_AGAIN, choicesChange: 'signIn' })
  })

  test('a Milestone step whose choices GitHub can’t list just now says to try again, offering no sign-in', async () => {
    const team = await signedIn({ milestoneChoices: [{ kind: 'milestone', choices: [CHECKOUT], pastLimit: false }], reads: {} })
    await team.submit({ form: 'connection', edit: github('shop-team/shop', '') })
    await stepView(team) // the step Connect leads to, on the choices it listed
    team.fixture.milestoneChoices = { failure: 'unavailable' }

    const view = await stepView(team)

    expect(view.choicesFailure).toBe('The tracker couldn’t list what to pick from just now. Open the step again in a few minutes.')
    expect(view.choicesChange).toBeUndefined()
  })

  describe('a kind past the limit GitHub refuses', () => {
    // a fixture of its own each time, as a test changes what GitHub answers
    const pastLimit = (searchable?: CannedFixture['searchable']): CannedFixture => ({
      milestoneChoices: [{ kind: 'epic', choices: [], pastLimit: true }],
      reads: {},
      ...(searchable && { searchable }),
    })

    test('searched as the EM types says to sign in again, offering it', async () => {
      const team = await signedIn(pastLimit({ epic: { failure: 'unauthorised' } }))
      await team.submit({ form: 'connection', edit: github('shop-team/shop', '') })

      expect((await stepView(team, 'pay')).lists[0]).toMatchObject({ failure: SIGN_IN_AGAIN, failureChange: 'signIn' })
      expect(await team.searchedChoiceList('epic', 'pay', 'milestone')).toMatchObject({ failure: SIGN_IN_AGAIN, failureChange: 'signIn' })
    })

    test('listed again, the find box cleared, says to sign in again, offering it', async () => {
      const team = await signedIn(pastLimit())
      await team.submit({ form: 'connection', edit: github('shop-team/shop', '') })
      await stepView(team) // the step Connect leads to, on the choices it listed
      team.fixture.milestoneChoices = { failure: 'unauthorised' }

      expect(await team.searchedChoiceList('epic', '', 'milestone')).toMatchObject({ failure: SIGN_IN_AGAIN, failureChange: 'signIn' })
    })

    test('searched when GitHub can’t just now says to try again, offering no sign-in', async () => {
      const team = await signedIn(pastLimit({ epic: { failure: 'unavailable' } }))
      await team.submit({ form: 'connection', edit: github('shop-team/shop', '') })

      const list = await team.searchedChoiceList('epic', 'pay', 'milestone')

      expect(list?.failure).toBe('The tracker couldn’t search its epics just now. Try again in a few minutes.')
      expect(list?.failureChange).toBeUndefined()
    })
  })

  test('a candidate GitHub refuses to read says to sign in again', async () => {
    const team = await signedIn({
      milestoneChoices: [{ kind: 'milestone', choices: [CHECKOUT], pastLimit: false }],
      reads: { [CHECKOUT.query]: { failure: 'unauthorised' } },
    })
    await team.submit({ form: 'connection', edit: github('shop-team/shop', '') })

    const candidates = await (await team.openCandidates()).read([CHECKOUT])

    expect(candidates.groups[0]?.candidates[0]).toMatchObject({ failure: SIGN_IN_AGAIN })
  })
})
