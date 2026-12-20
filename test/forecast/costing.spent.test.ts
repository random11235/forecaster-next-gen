import { describe, expect, test } from 'vitest'
import type { Choice, Ticket } from '../../src/connectors/connector.js'
import type { CostEdit, Forecasting, MarkedTicket } from '../../src/forecast/index.js'
import { CHECKOUT, checkoutFixture, forecastingForTest, pick, type ForecastingForTest } from './forecastingForTest.js'
import { edit, enter } from './forecastViewScenario.js'

// Seam B's wiring of a metered setup's spent so far (ticket #464): with a costing, the milestone query's read reaches
// back to the start date where that is earlier than its usual reach, read again when an earlier one is saved, and the
// forecast passes the milestone's tickets finished since the start date to the costing; none where the milestone isn't
// connected or its read is incomplete.

// Thursday 12 Nov; the read usually reaches back the fixed 26 weeks, to Thursday 14 May
const READ_AT = '2026-11-12T09:00:00Z'
const USUAL_REACH = '2026-05-14T09:00:00.000Z'
// a Monday, before the usual reach; the read reaches from the day before it, so no time zone loses a ticket of that day
const START = '2026-04-27'
const FROM_START = '2026-04-26T00:00:00.000Z'

const PAYMENTS: Choice = { kind: 'label', name: 'payments', query: 'label:"payments"' }

const OPEN: Ticket[] = [{ id: 'o1' }, { id: 'o2' }]
const FINISHED: Ticket[] = [
  // the day before the start date: not the milestone's
  { id: 'f0', finishedAt: '2026-04-26T10:00:00Z' },
  // after the start date, before the usual reach
  { id: 'f1', finishedAt: '2026-04-29T10:00:00Z' },
  { id: 'f2', finishedAt: '2026-10-20T10:00:00Z' },
]

const MARKER = 'Forecaster usage record v1'
const FIELDS = {
  version: 1,
  runId: 'run-1',
  timestamp: '2026-10-20T09:00:00Z',
  harness: 'claudeCode',
  harnessVersion: '2.1.0',
  effort: 'medium',
  models: [{ provider: 'anthropic', id: 'claude-opus-5-5', tokens: { input: 1_000_000, output: 0, cacheWrite: 0, cacheRead: 0 } }],
}
/** Ticket f2, with a usage record of the costed setup. */
const RECORDED: MarkedTicket = {
  id: 'f2',
  url: 'https://github.com/shop-team/shop/issues/2',
  finishedAt: '2026-10-20T10:00:00Z',
  comments: [`${MARKER}\n\n\`\`\`json\n${JSON.stringify(FIELDS, null, 2)}\n\`\`\`\n`],
}

const RANGE = (low: string, high = low) => ({ low, high })
const COSTED: CostEdit[] = [
  { kind: 'addSetup', harness: 'claudeCode', effort: 'medium', provider: 'anthropic', model: 'claude-opus-5-5' },
  { kind: 'setUsage', setup: 1, usage: { input: RANGE('1000000'), output: RANGE('0'), cacheWrite: RANGE('0'), cacheRead: RANGE('0') } },
  { kind: 'setPrices', setup: 1, prices: { input: '1', output: '1', cacheWrite: '1', cacheRead: '1' } },
  { kind: 'costWith', setup: 1 },
]

/** An open spec, its record shared usage not yet spread over its leaves: the milestone's o1 and o2, and another's. */
const SPEC: MarkedTicket = {
  id: 's1',
  url: 'https://github.com/shop-team/shop/issues/9',
  comments: [`${MARKER}\n\n\`\`\`json\n${JSON.stringify({ ...FIELDS, runId: 'run-spec' }, null, 2)}\n\`\`\`\n`],
  leaves: [{ id: 'o1' }, { id: 'o2' }, { id: 'x1' }],
}

/** A team connected to GitHub, its milestone started on `START` with 30 tickets at 3–8 a week, costed with setup 1 unless not `costing`. */
async function connectedTeam({ costing = true, incomplete = false, setupOpen = false, spec = false } = {}): Promise<ForecastingForTest> {
  const fixture = { ...checkoutFixture(), commented: spec ? [RECORDED, SPEC] : [RECORDED] }
  fixture.reads[CHECKOUT.query] = { tickets: [...OPEN, ...FINISHED], incomplete }
  const team = await forecastingForTest({ costing, connected: true, fixture, clock: { now: READ_AT }, setupOpen })
  await enter(team, { startDate: START, ticketsRemaining: '30' }, { low: '3', high: '8' })
  if (costing) for (const each of COSTED) await team.submit({ form: 'cost', edit: each })
  return team
}

async function spent(team: Pick<Forecasting, 'milestoneForecastView'>) {
  const view = await team.milestoneForecastView()
  if (view.kind !== 'forecast' || view.cost?.kind !== 'costed' || view.cost.billing !== 'metered') throw new Error('no metered cost')
  return view.cost.spent
}

describe('with a costing, the milestone query’s read', () => {
  test('reaches back to the start date, earlier than its usual reach', async () => {
    const team = await connectedTeam()

    await pick(team, READ_AT)

    expect(team.calls.since).toEqual([FROM_START])
  })

  test('reaches as usual where the start date is later', async () => {
    const team = await connectedTeam()
    await edit(team, { kind: 'setMilestone', name: 'Checkout v2', startDate: '2026-10-05', ticketsRemaining: '30' })

    await pick(team, READ_AT)

    expect(team.calls.since).toEqual([USUAL_REACH])
  })

  test('is read again from an earlier start date once one is saved', async () => {
    const team = await connectedTeam()
    await pick(team, READ_AT)
    team.calls.since = []

    await edit(team, { kind: 'setMilestone', name: 'Checkout v2', startDate: '2026-04-13', ticketsRemaining: '30' })

    expect(team.calls.since).toEqual(['2026-04-12T00:00:00.000Z'])
    // f0 too, finished since the new start date
    expect(await spent(team)).toMatchObject({ finished: 3, measured: 1 })
  })

  test('is read again from an earlier start date saved while setup is open, and kept by "Use these"', async () => {
    const team = await connectedTeam({ setupOpen: true })
    await pick(team, READ_AT)
    team.calls.since = []

    await edit(team, { kind: 'setMilestone', name: 'Checkout v2', startDate: '2026-04-13', ticketsRemaining: '30' })
    await team.submit({ form: 'setup', edit: { kind: 'useThese' } })

    expect(team.calls.since).toContain('2026-04-12T00:00:00.000Z')
    expect(await spent(team)).toMatchObject({ finished: 3, measured: 1 })
  })

  test('is read once from an earlier start date saved after Change, the draft holding no read of its own', async () => {
    const team = await connectedTeam()
    await pick(team, READ_AT)
    await team.submit({ form: 'setup', edit: { kind: 'change' } })
    team.calls.since = []

    await edit(team, { kind: 'setMilestone', name: 'Checkout v2', startDate: '2026-04-13', ticketsRemaining: '30' })

    expect(team.calls.since).toEqual(['2026-04-12T00:00:00.000Z'])
  })

  test('read as a candidate for comparable work, still reaches back to the start date', async () => {
    const team = await connectedTeam()
    await pick(team, READ_AT)

    await (await team.openCandidates()).read([CHECKOUT])

    expect(team.calls.since).toEqual([FROM_START, FROM_START])
    expect(await spent(team)).toMatchObject({ finished: 2, measured: 1 })
  })

  test('read as one of comparable work’s several picks, still reaches back to the start date', async () => {
    const team = await connectedTeam()
    await pick(team, READ_AT)
    team.calls.since = []
    team.calls.reads = []

    await pick(team, READ_AT, PAYMENTS, 'comparableWork')
    await pick(team, READ_AT, CHECKOUT, 'comparableWork')

    expect(team.calls.since[team.calls.reads.lastIndexOf(CHECKOUT.query)]).toBe(FROM_START)
    expect(await spent(team)).toMatchObject({ finished: 2, measured: 1 })
  })

  test('failing at an earlier start date, the summary says why and offers to try again', async () => {
    const team = await connectedTeam()
    await pick(team, READ_AT)
    team.fails.token = true

    await edit(team, { kind: 'setMilestone', name: 'Checkout v2', startDate: '2026-04-13', ticketsRemaining: '30' })

    expect((await team.inputsScreen()).setup).toMatchObject({
      kind: 'summary',
      flags: [{ flag: expect.stringContaining('keychain couldn’t be used, so nothing was read and the last read stays in use') }],
    })
  })
})

describe('the milestone’s finished tickets', () => {
  test('since the start date reach the costing, those with records costed from them', async () => {
    const team = await connectedTeam()

    await pick(team, READ_AT)

    // f1 and f2, f2 with a record of the costed setup
    expect(await spent(team)).toMatchObject({ finished: 2, measured: 1 })
  })

  test('reach it with its open tickets, which take their shares of shared usage not yet spread', async () => {
    const team = await connectedTeam({ spec: true })

    await pick(team, READ_AT)

    // the spec's 1M tokens at $1 a million, a third each to o1, o2 and x1
    expect(await spent(team)).toMatchObject({ shared: { tickets: 2, dollars: 2 / 3 } })
  })

  test('reach it not at all from a read that is incomplete', async () => {
    const team = await connectedTeam({ incomplete: true })

    await pick(team, READ_AT)

    expect(await spent(team)).toBeUndefined()
  })

  test('reach it not at all from a read that doesn’t reach back to the start date', async () => {
    const team = await connectedTeam()
    await pick(team, READ_AT)
    // the start date moved earlier while the tracker is out of reach: the read kept stops short of it
    team.fixture.reads = {}
    team.fails.token = true

    await edit(team, { kind: 'setMilestone', name: 'Checkout v2', startDate: '2026-04-13', ticketsRemaining: '30' })

    expect(await spent(team)).toBeUndefined()
  })

  test('reach it not at all for a milestone that isn’t connected', async () => {
    const team = await forecastingForTest({ costing: true, browser: true, clock: { now: READ_AT } })
    await enter(team, { startDate: START, ticketsRemaining: '30' }, { low: '3', high: '8' })
    for (const each of COSTED) await team.submit({ form: 'cost', edit: each })

    expect(await spent(team)).toBeUndefined()
  })
})
