import { describe, expect, test } from 'vitest'
import type { CostEdit } from '../../src/forecast/index.js'
import { forecastingForTest } from './forecastingForTest.js'
import { enter } from './forecastViewScenario.js'

// Prices following models.dev (ticket #459), at Seam B: the wiring only. The forecast view carries the costing's
// warnings about the prices it is costed at, as the costing gives them.

const OPUS = { provider: 'anthropic', id: 'claude-opus-5-5', name: 'Claude Opus 5.5', prices: { input: 5, output: 25, cacheWrite: 6.25, cacheRead: 0.5 } }
const RANGE = (low: string, high: string) => ({ low, high })
const USAGE = { input: RANGE('20000', '60000'), output: RANGE('8000', '30000'), cacheWrite: RANGE('0', '0'), cacheRead: RANGE('600000', '1500000') }

describe('the forecast, with a costing', () => {
  test('carries the costing’s warnings about stale prices and a failed fetch', async () => {
    let failure: string | undefined
    const source = { read: async () => (failure === undefined ? { ok: true as const, models: [OPUS] } : { ok: false as const, reason: failure }) }
    const team = await forecastingForTest({ costing: source, browser: true, clock: { now: '2026-08-24T09:00:00Z' } })
    await enter(team, { startDate: '2026-09-01', ticketsRemaining: '40' }, { low: '3', high: '8' })
    await team.agentSetupsView()
    const edits: CostEdit[] = [
      { kind: 'addSetup', harness: 'claudeCode', effort: 'medium', provider: '', model: '', pick: 'anthropic/claude-opus-5-5' },
      { kind: 'setUsage', setup: 1, usage: USAGE },
      { kind: 'costWith', setup: 1 },
    ]
    for (const edit of edits) await team.submit({ form: 'cost', edit })
    team.at('2026-09-02T09:00:00Z')
    failure = 'models.dev answered 503'
    await team.submit({ form: 'cost', edit: { kind: 'fetchPrices' } })

    const view = await team.milestoneForecastView()

    expect(view.kind === 'forecast' && view.costWarnings).toEqual([
      { kind: 'stale', model: 'claude-opus-5-5', asOf: '2026-08-24T09:00:00Z' },
      { kind: 'fetchFailed', reason: 'models.dev answered 503' },
    ])
  })
})
