import { describe, expect, test } from 'vitest'
import type { CostEdit, CostTrial, FinishedTicket, MarkedTicket, TokenKind } from '../../src/cost/index.js'
import { writeUsageComment, type UsageCommentV1 } from '../../src/cost/usageRecord.js'
import { costingForTest, type CostingForTest } from './costingForTest.js'

// Shared usage (ADR 0012; spec #489, ticket #600): a parent's usage comments spread evenly over its finished leaves, a
// share counting as one of the leaf's own comments; with no finished leaf, unspread: in no setup's usage per ticket,
// and in spent so far split evenly over all its leaves, each milestone pricing its own leaves' shares.

type Tokens = Record<TokenKind, number>

const tokens = (input: number): Tokens => ({ input, output: 0, cacheWrite: 0, cacheRead: 0 })

/** The command-line recorder's comment of run `runId` at medium on Opus using `input` tokens, changed as `change` says. */
const comment = (runId: string, input: number, change: Partial<UsageCommentV1> = {}): string =>
  writeUsageComment({
    version: 1,
    runId,
    timestamp: '2026-12-01T10:00:00Z',
    harness: 'claudeCode',
    harnessVersion: '2.1.0',
    effort: 'medium',
    models: [{ provider: 'anthropic', id: 'claude-opus-5-5', tokens: tokens(input) }],
    ...change,
  })

/** When issue `number` finished: day `number` of December 2026. */
const finishedOn = (number: number): string => new Date(Date.UTC(2026, 11, number, 10)).toISOString()
const finished = (number: number): FinishedTicket => ({ id: `I_${number}`, finishedAt: finishedOn(number) })
const url = (number: number) => `https://github.com/shop-team/shop/issues/${number}`
/** Issue `number`, a leaf finished on day `number` of December, with `comments`. */
const leaf = (number: number, comments: string[]): MarkedTicket => ({ ...finished(number), url: url(number), comments })
/** Spec `number`, open, with `comments`, its leaves those numbered `finishedLeaves` (finished) and `openLeaves`. */
const spec = (number: number, comments: string[], finishedLeaves: number[], openLeaves: number[] = []): MarkedTicket => ({
  id: `I_${number}`,
  url: url(number),
  comments,
  leaves: [...finishedLeaves.map(finished), ...openLeaves.map((each) => ({ id: `I_${each}` }))],
})

const ADD_OPUS: CostEdit = { kind: 'addSetup', harness: 'claudeCode', effort: 'medium', provider: 'anthropic', model: 'claude-opus-5-5' }
/** $1 per million tokens of each kind. */
const DOLLAR = { input: '1', output: '1', cacheWrite: '1', cacheRead: '1' }
const ZERO = { low: '0', high: '0' }
/** Ten trials of one ticket each. */
const TRIALS: CostTrial[] = Array.from({ length: 10 }, (_, trial) => ({ remaining: 1, finishPeriod: trial + 1 }))

/** A costing costed with setup 1, Claude Code · claude-opus-5-5 · medium at $1 a million, typed at none, with `marked` read, if any. */
async function withRecords(marked: MarkedTicket[]): Promise<CostingForTest> {
  const costing = costingForTest()
  const usage = { input: ZERO, output: ZERO, cacheWrite: ZERO, cacheRead: ZERO }
  const edits: CostEdit[] = [ADD_OPUS, { kind: 'setPrices', setup: 1, prices: DOLLAR }, { kind: 'setUsage', setup: 1, usage }, { kind: 'costWith', setup: 1 }]
  for (const edit of edits) await costing.submit(costing.context, edit)
  if (marked.length === 0) return costing
  costing.marked = { ok: true, tickets: marked, incomplete: false }
  await costing.readRecords(costing.context)
  return costing
}

const measured = async (costing: CostingForTest) => (await costing.agentSetupsView(costing.context, { setup: 1 })).form?.measured

/** Spent so far for a milestone of `finishedTickets` and `open` tickets, at 50%. */
async function spentSoFar(costing: CostingForTest, finishedTickets: readonly FinishedTicket[], open: readonly string[]) {
  const cost = await costing.costForecast({
    context: costing.context,
    trials: TRIALS,
    seed: 7,
    startDate: '2026-11-30',
    periodDays: 7,
    maxPeriods: 12,
    percentiles: [50],
    finished: finishedTickets,
    open,
  })
  if (cost?.shown.kind !== 'costed' || cost.shown.billing !== 'metered') throw new Error('not costed, metered')
  return cost.shown.spent
}

describe('a parent’s usage comments, with finished leaves', () => {
  test('are spread evenly over them, a leaf with no comments of its own included, an open leaf taking none', async () => {
    const costing = await withRecords([
      spec(10, [comment('orchestrator', 3000)], [1, 2, 3], [4]),
      leaf(1, [comment('run-1', 1000)]),
      leaf(2, [comment('run-2', 1000)]),
    ])

    // 1 and 2: 1000 of their own and 1000 each; 3: its 1000 share alone
    expect(await measured(costing)).toMatchObject({ tickets: 3, average: tokens(5000 / 3) })
  })

  test('count on no ticket of their own, the parent finished too', async () => {
    const closed = { ...spec(10, [comment('orchestrator', 2000)], [1, 2]), finishedAt: finishedOn(5) }
    const costing = await withRecords([closed])

    expect(await measured(costing)).toMatchObject({ tickets: 2, average: tokens(1000) })
  })

  test('of another effort make each leaf worked with mixed setups, measured for none', async () => {
    const costing = await withRecords([spec(10, [comment('orchestrator', 2000, { effort: 'high' })], [1]), leaf(1, [comment('run-1', 1000)])])

    expect(await measured(costing)).toMatchObject({ tickets: 0 })
    expect((await costing.agentSetupsView(costing.context)).records?.mixed).toBe(1)
  })

  test('keep a run posted on a leaf and on its parent once, on the leaf', async () => {
    const costing = await withRecords([spec(10, [comment('run-1', 1000)], [1, 2]), leaf(1, [comment('run-1', 1000)])])

    // the run counted on 1 alone, so 2 takes no share of it and has none
    expect(await measured(costing)).toMatchObject({ tickets: 1, average: tokens(1000) })
  })
})

describe('a parent’s usage comments, with no finished leaf', () => {
  test('keep a run posted on it and on a finished ticket not its leaf on the finished ticket, either listed first', async () => {
    const costing = await withRecords([
      spec(10, [comment('run-1', 1000)], [], [2]),
      leaf(1, [comment('run-1', 1000), comment('run-3', 1000)]),
      spec(11, [comment('run-3', 1000)], [], [3]),
    ])

    expect(await measured(costing)).toMatchObject({ tickets: 1, average: tokens(2000) })
  })

  test('are measured for no setup', async () => {
    const closed = { ...spec(10, [comment('orchestrator', 4000)], [], [1, 2]), finishedAt: finishedOn(5) }
    const costing = await withRecords([closed])

    expect(await measured(costing)).toMatchObject({ tickets: 0 })
  })

  test('are counted by Agent setups as runs left unspread, each once, until a leaf finishes', async () => {
    const orchestrators = [comment('run-1', 1000), comment('run-2', 1000), comment('run-1', 1000)]
    const costing = await withRecords([spec(10, orchestrators, [], [1, 2]), spec(11, [comment('run-3', 1000)], [3]), spec(12, [], [], [4])])
    const unspread = async () => (await costing.agentSetupsView(costing.context)).records?.unspread

    expect(await unspread()).toBe(2)

    costing.marked = { ok: true, tickets: [spec(10, orchestrators, [1], [2])], incomplete: false }
    await costing.readRecords(costing.context)
    expect(await unspread()).toBe(0)
  })

  test('add their shares to spent so far for the milestone’s own leaves only', async () => {
    // 4M over four leaves: 1M each, $1 each; the milestone holds leaves 1 and 2, and ticket 6, measured at 1M
    const costing = await withRecords([spec(10, [comment('orchestrator', 4_000_000)], [], [1, 2, 3, 4]), leaf(6, [comment('run-6', 1_000_000)])])

    expect(await spentSoFar(costing, [finished(6)], ['I_1', 'I_2', 'I_5'])).toEqual({
      costs: [{ percent: 50, dollars: 3 }],
      finished: 1,
      measured: 1,
      shared: { tickets: 2, dollars: 2 },
    })
  })

  test('are priced in disjoint shares by two milestones sharing its leaves, summing to the comments', async () => {
    const costing = await withRecords([spec(10, [comment('orchestrator', 3_000_000)], [], [1, 2, 3]), leaf(6, [])])
    const shared = async (open: string[]) => (await spentSoFar(costing, [finished(6)], open))?.shared?.dollars

    const [first, second] = [await shared(['I_1']), await shared(['I_2', 'I_3'])]

    expect([first, second]).toEqual([1, 2])
  })

  test('add nothing to spent so far before any comments are read', async () => {
    const costing = await withRecords([])

    expect(await spentSoFar(costing, [finished(6)], ['I_1'])).not.toHaveProperty('shared')
  })

  test('are in spent so far though no ticket of the milestone has finished', async () => {
    const costing = await withRecords([spec(10, [comment('orchestrator', 2_000_000)], [], [1, 2])])

    expect(await spentSoFar(costing, [], ['I_1'])).toMatchObject({ finished: 0, shared: { tickets: 1, dollars: 1 } })
  })

  test('with no leaves read add nothing to spent so far', async () => {
    const costing = await withRecords([spec(10, [comment('orchestrator', 2_000_000)], []), leaf(6, [])])

    expect(await spentSoFar(costing, [finished(6)], ['I_1'])).toEqual({ costs: [{ percent: 50, dollars: 0 }], finished: 1, measured: 0 })
  })
})
