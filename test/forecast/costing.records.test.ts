import { describe, expect, test } from 'vitest'
import type { MarkedTicket } from '../../src/forecast/index.js'
import { checkoutFixture, forecastingForTest, pick, type ForecastingForTest } from './forecastingForTest.js'
import { setup } from './setupScenario.js'

// Seam B's wiring of usage records (ticket #461): forecast/ reads the tracker's marked comments through the team's
// connection, with each marker the costing names, at most 200 tickets, with the milestone's reads and on "Read records
// again", and hands them to the costing; the browser build reads none.

const READ_AT = '2026-11-12T09:05:00Z'
const MARKER = 'Forecaster usage record v1'
const FIELDS = {
  version: 1,
  runId: 'run-1',
  timestamp: '2026-11-10T09:00:00Z',
  harness: 'claudeCode',
  harnessVersion: '2.1.0',
  effort: 'medium',
  models: [{ provider: 'anthropic', id: 'claude-opus-5-5', tokens: { input: 1, output: 2, cacheWrite: 3, cacheRead: 4 } }],
}
const RECORDED: MarkedTicket = {
  id: 'I_7',
  url: 'https://github.com/shop-team/shop/issues/7',
  finishedAt: '2026-11-10T10:00:00Z',
  comments: [`${MARKER}\n\n\`\`\`json\n${JSON.stringify(FIELDS, null, 2)}\n\`\`\`\n`, 'Looks good to me.'],
}

/** A costing team connected to GitHub, whose tracker holds one finished ticket with a usage record. */
async function recordingTeam(options: { costing?: boolean; setupOpen?: boolean } = {}): Promise<ForecastingForTest> {
  const fixture = { ...checkoutFixture(), commented: [RECORDED] }
  return forecastingForTest({ costing: options.costing ?? true, connected: true, fixture, setupOpen: options.setupOpen ?? false })
}

const records = async (team: ForecastingForTest) => (await team.agentSetupsView()).records

describe('with a costing, usage records are read', () => {
  test('with a query edit’s read, with each marker the costing names, at most 200 tickets, and reach the costing', async () => {
    const team = await recordingTeam()

    await pick(team, READ_AT)

    expect(team.calls.marked).toEqual([
      { marker: MARKER, cap: 200 },
      { marker: 'Forecaster usage record v2', cap: 200 },
    ])
    expect(await records(team)).toMatchObject({ readAt: READ_AT, unmatched: 1, unreadable: { count: 0, tickets: [] } })
  })

  test('with Read again on setup’s summary', async () => {
    const team = await recordingTeam()
    await pick(team, READ_AT)
    team.calls.marked = []

    await team.submit({ form: 'readAgain' })

    expect(team.calls.marked).toHaveLength(2)
  })

  test('with setup’s “Use these”', async () => {
    const team = await recordingTeam({ setupOpen: true })
    await pick(team, READ_AT)
    team.calls.marked = []

    await setup(team, { kind: 'useThese' })

    expect(team.calls.marked).toHaveLength(2)
  })

  test('with “Read records again” on Agent setups, which opens next', async () => {
    const team = await recordingTeam()

    const outcome = await team.submit({ form: 'cost', edit: { kind: 'readRecords' } })

    expect(outcome).toEqual({ kind: 'saved', next: { kind: 'agentSetups', opening: {} } })
    expect(team.calls.marked).toHaveLength(2)
    expect((await records(team))?.unmatched).toBe(1)
  })

  test('not connected, the read fails saying so', async () => {
    const team = await forecastingForTest({ costing: true })

    await team.submit({ form: 'cost', edit: { kind: 'readRecords' } })

    expect((await records(team))?.failed?.reason).toBe('no tracker is connected')
  })
})

test('without a costing, the milestone’s reads read no records', async () => {
  const team = await recordingTeam({ costing: false })

  await pick(team, READ_AT)
  await team.submit({ form: 'readAgain' })

  expect(team.calls.marked).toEqual([])
})

test('the browser build reads no records, and its Agent setups shows none', async () => {
  const team = await recordingTeam()
  const browser = team.browserBuild()

  await browser.submit({ form: 'cost', edit: { kind: 'readRecords' } })

  expect(team.calls.marked).toEqual([])
  expect((await browser.agentSetupsView()).records).toBeUndefined()
})
