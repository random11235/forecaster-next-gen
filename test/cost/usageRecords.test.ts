import { describe, expect, test } from 'vitest'
import { USAGE_COMMENT_MARKER_V1, USAGE_COMMENT_MARKER_V2, writeUsageComment, type UsageCommentV1 } from '../../src/cost/usageRecord.js'
import type { MarkedTicket } from '../../src/cost/index.js'
import { costingForTest, type CostingForTest } from './costingForTest.js'

// Usage records read from the tracker (ticket #461): through the context's reader of marked comments, with the marker
// cost/ names; each comment parsed, its record's fields kept, and what they come to shown on Agent setups.

const TOKENS = { input: 1000, output: 2000, cacheWrite: 3000, cacheRead: 4000 }

/** A record of a Claude Code run at medium on Opus 5.5, its run id `runId`, changed as `change` says. */
const record = (runId: string, change: Partial<UsageCommentV1> = {}): string =>
  writeUsageComment({
    version: 1,
    runId,
    timestamp: '2026-11-20T10:00:00Z',
    harness: 'claudeCode',
    harnessVersion: '2.1.0',
    effort: 'medium',
    models: [{ provider: 'anthropic', id: 'claude-opus-5-5', tokens: TOKENS }],
    ...change,
  })

const ticket = (number: number, comments: string[]): MarkedTicket => ({
  id: `I_${number}`,
  url: `https://github.com/shop-team/shop/issues/${number}`,
  finishedAt: `2026-11-${String(number).padStart(2, '0')}T10:00:00Z`,
  comments,
})

const OPUS_MEDIUM = { kind: 'addSetup', harness: 'claudeCode', effort: 'medium', provider: 'anthropic', model: 'claude-opus-5-5' } as const

async function readAgain(costing: CostingForTest) {
  return costing.submit(costing.context, { kind: 'readRecords' })
}

const records = async (costing: CostingForTest) => (await costing.agentSetupsView(costing.context)).records

describe('reading records', () => {
  test('asks the tracker for the comments opening with either usage comment marker', async () => {
    const costing = costingForTest()

    await costing.readRecords(costing.context)

    expect(costing.markers).toEqual([USAGE_COMMENT_MARKER_V1, USAGE_COMMENT_MARKER_V2])
  })

  test('before any read, says none has been made, offering to read them', async () => {
    const costing = costingForTest()

    expect(await records(costing)).toEqual({ unmatched: 0, unmatchedSetups: [], mixed: 0, unspread: 0, unreadable: { count: 0, tickets: [] } })
  })

  test('says when they were last read', async () => {
    const costing = costingForTest()
    await costing.readRecords(costing.context)
    costing.at('2026-12-07T08:00:00Z')

    expect(await readAgain(costing)).toEqual({ saved: true, opening: {} })

    expect((await records(costing))?.readAt).toBe('2026-12-07T08:00:00Z')
  })

  test('“Read records again” at a setup opens that setup', async () => {
    const costing = costingForTest()
    await costing.submit(costing.context, OPUS_MEDIUM)

    expect(await costing.submit(costing.context, { kind: 'readRecords', setup: 1 })).toEqual({ saved: true, opening: { setup: 1 } })
  })

  test('a failed read keeps the records read before, saying why', async () => {
    const costing = costingForTest()
    costing.marked = { ok: true, tickets: [ticket(3, [record('run-1')])], incomplete: false }
    await costing.readRecords(costing.context)
    costing.marked = { ok: false, failure: 'unauthorised' }
    costing.at('2026-12-07T08:00:00Z')

    await readAgain(costing)

    expect(await records(costing)).toEqual({
      readAt: '2026-12-06T09:00:00Z',
      failed: { at: '2026-12-07T08:00:00Z', reason: 'the tracker refused the token' },
      unmatched: 1,
      mixed: 0,
      unspread: 0,
      unmatchedSetups: [
        { name: 'Claude Code · claude-opus-5-5 · medium', harness: 'claudeCode', effort: 'medium', provider: 'anthropic', model: 'claude-opus-5-5', runs: 1 },
      ],
      unreadable: { count: 0, tickets: [] },
    })
  })

  test('a failed first read says why, with none read', async () => {
    const costing = costingForTest()
    costing.marked = { ok: false, failure: 'notConnected' }

    await costing.readRecords(costing.context)

    expect(await records(costing)).toEqual({
      failed: { at: '2026-12-06T09:00:00Z', reason: 'no tracker is connected' },
      unmatched: 0,
      mixed: 0,
      unspread: 0,
      unmatchedSetups: [],
      unreadable: { count: 0, tickets: [] },
    })
  })

  test('in the browser build, which reads no tracker, reads none and shows none', async () => {
    const costing = costingForTest()

    await costing.submit(costing.browserContext, { kind: 'readRecords' })

    expect(costing.markers).toEqual([])
    expect((await costing.agentSetupsView(costing.browserContext)).records).toBeUndefined()
  })
})

describe('records matching no setup', () => {
  test('are counted, each run once by its run id, from any commenter, whatever their harness version', async () => {
    const costing = costingForTest()
    costing.marked = {
      ok: true,
      tickets: [ticket(3, [record('run-1'), record('run-2', { harnessVersion: '2.2.0' })]), ticket(4, [record('run-1')])],
      incomplete: false,
    }
    await costing.readRecords(costing.context)

    expect((await records(costing))?.unmatched).toBe(2)
  })

  test('leave out those matching a setup’s harness, model and effort, the harness version aside', async () => {
    const costing = costingForTest()
    const sonnet = [{ provider: 'anthropic', id: 'claude-sonnet-5-5', tokens: TOKENS }]
    costing.marked = {
      ok: true,
      tickets: [
        ticket(3, [record('run-1'), record('run-2', { harnessVersion: '9.0.0' }), record('run-3', { effort: 'high' }), record('run-4', { models: sonnet })]),
      ],
      incomplete: false,
    }
    await costing.readRecords(costing.context)

    await costing.submit(costing.context, OPUS_MEDIUM)

    expect((await records(costing))?.unmatched).toBe(2)
  })
})

describe('records that couldn’t be read', () => {
  test('are counted, linking the tickets they are on by issue number or key, and fill nothing in', async () => {
    const costing = costingForTest()
    const noRunId = record('run-1').replace('"runId": "run-1",\n', '')
    const jira = { ...ticket(12, [`${USAGE_COMMENT_MARKER_V1}\n\nnot a record`]), url: 'https://acme.atlassian.net/browse/SHOP-12/' }
    costing.marked = {
      ok: true,
      tickets: [ticket(3, [noRunId, record('run-2')]), jira, ticket(4, [record('run-3')])],
      incomplete: false,
    }
    await costing.readRecords(costing.context)

    expect(await records(costing)).toEqual({
      readAt: '2026-12-06T09:00:00Z',
      unmatched: 2,
      mixed: 0,
      unspread: 0,
      unmatchedSetups: [
        { name: 'Claude Code · claude-opus-5-5 · medium', harness: 'claudeCode', effort: 'medium', provider: 'anthropic', model: 'claude-opus-5-5', runs: 2 },
      ],
      unreadable: {
        count: 2,
        tickets: [
          { url: 'https://github.com/shop-team/shop/issues/3', name: '#3' },
          { url: 'https://acme.atlassian.net/browse/SHOP-12/', name: 'SHOP-12' },
        ],
      },
    })
  })

  test('a read replacing them counts only its own', async () => {
    const costing = costingForTest()
    costing.marked = { ok: true, tickets: [ticket(3, ['Forecaster usage record v1'])], incomplete: false }
    await costing.readRecords(costing.context)
    costing.marked = { ok: true, tickets: [], incomplete: false }

    await readAgain(costing)

    expect((await records(costing))?.unreadable).toEqual({ count: 0, tickets: [] })
  })
})
