import { describe, expect, test } from 'vitest'
import type { CostEdit, CostTrial, FinishedTicket, MarkedTicket, TokenKind } from '../../src/cost/index.js'
import { writeUsageComment, writeUsageRecord, type UsageCommentV1 } from '../../src/cost/usageRecord.js'
import { costingForTest, type CostingForTest } from './costingForTest.js'

// Each finished ticket's measured usage (ticket #630): from the call that gives the screen its cost, the milestone's
// finished tickets measured for one of the team's metered setups, by the ticket's key and the setup's harness, model
// and effort, with their tokens of each kind and what they price to at today's prices, as spent so far prices them.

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
const inputs = (low: number, high = low) => ({ input: range(low, high), output: range(0), cacheWrite: range(0), cacheRead: range(0) })
const ADD_OPUS: CostEdit = { kind: 'addSetup', harness: 'claudeCode', effort: 'medium', provider: 'anthropic', model: 'claude-opus-5-5' }
const ADD_HIGH: CostEdit = { ...ADD_OPUS, effort: 'high' }
const DOLLAR = { input: '1', output: '1', cacheWrite: '1', cacheRead: '1' }
const TRIALS: CostTrial[] = Array.from({ length: 10 }, (_, trial) => ({ remaining: 1, finishPeriod: trial + 1 }))

const OPUS_MEDIUM = { harness: 'claudeCode', model: 'claude-opus-5-5', effort: 'medium' }

/** A costing costed with setup 1, Claude Code · claude-opus-5-5 · medium at $1 a million, after `more` edits, with `records` read. */
async function costedWith(records: MarkedTicket[], more: CostEdit[] = []): Promise<CostingForTest> {
  const costing = costingForTest()
  const edits: CostEdit[] = [
    ADD_OPUS,
    { kind: 'setPrices', setup: 1, prices: DOLLAR },
    { kind: 'setUsage', setup: 1, usage: inputs(1_000_000) },
    { kind: 'costWith', setup: 1 },
  ]
  for (const edit of [...edits, ...more]) await costing.submit(costing.context, edit)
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
  if (cost?.shown.kind !== 'costed') throw new Error('not costed')
  return cost.shown
}

describe('each finished ticket’s measured usage', () => {
  test('is each measured ticket’s tokens by kind and their price today, under its key and setup', async () => {
    const costing = await costedWith([marked(1, [record('run-1', tokens(1_000_000)), record('run-2', tokens(1_000_000, 2_000_000))])])
    await costing.submit(costing.context, { kind: 'setPrices', setup: 1, prices: { ...DOLLAR, input: '4' } })

    const { measuredTickets } = await shown(costing, [finished(1), finished(2)])

    expect(measuredTickets).toEqual([
      { ticket: '#1', setup: OPUS_MEDIUM, tokens: { input: 2_000_000, output: 2_000_000, cacheWrite: 0, cacheRead: 0 }, dollars: 10 },
    ])
  })

  test('names another metered setup’s tickets under that setup, priced at its model’s prices', async () => {
    const costing = await costedWith(
      [marked(1, [record('run-1', tokens(1_000_000))]), marked(2, [record('run-2', tokens(3_000_000), { effort: 'high' })])],
      [ADD_HIGH, { kind: 'setUsage', setup: 2, usage: inputs(1) }],
    )

    const { measuredTickets } = await shown(costing, [finished(1), finished(2)])

    expect(measuredTickets).toEqual([
      { ticket: '#1', setup: OPUS_MEDIUM, tokens: tokens(1_000_000), dollars: 1 },
      { ticket: '#2', setup: { ...OPUS_MEDIUM, effort: 'high' }, tokens: tokens(3_000_000), dollars: 3 },
    ])
  })

  test('leaves out a ticket of no setup, one not the milestone’s, and an unmeasured one', async () => {
    const costing = await costedWith([marked(1, [record('run-1', tokens(1), { effort: 'low' })]), marked(3, [record('run-3', tokens(1))])])

    expect((await shown(costing, [finished(1), finished(2)])).measuredTickets).toBeUndefined()
  })

  test('names a ticket worked with mixed setups under the costed setup, which spent so far prices it toward', async () => {
    const costing = await costedWith([marked(1, [record('run-1', tokens(1_000_000)), record('run-2', tokens(2_000_000), { effort: 'high' })])], [ADD_HIGH])

    const { measuredTickets, ...cost } = await shown(costing, [finished(1)])

    expect(measuredTickets).toEqual([{ ticket: '#1', setup: OPUS_MEDIUM, tokens: tokens(3_000_000), dollars: 3 }])
    expect(cost.billing === 'metered' && cost.spent?.costs.map(({ dollars }) => dollars)).toEqual([3, 3, 3])
  })

  test('leaves out a ledger line naming no ticket', async () => {
    const costing = await costedWith([marked(1, [record('run-1', tokens(1000))])])
    costing.ledger = [ledgerLine(5_000_000)]

    expect((await shown(costing, [finished(1)])).measuredTickets).toEqual([{ ticket: '#1', setup: OPUS_MEDIUM, tokens: tokens(1000), dollars: 0.001 }])
  })

  test('gives none for a subscription setup’s tickets, costed or not', async () => {
    const costing = await costedWith(
      [marked(1, [record('run-1', tokens(1_000_000))])],
      [{ kind: 'setPlan', setup: 1, plan: 'subscription', seats: '2', fee: '100', feeAsOf: '2026-12-01' }],
    )

    expect((await shown(costing, [finished(1)])).measuredTickets).toBeUndefined()
  })

  test('names a ticket measured only through its share of a parent’s usage by its id, the only name held for it', async () => {
    const parent: MarkedTicket = {
      id: 'I_9',
      url: 'https://github.com/shop-team/shop/issues/9',
      comments: [record('run-9', tokens(2_000_000))],
      leaves: [finished(1), finished(2)],
    }
    const costing = await costedWith([parent])

    expect((await shown(costing, [finished(1), finished(2)])).measuredTickets).toEqual([
      { ticket: 'I_2', setup: OPUS_MEDIUM, tokens: tokens(1_000_000), dollars: 1 },
      { ticket: 'I_1', setup: OPUS_MEDIUM, tokens: tokens(1_000_000), dollars: 1 },
    ])
  })

  test('gives a setup whose model hasn’t every price its tickets’ usage, unpriced', async () => {
    const other = { harness: 'claudeCode', model: 'unpriced-model', effort: 'medium' }
    const costing = await costedWith(
      [marked(1, [record('run-1', tokens(5), { models: [{ provider: 'anthropic', id: 'unpriced-model', tokens: tokens(5) }] })])],
      [{ ...ADD_OPUS, model: 'unpriced-model' }],
    )

    expect((await shown(costing, [finished(1)])).measuredTickets).toEqual([{ ticket: '#1', setup: other, tokens: tokens(5) }])
  })

  test('gives none where the milestone’s finished tickets aren’t given', async () => {
    const costing = await costedWith([marked(1, [record('run-1', tokens(1_000_000))])])

    expect((await shown(costing)).measuredTickets).toBeUndefined()
  })
})

/** A ledger line of one response at medium on Opus 5.5, of `input` input tokens, naming no ticket. */
function ledgerLine(input: number): string {
  return writeUsageRecord({
    'forecaster.record.version': 1,
    'forecaster.record.id': `claudeCode:${'0'.repeat(63)}1`,
    'forecaster.record.kind': 'response',
    'forecaster.recorder': 'hook',
    time: '2026-12-01T10:00:00.000Z',
    'forecaster.recorded_at': '2026-12-01T10:00:01.000Z',
    'forecaster.harness.name': 'claudeCode',
    'forecaster.harness.version': '2.1.331',
    'gen_ai.provider.name': 'anthropic',
    'gen_ai.response.model': 'claude-opus-5-5',
    'gen_ai.request.reasoning.level': 'medium',
    'gen_ai.conversation.id': '00000000-0000-4000-8000-000000000001',
    'gen_ai.usage.input_tokens': input,
    'gen_ai.usage.cache_read.input_tokens': 0,
    'gen_ai.usage.cache_write.input_tokens': 0,
    'gen_ai.usage.output_tokens': 0,
  })
}
