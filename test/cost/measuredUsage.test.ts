import { describe, expect, test } from 'vitest'
import type { CostEdit, CostTrial, MarkedTicket, TokenKind } from '../../src/cost/index.js'
import { DEFAULT_COST_SETTINGS } from '../../src/cost/index.js'
import { writeUsageComment, type UsageCommentV1 } from '../../src/cost/usageRecord.js'
import { costingForTest, type CostingForTest } from './costingForTest.js'

// Measured usage per ticket (ticket #463): a setup's measured tickets, read from canned marked comments, used in place
// of its typed ranges once it has enough, and drawn by a Bayesian bootstrap of their average.

type Tokens = Record<TokenKind, number>

const OPUS = { provider: 'anthropic', id: 'claude-opus-5-5' }

/** A record of a Claude Code run at medium on Opus 5.5 using `tokens`, its run id `runId`, changed as `change` says. */
const record = (runId: string, tokens: Tokens, change: Partial<UsageCommentV1> = {}): string =>
  writeUsageComment({
    version: 1,
    runId,
    timestamp: '2026-11-20T10:00:00Z',
    harness: 'claudeCode',
    harnessVersion: '2.1.0',
    effort: 'medium',
    models: [{ ...OPUS, tokens }],
    ...change,
  })

const tokens = (input: number, output = 0, cacheWrite = 0, cacheRead = 0): Tokens => ({ input, output, cacheWrite, cacheRead })

/** Issue `number`, finished on day `number` of November (or later, past 30), with `comments`. */
const ticket = (number: number, comments: string[]): MarkedTicket => ({
  id: `I_${number}`,
  url: `https://github.com/shop-team/shop/issues/${number}`,
  finishedAt: new Date(Date.UTC(2026, 10, number, 10)).toISOString(),
  comments,
})

/** `count` tickets, numbered from 1, the oldest first, each with one run using `tokensOf(number)`. */
const tickets = (count: number, tokensOf: (number: number) => Tokens = () => tokens(1000)): MarkedTicket[] =>
  Array.from({ length: count }, (_, index) => ticket(index + 1, [record(`run-${index + 1}`, tokensOf(index + 1))]))

const ADD_OPUS: CostEdit = { kind: 'addSetup', harness: 'claudeCode', effort: 'medium', provider: 'anthropic', model: 'claude-opus-5-5' }
const range = (low: number, high = low) => ({ low: String(low), high: String(high) })
/** Typed usage: input only, 1,000 to 3,000 tokens a ticket. */
const TYPED = { input: range(1000, 3000), output: range(0), cacheWrite: range(0), cacheRead: range(0) }
/** $1 per million tokens of each kind. */
const DOLLAR = { input: '1', output: '1', cacheWrite: '1', cacheRead: '1' }
const MEASURED: CostEdit = { kind: 'setUsageSource', setup: 1, source: 'measured' }

/** A costing with setup 1, Claude Code · claude-opus-5-5 · medium, priced at `DOLLAR`, and `marked` read. */
async function withRecords(marked: MarkedTicket[], options: Parameters<typeof costingForTest>[0] = {}) {
  const costing = costingForTest(options)
  for (const edit of [ADD_OPUS, { kind: 'setPrices', setup: 1, prices: DOLLAR } as const]) await costing.submit(costing.context, edit)
  await read(costing, marked)
  return costing
}

async function read(costing: CostingForTest, marked: MarkedTicket[]) {
  costing.marked = { ok: true, tickets: marked, incomplete: false }
  await costing.readRecords(costing.context)
}

const form = async (costing: CostingForTest) => (await costing.agentSetupsView(costing.context, { setup: 1 })).form

/** Ten trials, each with 1 to 10 tickets of grown work remaining. */
const TRIALS: CostTrial[] = [4, 9, 1, 7, 10, 2, 5, 8, 3, 6].map((remaining) => ({ remaining, finishPeriod: remaining }))

async function costed(costing: CostingForTest, trials: readonly CostTrial[] = TRIALS) {
  await costing.submit(costing.context, { kind: 'costWith', setup: 1 })
  const cost = await costing.costForecast({
    context: costing.context,
    trials,
    seed: 7,
    startDate: '2026-11-30',
    periodDays: 7,
    maxPeriods: 12,
    percentiles: [50, 85],
  })
  if (cost?.shown.kind !== 'costed' || cost.shown.billing !== 'metered' || cost.log === undefined) throw new Error('not costed, metered, logged')
  return { ...cost.shown, log: cost.log }
}

describe('a setup’s measured tickets', () => {
  test('are finished tickets with records of its harness, model and effort, whatever the harness version', async () => {
    const costing = await withRecords([
      ticket(1, [record('run-1', tokens(1000))]),
      ticket(2, [record('run-2', tokens(3000), { harnessVersion: '9.9.9' })]),
      ticket(3, [record('run-3', tokens(50_000), { effort: 'high' })]),
      ticket(4, [record('run-4', tokens(50_000), { models: [{ provider: 'anthropic', id: 'claude-sonnet-5-5', tokens: tokens(50_000) }] })]),
      ticket(5, [record('run-5', tokens(50_000), { harness: 'codex' })]),
    ])

    expect((await form(costing))?.measured).toMatchObject({ tickets: 2, average: tokens(2000) })
  })

  test('sum a ticket’s runs, count a run id once, and sum every model of a record into the setup’s', async () => {
    const haiku = { provider: 'anthropic', id: 'claude-haiku-5-5', tokens: tokens(500, 50) }
    const costing = await withRecords([
      ticket(1, [record('run-1', tokens(1000, 100)), record('run-2', tokens(2000, 200)), record('run-1', tokens(1000, 100))]),
      ticket(2, [record('run-3', tokens(1000), { models: [haiku, { ...OPUS, tokens: tokens(1000) }] })]),
    ])

    expect((await form(costing))?.measured?.average).toEqual(tokens((3000 + 1500) / 2, (300 + 50) / 2))
  })

  test('count a run of several models toward the setup of the one it used most', async () => {
    const sonnet = (used: number) => ({ provider: 'anthropic', id: 'claude-sonnet-5-5', tokens: tokens(used) })
    const mostlySonnet = [{ ...OPUS, tokens: tokens(10) }, sonnet(9000)]
    const mostlyOpus = [{ ...OPUS, tokens: tokens(9000) }, sonnet(10)]
    const costing = await withRecords([
      ticket(1, [record('run-1', tokens(1000))]),
      ticket(2, [record('run-2', tokens(1), { models: mostlySonnet })]),
      ticket(3, [record('run-3', tokens(1), { models: mostlyOpus })]),
    ])

    expect((await form(costing))?.measured).toMatchObject({ tickets: 2, average: tokens((1000 + 9010) / 2) })
  })

  test('count each of two tickets finished at the same instant', async () => {
    const costing = await withRecords([ticket(1, [record('run-1', tokens(1000))]), { ...ticket(1, [record('run-2', tokens(3000))]), id: 'I_1b' }])

    expect((await form(costing))?.measured).toMatchObject({ tickets: 2, average: tokens(2000) })
  })

  test('leave out a ticket with no matching records, never counting it as zero', async () => {
    const costing = await withRecords([ticket(1, [record('run-1', tokens(1000))]), ticket(2, [record('run-2', tokens(9000), { effort: 'high' })])])

    expect((await form(costing))?.measured).toMatchObject({ tickets: 1, average: tokens(1000) })
  })

  test('are the 20 most recently finished', async () => {
    // tickets 1 to 25, ticket n using n tokens: the newest 20 are 6 to 25
    const costing = await withRecords(tickets(25, (number) => tokens(number)).reverse())

    expect((await form(costing))?.measured).toMatchObject({ tickets: 20, average: tokens((6 + 25) / 2) })
  })
})

describe('usage’s source', () => {
  test('is typed for a new setup, and Measured isn’t offered below 5 measured tickets, saying how many are', async () => {
    const costing = await withRecords(tickets(3))

    expect(await form(costing)).toMatchObject({ usageSource: 'typed', measured: { tickets: 3, offeredFrom: 5, fallsBack: false } })
    const refused = await costing.submit(costing.context, MEASURED)
    expect(refused).toMatchObject({
      saved: false,
      view: {
        form: { usageSource: 'typed', refused: { section: 'usage', error: 'Measured is offered once 5 of the setup’s tickets are measured: 3 of 5 are.' } },
      },
    })
  })

  test('Measured, from 5 measured tickets, needs no typed ranges, and the list says it', async () => {
    const costing = await withRecords(tickets(5))

    expect(await costing.submit(costing.context, MEASURED)).toEqual({ saved: true, opening: { setup: 1 } })

    const view = await costing.agentSetupsView(costing.context)
    expect(view.setups[0]).toMatchObject({ usageSource: 'measured', needs: [] })
    expect(view.form).toMatchObject({ usageSource: 'measured', needs: [] })
  })

  test('Measured, from 5 measured tickets, is in use, so the form hides the typed ranges; Typed isn’t', async () => {
    const costing = await withRecords(tickets(5))
    expect(await form(costing)).toMatchObject({ measured: { inUse: false } })

    await costing.submit(costing.context, MEASURED)

    expect(await form(costing)).toMatchObject({ measured: { inUse: true, fallsBack: false } })
  })

  test('keeps the typed ranges while Measured is used, and back', async () => {
    const costing = await withRecords(tickets(5))
    await costing.submit(costing.context, { kind: 'setUsage', setup: 1, usage: TYPED })

    await costing.submit(costing.context, MEASURED)
    expect((await form(costing))?.usage).toEqual(TYPED)
    await costing.submit(costing.context, { kind: 'setUsageSource', setup: 1, source: 'typed' })

    expect(await form(costing)).toMatchObject({ usageSource: 'typed', usage: TYPED, measured: { tickets: 5 } })
  })

  test('Measured with fewer than 5 measured tickets falls back to the typed ranges, saying so', async () => {
    const costing = await withRecords(tickets(5, () => tokens(10_000)))
    await costing.submit(costing.context, { kind: 'setUsage', setup: 1, usage: TYPED })
    await costing.submit(costing.context, MEASURED)

    await read(
      costing,
      tickets(4, () => tokens(10_000)),
    )

    expect(await form(costing)).toMatchObject({ usageSource: 'measured', measured: { tickets: 4, fallsBack: true, inUse: false } })
    expect((await costing.agentSetupsView(costing.context)).setups[0]?.usageSource).toBe('typed')
    // the typed ranges: $0.001 to $0.003 a ticket
    expect((await costed(costing)).perTicket).toMatchObject({ low: 0.001, high: 0.003 })
  })

  test('falling back with no typed ranges, the setup needs usage', async () => {
    const costing = await withRecords(tickets(5))
    await costing.submit(costing.context, MEASURED)

    await read(costing, [])

    expect((await form(costing))?.needs).toEqual(['usage'])
  })

  test('in the browser build, which reads no tracker, Measured isn’t offered', async () => {
    const costing = await withRecords(tickets(5))

    expect((await costing.agentSetupsView(costing.browserContext, { setup: 1 })).form?.measured).toBeUndefined()
    expect(await costing.submit(costing.browserContext, MEASURED)).toMatchObject({ saved: false })
  })

  test('a source that isn’t typed or measured is refused', async () => {
    const costing = await withRecords(tickets(5))

    expect(await costing.submit(costing.context, { kind: 'setUsageSource', setup: 1, source: 'guessed' })).toMatchObject({
      saved: false,
      view: { form: { refused: { section: 'usage', error: 'Pick where usage comes from: typed or measured.' } } },
    })
  })
})

describe('a typed range reading differently', () => {
  test('is flagged when the measured average of any kind falls outside its typed range', async () => {
    // an average of 2,000 input tokens and 500 output, against typed output of 0
    const costing = await withRecords(tickets(5, () => tokens(2000, 500)))
    await costing.submit(costing.context, { kind: 'setUsage', setup: 1, usage: TYPED })

    expect((await form(costing))?.measured?.readsDifferently).toBe(true)
  })

  test('isn’t when every kind’s average is inside its range', async () => {
    const costing = await withRecords(tickets(5, () => tokens(2000)))
    await costing.submit(costing.context, { kind: 'setUsage', setup: 1, usage: TYPED })

    expect((await form(costing))?.measured?.readsDifferently).toBe(false)
  })

  test('isn’t before Measured is offered', async () => {
    const costing = await withRecords(tickets(4, () => tokens(9000)))
    await costing.submit(costing.context, { kind: 'setUsage', setup: 1, usage: TYPED })

    expect((await form(costing))?.measured?.readsDifferently).toBe(false)
  })
})

describe('measured usage drawn', () => {
  const ONE = { ...DEFAULT_COST_SETTINGS, measuredUsage: { offeredFrom: 1, tickets: 20 } }

  test('one measured ticket gives its own usage every trial', async () => {
    // 1M input and 2M cache read tokens, $3 a ticket
    const costing = await withRecords([ticket(1, [record('run-1', tokens(1_000_000, 0, 0, 2_000_000))])], { settings: ONE })
    await costing.submit(costing.context, MEASURED)

    const shown = await costed(costing)

    expect(shown.perTicket).toEqual({ typical: 3, low: 3, high: 3 })
    expect(shown.costs).toEqual([
      { percent: 50, dollars: 15 },
      { percent: 85, dollars: 27 },
    ])
    expect(shown.measured).toEqual({ tickets: 1 })
  })

  test('keeps each ticket’s four kinds together', async () => {
    // one ticket all input, one all output, priced alike: however they are weighed, a ticket's average bills $1
    const costing = await withRecords([ticket(1, [record('run-1', tokens(1_000_000))]), ticket(2, [record('run-2', tokens(0, 1_000_000))])], {
      settings: ONE,
    })
    await costing.submit(costing.context, MEASURED)

    const { perTicket } = await costed(costing)
    for (const end of [perTicket.typical, perTicket.low, perTicket.high]) expect(end).toBeCloseTo(1, 12)
  })

  test('gives the cost per ticket as the 5th to 95th percentile of the trials’ averages', async () => {
    // tickets billing $1 to $5
    const costing = await withRecords(tickets(5, (number) => tokens(number * 1_000_000)))
    await costing.submit(costing.context, MEASURED)
    const trials = Array.from({ length: 1000 }, () => ({ remaining: 1, finishPeriod: 1 }))

    const { perTicket, costs } = await costed(costing, trials)

    expect(perTicket.low).toBeGreaterThan(1)
    expect(perTicket.low).toBeLessThan(perTicket.typical)
    expect(perTicket.typical).toBeLessThan(perTicket.high)
    expect(perTicket.high).toBeLessThan(5)
    // one ticket of work in every trial: the cost is the average itself
    expect(costs[0]?.dollars).toBe(perTicket.typical)
  })

  test('logs the measured tickets’ tokens, so the cost re-runs without the tracker', async () => {
    const costing = await withRecords(tickets(5, (number) => tokens(number * 1_000_000, number)))
    await costing.submit(costing.context, MEASURED)
    const { log, costs } = await costed(costing)

    await read(costing, [])

    expect(JSON.parse(log)).toMatchObject({ measured: [5, 4, 3, 2, 1].map((number) => tokens(number * 1_000_000, number)) })
    expect(await costing.rerunCost(log, TRIALS)).toEqual({ kind: 'rerun', costs, same: true })
  })
})

describe('records matching no setup', () => {
  test('are grouped by harness, model and effort, each offered as a setup, until one is added', async () => {
    const sonnet = { models: [{ provider: 'anthropic', id: 'claude-sonnet-5-5', tokens: tokens(1) }] }
    const costing = await withRecords([
      ticket(1, [record('run-1', tokens(1), { effort: 'high' }), record('run-2', tokens(1), { effort: 'high', harnessVersion: '3.0.0' })]),
      ticket(2, [record('run-3', tokens(1), sonnet), record('run-4', tokens(1))]),
    ])
    const records = async () => (await costing.agentSetupsView(costing.context)).records

    expect((await records())?.unmatchedSetups).toEqual([
      { name: 'Claude Code · claude-opus-5-5 · high', harness: 'claudeCode', effort: 'high', provider: 'anthropic', model: 'claude-opus-5-5', runs: 2 },
      { name: 'Claude Code · claude-sonnet-5-5 · medium', harness: 'claudeCode', effort: 'medium', provider: 'anthropic', model: 'claude-sonnet-5-5', runs: 1 },
    ])

    await costing.submit(costing.context, { kind: 'addSetup', harness: 'claudeCode', effort: 'high', provider: 'anthropic', model: 'claude-opus-5-5' })

    expect(await records()).toMatchObject({ unmatched: 1, unmatchedSetups: [{ model: 'claude-sonnet-5-5', runs: 1 }] })
  })

  test('a run of several models is offered under the one it used most', async () => {
    const models = [
      { provider: 'anthropic', id: 'claude-haiku-5-5', tokens: tokens(10) },
      { provider: 'anthropic', id: 'claude-sonnet-5-5', tokens: tokens(900) },
    ]
    const costing = await withRecords([ticket(1, [record('run-1', tokens(1), { models })])])

    expect((await costing.agentSetupsView(costing.context)).records?.unmatchedSetups).toMatchObject([{ model: 'claude-sonnet-5-5' }])
  })
})
