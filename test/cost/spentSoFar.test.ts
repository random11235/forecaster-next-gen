import { describe, expect, test } from 'vitest'
import type { CostEdit, CostTrial, FinishedTicket, MarkedTicket, TokenKind } from '../../src/cost/index.js'
import { writeUsageComment, type UsageCommentV1 } from '../../src/cost/usageRecord.js'
import { costingForTest, type CostingForTest } from './costingForTest.js'

// A metered setup's spent so far (ticket #464): the milestone's finished tickets, those with records of the costed
// setup priced from their own tokens at today's prices, the rest estimated as their count × each trial's cost per
// ticket, read at each confidence level; none for a milestone that isn't connected.

type Tokens = Record<TokenKind, number>

const tokens = (input: number, output = 0): Tokens => ({ input, output, cacheWrite: 0, cacheRead: 0 })

/** A record of a Claude Code run at medium on Opus 5.5 using `used`, changed as `change` says. */
const record = (runId: string, used: Tokens, change: Partial<UsageCommentV1> = {}): string =>
  writeUsageComment({
    version: 1,
    runId,
    timestamp: '2026-12-01T10:00:00Z',
    harness: 'claudeCode',
    harnessVersion: '2.1.0',
    effort: 'medium',
    models: [{ provider: 'anthropic', id: 'claude-opus-5-5', tokens: used }],
    ...change,
  })

/** Issue `number`, finished on day `number` of December 2026. */
const finished = (number: number): FinishedTicket => ({ id: `I_${number}`, finishedAt: new Date(Date.UTC(2026, 11, number, 10)).toISOString() })
const marked = (number: number, comments: string[]): MarkedTicket => ({
  ...finished(number),
  url: `https://github.com/shop-team/shop/issues/${number}`,
  comments,
})

const range = (low: number, high = low) => ({ low: String(low), high: String(high) })
/** Input only, `low` to `high` tokens a ticket. */
const inputs = (low: number, high = low) => ({ input: range(low, high), output: range(0), cacheWrite: range(0), cacheRead: range(0) })
const ADD_OPUS: CostEdit = { kind: 'addSetup', harness: 'claudeCode', effort: 'medium', provider: 'anthropic', model: 'claude-opus-5-5' }
/** $1 per million tokens of each kind. */
const DOLLAR = { input: '1', output: '1', cacheWrite: '1', cacheRead: '1' }

/** Ten trials of one ticket each, so each trial's cost is its cost per ticket. */
const TRIALS: CostTrial[] = Array.from({ length: 10 }, (_, trial) => ({ remaining: 1, finishPeriod: trial + 1 }))

/** A costing costed with setup 1, Claude Code · claude-opus-5-5 · medium at $1 a million, typed as `usage`, with `records` read. */
async function costedWith(usage: ReturnType<typeof inputs>, records: MarkedTicket[] = []): Promise<CostingForTest> {
  const costing = costingForTest()
  const edits: CostEdit[] = [ADD_OPUS, { kind: 'setPrices', setup: 1, prices: DOLLAR }, { kind: 'setUsage', setup: 1, usage }, { kind: 'costWith', setup: 1 }]
  for (const edit of edits) await costing.submit(costing.context, edit)
  costing.marked = { ok: true, tickets: records, incomplete: false }
  await costing.readRecords(costing.context)
  return costing
}

async function shown(costing: CostingForTest, finishedTickets?: readonly FinishedTicket[]) {
  const cost = await costing.costForecast({
    context: costing.context,
    trials: TRIALS,
    seed: 7,
    startDate: '2026-11-30',
    periodDays: 7,
    maxPeriods: 12,
    percentiles: [50, 85, 95],
    ...(finishedTickets && { finished: finishedTickets }),
  })
  if (cost?.shown.kind !== 'costed' || cost.shown.billing !== 'metered') throw new Error('not costed, metered')
  return cost.shown
}

describe('a metered setup’s spent so far', () => {
  test('is the measured tickets’ own tokens at today’s prices, plus the rest estimated at a ticket’s cost', async () => {
    // a ticket typed at 1M input tokens bills $1; ticket 1's records come to 3M, $3
    const costing = await costedWith(inputs(1_000_000), [marked(1, [record('run-1', tokens(1_000_000)), record('run-2', tokens(1_000_000, 1_000_000))])])

    const { spent } = await shown(costing, [finished(1), finished(2), finished(3)])

    expect(spent).toEqual({
      finished: 3,
      measured: 1,
      costs: [
        { percent: 50, dollars: 5 },
        { percent: 85, dollars: 5 },
        { percent: 95, dollars: 5 },
      ],
    })
  })

  test('prices the measured tickets at today’s prices', async () => {
    const costing = await costedWith(inputs(0), [marked(1, [record('run-1', tokens(1_000_000))])])
    await costing.submit(costing.context, { kind: 'setPrices', setup: 1, prices: { ...DOLLAR, input: '4' } })

    const { spent } = await shown(costing, [finished(1)])

    expect(spent?.costs.map(({ dollars }) => dollars)).toEqual([4, 4, 4])
  })

  test('estimates the unmeasured tickets at each level’s own cost per ticket, as the date rows read it', async () => {
    // typed 0 to 2M input tokens: each trial's ticket bills $0 to $2, and its cost is that one ticket's
    const costing = await costedWith(inputs(0, 2_000_000))

    const { spent, costs } = await shown(costing, [finished(1), finished(2)])

    expect(spent?.measured).toBe(0)
    expect(spent?.costs).toEqual(costs.map(({ percent, dollars }) => ({ percent, dollars: 2 * dollars })))
    expect(new Set(spent?.costs.map(({ dollars }) => dollars)).size).toBeGreaterThan(1)
  })

  test('estimates a ticket whose records are another setup’s, or that has none', async () => {
    const costing = await costedWith(inputs(1_000_000), [marked(1, [record('run-1', tokens(9_000_000), { effort: 'high' })])])

    const { spent } = await shown(costing, [finished(1), finished(2)])

    expect(spent).toMatchObject({ finished: 2, measured: 0, costs: [{ dollars: 2 }, { dollars: 2 }, { dollars: 2 }] })
  })

  test('counts a run posted on two of the milestone’s tickets once', async () => {
    const costing = await costedWith(inputs(1_000_000), [marked(1, [record('run-1', tokens(3_000_000))]), marked(2, [record('run-1', tokens(3_000_000))])])

    const { spent } = await shown(costing, [finished(1), finished(2)])

    // the run counts on the newer ticket, 2; ticket 1 is estimated
    expect(spent).toMatchObject({ measured: 1, costs: [{ dollars: 4 }, { dollars: 4 }, { dollars: 4 }] })
  })

  test('prices a ticket worked with mixed setups from all its records, though it is measured for none', async () => {
    const mixed = marked(1, [record('run-1', tokens(1_000_000)), record('run-2', tokens(2_000_000), { effort: 'high' })])
    const costing = await costedWith(inputs(1_000_000), [mixed])

    const { spent } = await shown(costing, [finished(1)])

    expect(spent).toMatchObject({ measured: 1, costs: [{ dollars: 3 }, { dollars: 3 }, { dollars: 3 }] })
  })

  test('is none with no tickets finished yet', async () => {
    const costing = await costedWith(inputs(1_000_000))

    expect((await shown(costing, [])).spent).toBeUndefined()
  })

  test('is none for a milestone that isn’t connected, which gives no finished tickets', async () => {
    const costing = await costedWith(inputs(1_000_000))

    expect((await shown(costing)).spent).toBeUndefined()
  })
})
