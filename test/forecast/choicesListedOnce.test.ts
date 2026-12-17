import { describe, expect, test } from 'vitest'
import type { Choice } from '../../src/connectors/connector.js'
import { CONNECTIONS, forecastingForTest } from './forecastingForTest.js'
import { checkout, connected, edit, FIXTURE, onComparableWork, payments, stepView } from './queryStepScenario.js'

// The milestone choices listed at most once across a submit and the screen it redirects to (#572): the POST that lists
// them hands them on to the GET that follows, and the editing view, which shows no lists, lists none.

const cardPayments: Choice = { kind: 'epic', name: 'Card payments', query: 'parent-issue:shop-team/shop#140' }
const WITH_EPICS = {
  ...FIXTURE,
  milestoneChoices: [
    ...(Array.isArray(FIXTURE.milestoneChoices) ? FIXTURE.milestoneChoices : []),
    { kind: 'epic' as const, choices: [cardPayments], pastLimit: false },
  ],
  reads: { ...FIXTURE.reads, [cardPayments.query]: { tickets: [{ id: 'e1', finishedAt: '2026-11-01T10:00:00Z' }], incomplete: false } },
}

describe('Enter in a query step’s query', () => {
  test('in the Milestone step, the choices are listed once, by the POST, and not by the editing view it leads to', async () => {
    const team = await connected()

    await team.submit({ form: 'stepQuery', step: 'milestone', edit: edit('label:"bug" OR milestone:"Payments v2"') })
    const view = await stepView(team, '', { editing: true })

    expect(team.calls.choices).toBe(1)
    expect(view).toMatchObject({ lists: [], editing: { typed: 'label:"bug" OR milestone:"Payments v2"' } })
  })

  test('in the Comparable work step, a parent-issue query lists the choices once across the POST and the editing view', async () => {
    const team = await connected(WITH_EPICS)
    onComparableWork(team)

    await team.submit({ form: 'stepQuery', step: 'comparableWork', edit: edit(cardPayments.query) })
    await stepView(team, '', { editing: true }, 'comparableWork')

    expect(team.calls.choices).toBe(1)
  })

  test('back to finding, the step lists its choices afresh', async () => {
    const team = await connected()
    await team.submit({ form: 'stepQuery', step: 'milestone', edit: edit('label:"bug" OR milestone:"Payments v2"') })
    await stepView(team, '', { editing: true })

    const view = await stepView(team)

    expect(team.calls.choices).toBe(2)
    expect(view.lists.map((list) => list.choices)).toEqual([[checkout], [{ kind: 'label', name: 'repayments', query: 'label:"repayments"' }]])
  })

  test('a listing that failed is not handed on: the next call lists afresh', async () => {
    const team = await connected({ ...FIXTURE })
    team.fixture.milestoneChoices = { failure: 'unavailable' }
    await team.submit({ form: 'stepQuery', step: 'milestone', edit: edit('label:"bug" OR milestone:"Payments v2"') })
    team.fixture.milestoneChoices = FIXTURE.milestoneChoices

    const list = await team.searchedChoiceList('milestone', '', 'milestone')

    expect(team.calls.choices).toBe(2)
    expect(list).toEqual({ kind: 'milestone', choices: [payments, checkout], searchedInTracker: false })
  })
})

describe('Connect, and Change repo', () => {
  test('Connect lists the choices once, to check the connection, and the Milestone step it leads to shows them', async () => {
    const team = await forecastingForTest({ fixture: FIXTURE, setupOpen: true })

    expect(await team.submit({ form: 'connection', edit: CONNECTIONS.github })).toEqual({ kind: 'saved', next: { kind: 'step', step: 'milestone' } })
    const view = await stepView(team)

    expect(team.calls.choices).toBe(1)
    expect(view.lists.map((list) => list.choices)).toEqual([[payments, checkout], expect.any(Array)])
  })

  test('Change repo lists the new repo’s choices once across the POST and the step it leads to', async () => {
    const team = await connected()

    await team.submit({ form: 'connection', edit: { ...CONNECTIONS.github, repo: 'shop-team/payments', token: '' } })
    await stepView(team)

    expect(team.calls.choices).toBe(1)
    expect(team.calls.built.map(({ connection }) => connection)).toContainEqual({ tracker: 'github', owner: 'shop-team', repo: 'payments' })
  })

  test('the choices Connect listed serve only the next call: the step opened again lists them afresh', async () => {
    const team = await forecastingForTest({ fixture: FIXTURE, setupOpen: true })
    await team.submit({ form: 'connection', edit: CONNECTIONS.github })
    await stepView(team)

    await stepView(team)

    expect(team.calls.choices).toBe(2)
  })

  test('the next call long after lists them afresh', async () => {
    const team = await forecastingForTest({ fixture: FIXTURE, setupOpen: true })
    await team.submit({ form: 'connection', edit: CONNECTIONS.github })
    team.at('2026-11-12T09:05:00Z')

    await stepView(team)

    expect(team.calls.choices).toBe(2)
  })

  test('the keychain failing after Connect still says so, listing nothing', async () => {
    const team = await forecastingForTest({ fixture: FIXTURE, setupOpen: true })
    await team.submit({ form: 'connection', edit: CONNECTIONS.github })
    team.fails.token = true

    const view = await stepView(team)

    expect(view.choicesFailure).toMatch(/keychain/)
    expect(team.calls.choices).toBe(1)
  })
})
