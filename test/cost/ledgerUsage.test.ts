import { createHash } from 'node:crypto'
import { describe, expect, test } from 'vitest'
import type { CostEdit, CostTrial, MarkedTicket } from '../../src/cost/index.js'
import { USAGE_COMMENT_MARKER_V1, writeUsageComment, writeUsageRecord, type UsageRecord, type UsageTicket } from '../../src/cost/usageRecord.js'
import { costingForTest, type CostingForTest } from './costingForTest.js'

// This computer's ledger, counted at once (spec #489, "Counted at once"; #604): ledger lines handed through the costing
// port count toward their ticket's measured usage and spent so far, grouped by ticket, as the tracker's usage comments
// do and under the same reading rules, from the moment they are in the ledger; a line with no ticket counts in no
// ticket's, and the port counts it apart. A ticket a line names, finished, counts though it has no marked comment.

const SESSION = '00000000-0000-4000-8000-000000000001'
const ON = (ref: number, project = 'shop-team/shop'): UsageTicket => ({ tracker: 'github', project, ref: String(ref) })

/** A ledger line of one response at medium on Opus 5.5, of `input` uncached input tokens, on `ticket`, or none. */
function line(id: number, input: number, ticket: UsageTicket | undefined, change: Partial<UsageRecord> = {}): string {
  return writeUsageRecord({
    'forecaster.record.version': 1,
    'forecaster.record.id': `claudeCode:${String(id).padStart(64, '0')}`,
    'forecaster.record.kind': 'response',
    'forecaster.recorder': 'hook',
    time: '2026-11-20T10:00:00.000Z',
    'forecaster.recorded_at': '2026-11-20T10:00:01.000Z',
    'forecaster.harness.name': 'claudeCode',
    'forecaster.harness.version': '2.1.331',
    'gen_ai.provider.name': 'anthropic',
    'gen_ai.response.model': 'claude-opus-5-5',
    'gen_ai.request.reasoning.level': 'medium',
    'gen_ai.conversation.id': SESSION,
    'gen_ai.usage.input_tokens': input,
    'gen_ai.usage.cache_read.input_tokens': 0,
    'gen_ai.usage.cache_write.input_tokens': 0,
    'gen_ai.usage.output_tokens': 0,
    ...(ticket && { 'forecaster.ticket': ticket }),
    ...change,
  })
}

/** When issue `number` finished: day `number` of November 2026. */
const finishedOn = (number: number): string => new Date(Date.UTC(2026, 10, number, 10)).toISOString()

/** Issue `number` of shop-team/shop, finished on day `number` of November, with `comments`. */
const ticket = (number: number, comments: string[] = []): MarkedTicket => ({
  id: `I_${number}`,
  url: `https://github.com/shop-team/shop/issues/${number}`,
  finishedAt: finishedOn(number),
  comments,
})

/** A command-line recorder's comment for run `runId`, of `input` tokens, at medium on Opus 5.5. */
const comment = (runId: string, input: number): string =>
  writeUsageComment({
    version: 1,
    runId,
    timestamp: '2026-11-20T10:00:00Z',
    harness: 'claudeCode',
    harnessVersion: '2.1.0',
    effort: 'medium',
    models: [{ provider: 'anthropic', id: 'claude-opus-5-5', tokens: { input, output: 0, cacheWrite: 0, cacheRead: 0 } }],
  })

/** The comment ledger lines of `input` tokens on issue `number` were posted as, its run id `runId`. */
const posted = (runId: string, number: number, input: number): string =>
  writeUsageComment({
    version: 2,
    runId,
    ticket: ON(number),
    timestamp: '2026-11-20T10:00:00.000Z',
    harness: 'claudeCode',
    harnessVersion: '2.1.331',
    effort: 'medium',
    models: [{ provider: 'anthropic', id: 'claude-opus-5-5', tokens: { input, output: 0, cacheWrite: 0, cacheRead: 0 } }],
  })

const ADD_OPUS: CostEdit = { kind: 'addSetup', harness: 'claudeCode', effort: 'medium', provider: 'anthropic', model: 'claude-opus-5-5' }
const DOLLAR = { input: '1', output: '1', cacheWrite: '1', cacheRead: '1' }
const range = (low: number) => ({ low: String(low), high: String(low) })
/** Typed usage, 1,000 input tokens a ticket, so the setup can be costed with too few tickets measured. */
const TYPED = { input: range(1000), output: range(0), cacheWrite: range(0), cacheRead: range(0) }

/** A costing with setup 1 priced at $1 a million tokens, `marked` read from the tracker, and `byRef` the tickets read by ref. */
async function withLedger(ledger: string[], { marked = [], byRef = [] }: { marked?: MarkedTicket[]; byRef?: MarkedTicket[] } = {}) {
  const costing = costingForTest()
  for (const edit of [ADD_OPUS, { kind: 'setPrices', setup: 1, prices: DOLLAR } as const, { kind: 'setUsage', setup: 1, usage: TYPED } as const])
    await costing.submit(costing.context, edit)
  costing.ledger = ledger
  costing.byRef = byRef.map(({ comments: _, ...read }) => read)
  costing.marked = { ok: true, tickets: marked, incomplete: false }
  await costing.readRecords(costing.context)
  return costing
}

const measured = async (costing: CostingForTest) => (await costing.agentSetupsView(costing.context, { setup: 1 })).form?.measured

const TRIALS: CostTrial[] = [{ remaining: 1, finishPeriod: 1 }]

async function spent(costing: CostingForTest, finished: MarkedTicket[], open: string[] = []) {
  await costing.submit(costing.context, { kind: 'costWith', setup: 1 })
  const cost = await costing.costForecast({
    context: costing.context,
    trials: TRIALS,
    seed: 7,
    startDate: '2026-11-01',
    periodDays: 7,
    maxPeriods: 12,
    percentiles: [50],
    finished: finished.map(({ id, finishedAt }) => ({ id, finishedAt: finishedAt ?? '' })),
    open,
  })
  if (cost?.shown.kind !== 'costed' || cost.shown.billing !== 'metered') throw new Error('not costed, metered')
  return cost.shown.spent
}

describe('ledger lines through the costing port', () => {
  test('count toward their ticket’s measured usage, grouped by ticket, a ticket with no marked comment included', async () => {
    const costing = await withLedger([line(1, 1000, ON(1)), line(2, 2000, ON(1)), line(3, 1000, ON(2))], { byRef: [ticket(1), ticket(2)] })

    expect(await measured(costing)).toMatchObject({ tickets: 2, average: { input: 2000, output: 0, cacheWrite: 0, cacheRead: 0 } })
    expect(costing.refsAsked).toEqual([['1', '2']])
  })

  test('a response’s id in the ledger twice counts once', async () => {
    const costing = await withLedger([line(1, 1000, ON(1)), line(1, 1000, ON(1))], { byRef: [ticket(1)] })

    expect(await measured(costing)).toMatchObject({ tickets: 1, average: { input: 1000 } })
  })

  test('count beside the tracker’s comments on the same ticket', async () => {
    const costing = await withLedger([line(1, 3000, ON(1))], { marked: [ticket(1, [comment('other-run', 1000)])] })

    expect(await measured(costing)).toMatchObject({ tickets: 1, average: { input: 4000 } })
  })

  test('count as soon as they are in the ledger, without the tracker read again', async () => {
    const costing = await withLedger([line(1, 1000, ON(1))], { byRef: [ticket(1)] })
    costing.ledger = [...(costing.ledger ?? []), line(2, 3000, ON(1))]

    expect(await measured(costing)).toMatchObject({ tickets: 1, average: { input: 4000 } })
  })

  test('a ticket whose only usage is in the ledger counts in spent so far', async () => {
    const costing = await withLedger([line(1, 2_000_000, ON(1))], { byRef: [ticket(1)] })

    expect(await spent(costing, [ticket(1)])).toMatchObject({ finished: 1, measured: 1, costs: [{ percent: 50, dollars: 2 }] })
  })

  test('a line with no ticket is in no ticket’s measured usage or spent so far, and the port counts it', async () => {
    const costing = await withLedger([line(1, 1000, ON(1)), line(2, 5_000_000, undefined)], { byRef: [ticket(1)] })

    expect(await measured(costing)).toMatchObject({ tickets: 1, average: { input: 1000 } })
    expect((await spent(costing, [ticket(1)]))?.costs).toEqual([{ percent: 50, dollars: 0.001 }])
    expect((await costing.agentSetupsView(costing.context)).records?.noTicket).toBe(1)
  })

  test('a line on another repo’s issue of the same number counts on no ticket of this one', async () => {
    const costing = await withLedger([line(1, 1000, ON(1, 'someone/else'))], { byRef: [ticket(1)] })

    expect(await measured(costing)).toMatchObject({ tickets: 0 })
  })

  test('a recorder’s comment for the session the ledger’s lines are of counts once, as the lines', async () => {
    const costing = await withLedger([line(1, 3000, ON(1))], { marked: [ticket(1, [comment(SESSION, 2500)])] })

    expect(await measured(costing)).toMatchObject({ tickets: 1, average: { input: 3000 } })
  })

  test('an open ticket read by ref counts in no measured usage until it finishes', async () => {
    const { finishedAt: _, ...open } = ticket(1)
    const costing = await withLedger([line(1, 1000, ON(1))], { byRef: [open] })

    expect(await measured(costing)).toMatchObject({ tickets: 0 })
  })

  test('reads by ref only the tickets the marked read didn’t give', async () => {
    const costing = await withLedger([line(1, 1000, ON(1))], { marked: [ticket(1, [comment('other-run', 1000)])] })

    expect(costing.refsAsked).toEqual([])
  })

  test('a read by ref that fails keeps the marked read and the tickets read by ref before, saying why', async () => {
    const costing = await withLedger([line(1, 1000, ON(1))], { byRef: [ticket(1)] })
    costing.byRefFails = 'unavailable'
    costing.marked = { ok: true, tickets: [ticket(2, [comment('run-2', 1000)])], incomplete: false }
    await costing.readRecords(costing.context)

    expect(await measured(costing)).toMatchObject({ tickets: 2, average: { input: 1000 } })
    expect((await costing.agentSetupsView(costing.context)).records?.failed?.reason).toBe('the tracker can’t be reached just now, or is limiting requests')
  })

  test.each([
    ['a usage comment', comment('run-2', 5000), { unmatched: 0, unreadable: { count: 0 } }],
    ['a comment that couldn’t be read', `${USAGE_COMMENT_MARKER_V1}\n\nnot a record`, { unreadable: { count: 0 } }],
  ])('a read by ref that fails doesn’t bring back %s the marked read no longer gives', async (_, removed, records) => {
    const costing = await withLedger([line(1, 1000, ON(1))], { marked: [ticket(2, [removed])], byRef: [ticket(1)] })
    costing.byRefFails = 'unavailable'
    costing.marked = { ok: true, tickets: [], incomplete: false }
    await costing.readRecords(costing.context)

    expect(await measured(costing)).toMatchObject({ tickets: 1, average: { input: 1000 } })
    expect((await costing.agentSetupsView(costing.context)).records).toMatchObject(records)
  })

  test('a ticket read by ref before, then found by its comment, counts its lines once when the read by ref fails', async () => {
    const costing = await withLedger([line(1, 1000, ON(1)), line(2, 1000, ON(2))], { byRef: [ticket(1), ticket(2)] })
    costing.byRefFails = 'unavailable'
    costing.marked = { ok: true, tickets: [ticket(1, [comment('run-1', 500)])], incomplete: false }
    await costing.readRecords(costing.context)

    expect(await measured(costing)).toMatchObject({ tickets: 2, average: { input: (1500 + 1000) / 2 } })
  })

  test('a usage comment named in the export log doesn’t count beside its lines; once the month’s files are gone, it counts from the tracker', async () => {
    const runId = `${createHash('sha256').update(SESSION).digest('hex')}/00000000-0000-4000-8000-0000000000aa`
    const costing = await withLedger([line(1, 3000, ON(1))], { marked: [ticket(1, [posted(runId, 1, 3000)])] })
    costing.exported = [runId]

    expect(await measured(costing)).toMatchObject({ tickets: 1, average: { input: 3000 } })

    costing.ledger = []
    costing.exported = []
    expect(await measured(costing)).toMatchObject({ tickets: 1, average: { input: 3000 } })

    costing.ledger = [line(1, 3000, ON(1))]
    expect(await measured(costing)).toMatchObject({ tickets: 1, average: { input: 6000 } })
  })

  test('the browser build, handing no ledger, counts none', async () => {
    const costing = await withLedger([line(1, 1000, ON(1))], { byRef: [ticket(1)] })

    expect((await costing.agentSetupsView(costing.browserContext)).records).toBeUndefined()
  })
})

describe('ledger lines on a parent, such as a spec, read by ref (ADR 0012)', () => {
  /** Spec 20, with `leaves`: finished on day 20 of November, or open. */
  const spec = (leaves: NonNullable<MarkedTicket['leaves']>, finished = true): MarkedTicket => {
    const { finishedAt: _, ...open } = ticket(20)
    return { ...open, leaves, ...(finished && { finishedAt: finishedOn(20) }) }
  }
  const done = (number: number) => ({ id: `I_${number}`, finishedAt: finishedOn(number) })
  const open = (number: number) => ({ id: `I_${number}` })

  test.each([
    ['finished', true],
    ['open', false],
  ])('are spread over its finished leaves, the parent %s, and count on no ticket of its own', async (_, finished) => {
    const costing = await withLedger([line(1, 3000, ON(20)), line(2, 1000, ON(1))], {
      byRef: [spec([done(1), done(2), done(3), open(4)], finished), ticket(1)],
    })

    // 1: 1,000 of its own and a share of 1,000; 2 and 3: their shares
    expect(await measured(costing)).toMatchObject({ tickets: 3, average: { input: 4000 / 3 } })
  })

  test.each([
    ['finished', true],
    ['open', false],
  ])('stay unspread with no leaf finished, the parent %s: measured for none, and in spent so far split over its leaves', async (_, finished) => {
    const costing = await withLedger([line(1, 2_000_000, ON(20)), line(2, 1_000_000, ON(6))], { byRef: [spec([open(1), open(2)], finished), ticket(6)] })

    expect(await measured(costing)).toMatchObject({ tickets: 1, average: { input: 1_000_000 } })
    expect(await spent(costing, [ticket(6)], ['I_1'])).toMatchObject({ shared: { tickets: 1, dollars: 1 } })
    expect((await costing.agentSetupsView(costing.context)).records).toMatchObject({ unspread: 1 })
  })

  test('on a sub-parent are spread over its own leaves, beside its parent’s over all of them', async () => {
    const sub = { ...ticket(21), leaves: [done(1)] }
    const costing = await withLedger([line(1, 3000, ON(20)), line(2, 2000, ON(21))], { byRef: [spec([done(1), done(2), done(3)]), sub] })

    // 1: 1,000 of the spec's and all 2,000 of the sub-parent's; 2 and 3: 1,000 of the spec's
    expect(await measured(costing)).toMatchObject({ tickets: 3, average: { input: 5000 / 3 } })
  })

  test('count the same once their comment is posted and read back', async () => {
    const parent = spec([done(1), done(2)], false)
    const costing = await withLedger([line(1, 3000, ON(20))], { byRef: [parent] })
    const before = await costing.agentSetupsView(costing.context, { setup: 1 })
    const runId = `${createHash('sha256').update(SESSION).digest('hex')}/00000000-0000-4000-8000-0000000000aa`
    costing.marked = { ok: true, tickets: [{ ...parent, comments: [posted(runId, 20, 3000)] }], incomplete: false }
    costing.exported = [runId]
    await costing.readRecords(costing.context)

    expect(before.form?.measured).toMatchObject({ tickets: 2, average: { input: 1500 } })
    expect(await costing.agentSetupsView(costing.context, { setup: 1 })).toEqual(before)
  })

  test('are still spread when a later read by ref fails', async () => {
    const costing = await withLedger([line(1, 3000, ON(20))], { byRef: [spec([done(1), done(2)], false)] })
    costing.byRefFails = 'unavailable'
    await costing.readRecords(costing.context)

    expect(await measured(costing)).toMatchObject({ tickets: 2, average: { input: 1500 } })
  })
})
