import { createHash } from 'node:crypto'
import { describe, expect, test } from 'vitest'
import type { CostEdit, MarkedTicket, TokenKind } from '../../src/cost/index.js'
import { writeUsageComment, type UsageCommentV1, type UsageCommentV2 } from '../../src/cost/usageRecord.js'
import { costingForTest, type CostingForTest } from './costingForTest.js'

// Usage comments read once before matching (spec #489, "Run ids and reading records"): a comment `S` left out beside
// a version 2 one whose run id starts with `S`'s hash, on any ticket; then a run id counted once, on the leaf where a
// leaf and its parent both carry it; then a ticket's comments matched to a setup, a ticket of mixed setups to none.

type Tokens = Record<TokenKind, number>

const OPUS = { provider: 'anthropic', id: 'claude-opus-5-5' }
const SONNET = { provider: 'anthropic', id: 'claude-sonnet-5-5' }
const SESSION = '1b0c9f2e-5d4a-4c3b-9a8e-7f6d5c4b3a21'
/** sha256 of `SESSION`, by Node's own hash. */
const HASH = createHash('sha256').update(SESSION, 'utf8').digest('hex')

const tokens = (input: number): Tokens => ({ input, output: 0, cacheWrite: 0, cacheRead: 0 })

/** The command-line recorder's comment of run `runId` at medium on Opus using `input` tokens, changed as `change` says. */
const v1 = (runId: string, input: number, change: Partial<UsageCommentV1> = {}): string =>
  writeUsageComment({
    version: 1,
    runId,
    timestamp: '2026-11-20T10:00:00Z',
    harness: 'claudeCode',
    harnessVersion: '2.1.0',
    effort: 'medium',
    models: [{ ...OPUS, tokens: tokens(input) }],
    ...change,
  })

/** A comment exported from a ledger onto issue `number`, of `SESSION`, at medium on Opus using `input` tokens. */
const v2 = (number: number, input: number, uuid = '0f8e6a52-3c1d-4b7e-9a2f-5d6c7b8a9e01'): string =>
  writeUsageComment({
    version: 2,
    runId: `${HASH}/${uuid}`,
    ticket: { tracker: 'github', project: 'shop-team/shop', ref: String(number) },
    timestamp: '2026-11-20T10:00:00Z',
    harness: 'claudeCode',
    harnessVersion: '2.1.331',
    effort: 'medium',
    models: [{ ...OPUS, tokens: tokens(input) }],
  } satisfies UsageCommentV2)

/** Issue `number`, finished on day `number` of November, with `comments`. */
const ticket = (number: number, comments: string[], change: Partial<MarkedTicket> = {}): MarkedTicket => ({
  id: `I_${number}`,
  url: `https://github.com/shop-team/shop/issues/${number}`,
  finishedAt: new Date(Date.UTC(2026, 10, number, 10)).toISOString(),
  comments,
  ...change,
})

/** Issue `number` as a parent's leaf, finished as `ticket` has it. */
const finished = (number: number) => ({ id: `I_${number}`, finishedAt: new Date(Date.UTC(2026, 10, number, 10)).toISOString() })

const ADD_OPUS: CostEdit = { kind: 'addSetup', harness: 'claudeCode', effort: 'medium', provider: 'anthropic', model: 'claude-opus-5-5' }

/** A costing with setup 1, Claude Code · claude-opus-5-5 · medium, and `marked` read. */
async function withRecords(marked: MarkedTicket[]): Promise<CostingForTest> {
  const costing = costingForTest()
  await costing.submit(costing.context, ADD_OPUS)
  costing.marked = { ok: true, tickets: marked, incomplete: false }
  await costing.readRecords(costing.context)
  return costing
}

const measured = async (costing: CostingForTest) => (await costing.agentSetupsView(costing.context, { setup: 1 })).form?.measured
const shown = async (costing: CostingForTest) => (await costing.agentSetupsView(costing.context)).records

describe('a comment `S` beside a version 2 comment whose run id starts with `S`’s hash', () => {
  test('is left out on the same ticket', async () => {
    const costing = await withRecords([ticket(1, [v1(SESSION, 9000), v2(1, 1000)])])

    expect(await measured(costing)).toMatchObject({ tickets: 1, average: tokens(1000) })
  })

  test('is left out on another ticket, which then has none', async () => {
    const costing = await withRecords([ticket(1, [v1(SESSION, 9000)]), ticket(2, [v2(2, 1000)])])

    expect(await measured(costing)).toMatchObject({ tickets: 1, average: tokens(1000) })
  })

  test('counts where no version 2 comment of its session was read', async () => {
    const costing = await withRecords([ticket(1, [v1(SESSION, 9000)]), ticket(2, [v1('other-session', 1000)])])

    expect(await measured(costing)).toMatchObject({ tickets: 2, average: tokens(5000) })
  })
})

describe('a run id posted on several tickets', () => {
  test('counts once, on the leaf, where a leaf and its parent carry it', async () => {
    const leaf = ticket(1, [v1('run-1', 1000), v1('run-2', 500)], { parentId: 'I_2' })
    const costing = await withRecords([leaf, ticket(2, [v1('run-1', 1000)])])

    expect(await measured(costing)).toMatchObject({ tickets: 1, average: tokens(1500) })
  })

  test('counts once, on the leaf, where a parent of its parent carries it', async () => {
    const leaf = ticket(1, [v1('run-1', 1000), v1('run-2', 500)], { parentId: 'I_2' })
    const costing = await withRecords([leaf, ticket(2, [v1('run-3', 200)], { parentId: 'I_3' }), ticket(3, [v1('run-1', 1000)])])

    expect(await measured(costing)).toMatchObject({ tickets: 2, average: tokens((1500 + 200) / 2) })
  })

  test('counts once, on the newest finished, where neither is the other’s leaf', async () => {
    const costing = await withRecords([ticket(1, [v1('run-1', 1000), v1('run-2', 500)]), ticket(2, [v1('run-1', 1000)])])

    expect(await measured(costing)).toMatchObject({ tickets: 2, average: tokens(750) })
  })

  test.each([
    ['the leaf read first', (leaf: MarkedTicket, parent: MarkedTicket) => [leaf, parent]],
    ['the parent read first', (leaf: MarkedTicket, parent: MarkedTicket) => [parent, leaf]],
  ])('counts once, on the leaf, where only the parent’s leaves say it is one, %s', async (_, inOrder) => {
    const leaf = ticket(1, [v1('run-1', 1000), v1('run-2', 500)])
    const costing = await withRecords(inOrder(leaf, ticket(2, [v1('run-1', 1000)], { leaves: [finished(1), finished(3)] })))

    // none of run-1 is shared with leaf 3
    expect(await measured(costing)).toMatchObject({ tickets: 1, average: tokens(1500) })
  })

  test('counts once, on the newest finished, where the older is a leaf of another ticket', async () => {
    const costing = await withRecords([ticket(1, [v1('run-1', 1000), v1('run-2', 500)], { parentId: 'I_9' }), ticket(2, [v1('run-1', 1000)])])

    expect(await measured(costing)).toMatchObject({ tickets: 2, average: tokens(750) })
  })

  test('counts once, on the newest finished, where that is a parent of other leaves', async () => {
    const costing = await withRecords([
      ticket(1, [v1('run-1', 1000), v1('run-2', 500)]),
      ticket(2, [v1('run-1', 1000)], { leaves: [finished(3), finished(4), finished(5), finished(6)] }),
    ])

    // 1: its own 500; 3 to 6: 250 each of run-1
    expect(await measured(costing)).toMatchObject({ tickets: 5, average: tokens(300) })
  })
})

test('a ticket worked with a setup’s model through another provider isn’t measured for the setup', async () => {
  const bedrock = { ...OPUS, provider: 'amazon-bedrock', tokens: tokens(1000) }
  const costing = await withRecords([ticket(1, [v1('run-1', 1000, { models: [bedrock] })]), ticket(2, [v1('run-2', 3000)])])

  expect(await measured(costing)).toMatchObject({ tickets: 1, average: tokens(3000) })
  expect(await shown(costing)).toMatchObject({ unmatched: 1 })
})

describe('a finished ticket of mixed setups', () => {
  test.each([
    ['two efforts', () => v1('run-2', 1000, { effort: 'high' })],
    ['two main models', () => v1('run-2', 1000, { models: [{ ...SONNET, tokens: tokens(1000) }] })],
    ['a comment with no effort of another model', () => v2Changed(1, [{ ...SONNET, tokens: tokens(1000) }])],
  ])('of %s is measured for no setup, and Agent setups counts it', async (_, comment) => {
    const mixed = comment()
    const costing = await withRecords([ticket(1, [v1('run-1', 1000), mixed]), ticket(2, [v1('run-3', 3000)])])

    expect(await measured(costing)).toMatchObject({ tickets: 1, average: tokens(3000) })
    expect(await shown(costing)).toMatchObject({ mixed: 1 })
  })

  test('is recorded, so the Recording usage page doesn’t count it among what wasn’t', async () => {
    const costing = await withRecords([ticket(1, [v1('run-1', 1000), v1('run-2', 1000, { effort: 'high' })])])

    expect(await costing.recordingUsageView(costing.context)).not.toHaveProperty('mixed')
  })

  test('isn’t one where a comment with no effort is of the others’ model: it counts toward their setup', async () => {
    const costing = await withRecords([ticket(1, [v1('run-1', 1000), v2Changed(1, [{ ...OPUS, tokens: tokens(500) }])])])

    expect(await measured(costing)).toMatchObject({ tickets: 1, average: tokens(1500) })
    expect(await shown(costing)).toMatchObject({ mixed: 0 })
  })

  test('isn’t one where every comment names no effort, though it is measured for no setup', async () => {
    const costing = await withRecords([ticket(1, [v2Changed(1, [{ ...OPUS, tokens: tokens(500) }])]), ticket(2, [v1('run-3', 3000)])])

    expect(await measured(costing)).toMatchObject({ tickets: 1, average: tokens(3000) })
    expect(await shown(costing)).toMatchObject({ mixed: 0 })
  })
})

/** A version 2 comment on issue `number` naming no effort, of `models`. */
function v2Changed(number: number, models: UsageCommentV2['models']): string {
  return writeUsageComment({
    version: 2,
    runId: `${'b'.repeat(64)}/0f8e6a52-3c1d-4b7e-9a2f-5d6c7b8a9e02`,
    ticket: { tracker: 'github', project: 'shop-team/shop', ref: String(number) },
    timestamp: '2026-11-20T10:00:00Z',
    harness: 'claudeCode',
    harnessVersion: '2.1.331',
    effort: null,
    models,
  } satisfies UsageCommentV2)
}

describe('when the CI step last recorded (#609)', () => {
  /** A comment of `SESSION` on issue `number` at `timestamp`, stamped `ci` where the CI step posted it. */
  const posted = (number: number, uuid: string, timestamp: string, ci: boolean): string =>
    writeUsageComment({
      version: 2,
      runId: `${HASH}/${uuid}`,
      ticket: { tracker: 'github', project: 'shop-team/shop', ref: String(number) },
      timestamp,
      harness: 'claudeCode',
      harnessVersion: '2.1.331',
      effort: 'medium',
      models: [{ ...OPUS, tokens: tokens(100) }],
      ...(ci && { recorder: 'ci' as const }),
    } satisfies UsageCommentV2)

  test('is the latest timestamp of the comments stamped ci, on whichever ticket', async () => {
    const costing = await withRecords([
      ticket(1, [posted(1, '00000000-0000-4000-8000-000000000001', '2026-11-20T10:00:00Z', true)]),
      ticket(2, [
        posted(2, '00000000-0000-4000-8000-000000000002', '2026-11-22T08:30:00Z', true),
        posted(2, '00000000-0000-4000-8000-000000000003', '2026-11-25T10:00:00Z', false),
      ]),
    ])

    expect(await costing.recordingUsageView(costing.context)).toMatchObject({ ciLast: '2026-11-22T08:30:00Z' })
  })

  test('is none where no comment is stamped ci, or the context reads no tracker', async () => {
    const costing = await withRecords([ticket(1, [posted(1, '00000000-0000-4000-8000-000000000001', '2026-11-20T10:00:00Z', false)])])
    const { readMarked: _, ...browser } = costing.context

    expect(await costing.recordingUsageView(costing.context)).not.toHaveProperty('ciLast')
    expect(await costing.recordingUsageView(browser)).not.toHaveProperty('ciLast')
  })
})
