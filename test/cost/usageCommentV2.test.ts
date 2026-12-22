import { createHash } from 'node:crypto'
import { describe, expect, test } from 'vitest'
import type { MarkedTicket, TokenKind } from '../../src/cost/index.js'
import {
  exportUsageComment,
  readUsageComment,
  recordTokens,
  USAGE_COMMENT_MARKER_V2,
  writeUsageComment,
  type UsageCommentV1,
  type UsageCommentV2,
  type UsageRecord,
} from '../../src/cost/usageRecord.js'
import { costingForTest } from './costingForTest.js'

// The usage comment a ticket's usage records export as (spec #489, "Exporting to tickets"): version 2, under its own
// marker, its tokens summed per model, its run id the session id's sha256, a `/` and a uuid; and read back with the
// command-line recorder's version 1, each counting.

const SESSION = '1b0c9f2e-5d4a-4c3b-9a8e-7f6d5c4b3a21'
const UUID = '0f8e6a52-3c1d-4b7e-9a2f-5d6c7b8a9e01'
/** sha256 of `SESSION`, by Node's own hash. */
const HASH = createHash('sha256').update(SESSION, 'utf8').digest('hex')
const GITHUB = { tracker: 'github', project: 'shop-team/shop', ref: '214' } as const
const ON = 'https://github.com/shop-team/shop/issues/214'

/** A response on issue 214 in `SESSION`, at high on Opus, changed as `change` says. */
const line = (change: Partial<UsageRecord> = {}): UsageRecord => ({
  'forecaster.record.version': 1,
  'forecaster.record.id': `claudeCode:${'a'.repeat(64)}`,
  'forecaster.record.kind': 'response',
  'forecaster.recorder': 'hook',
  time: '2026-12-19T10:00:00Z',
  'forecaster.recorded_at': '2026-12-19T10:05:00Z',
  'forecaster.harness.name': 'claudeCode',
  'forecaster.harness.version': '2.1.331',
  'gen_ai.provider.name': 'anthropic',
  'gen_ai.response.model': 'claude-opus-5-5',
  'gen_ai.request.reasoning.level': 'high',
  'gen_ai.conversation.id': SESSION,
  'gen_ai.usage.input_tokens': 1_000,
  'gen_ai.usage.cache_read.input_tokens': 600,
  'gen_ai.usage.cache_write.input_tokens': 300,
  'gen_ai.usage.output_tokens': 50,
  'forecaster.ticket': GITHUB,
  ...change,
})

const tokens = (input: number, output: number, cacheWrite: number, cacheRead: number): Record<TokenKind, number> => ({ input, output, cacheWrite, cacheRead })

const exported = (records: UsageRecord[]): UsageCommentV2 => {
  const made = exportUsageComment(records, UUID)
  if (!made.ok) throw new Error(made.reason)
  return made.comment
}

test('cost/ prices a record’s uncached input as its input less both cache kinds', () => {
  expect(recordTokens(line())).toEqual(tokens(100, 50, 300, 600))
})

describe('a ticket’s records exported', () => {
  const { 'forecaster.ticket': _, ...withoutTicket } = line()
  const haiku = line({ 'gen_ai.response.model': 'claude-haiku-5-5', time: '2026-12-19T11:00:00Z', 'forecaster.harness.version': '2.1.332' })

  test('sum tokens per model into one version 2 comment, keeping its ticket, harness and effort', () => {
    expect(exported([line(), line(), haiku])).toEqual({
      version: 2,
      runId: `${HASH}/${UUID}`,
      ticket: GITHUB,
      timestamp: '2026-12-19T11:00:00Z',
      harness: 'claudeCode',
      harnessVersion: '2.1.332',
      effort: 'high',
      models: [
        { provider: 'anthropic', id: 'claude-haiku-5-5', tokens: tokens(100, 50, 300, 600) },
        { provider: 'anthropic', id: 'claude-opus-5-5', tokens: tokens(200, 100, 600, 1200) },
      ],
    })
  })

  test.each([
    ['55 bytes, filling one block', 'x'.repeat(55)],
    ['56 bytes, spilling into a second', 'x'.repeat(56)],
    ['several blocks', 's'.repeat(300)],
    ['letters beyond ASCII', 'séance-会话-🙂'],
  ])('take their run id’s hash of a session id of %s as sha256 does', (_, session) => {
    expect(exported([line({ 'gen_ai.conversation.id': session })]).runId).toBe(`${createHash('sha256').update(session, 'utf8').digest('hex')}/${UUID}`)
  })

  test('name the provider as models.dev does', () => {
    expect(exported([line({ 'gen_ai.provider.name': 'aws.bedrock' })]).models.map(({ provider }) => provider)).toEqual(['amazon-bedrock'])
  })

  test('keep an effort of none', () => {
    expect(exported([line({ 'gen_ai.request.reasoning.level': null })]).effort).toBeNull()
  })

  test('are written under the version 2 marker, the session id nowhere in it, and read back as written', () => {
    const comment = exported([line(), haiku])
    const written = writeUsageComment(comment)

    expect(written.split('\n')[0]).toBe(USAGE_COMMENT_MARKER_V2)
    expect(written).toContain('"version": 2')
    expect(written).not.toContain(SESSION)
    expect(readUsageComment(written, ON)).toEqual({ ok: true, record: comment })
  })

  test.each([
    ['none', []],
    ['a record with no ticket', [line(), withoutTicket]],
    ['records of two tickets', [line(), line({ 'forecaster.ticket': { ...GITHUB, ref: '215' } })]],
    ['records of two sessions', [line(), line({ 'gen_ai.conversation.id': 'another' })]],
    ['records at two efforts', [line(), line({ 'gen_ai.request.reasoning.level': 'low' })]],
  ])('can’t be %s', (_, records) => {
    expect(exportUsageComment(records, UUID).ok).toBe(false)
  })

  test('can’t be given a uuid that isn’t a lowercase one', () => {
    expect(exportUsageComment([line()], UUID.toUpperCase()).ok).toBe(false)
  })
})

describe('a version 2 comment read', () => {
  const written = writeUsageComment(exported([line()]))

  test.each([
    ['a run id that is the session id', written.replace(`${HASH}/${UUID}`, SESSION)],
    ['a run id with no uuid', written.replace(`${HASH}/${UUID}`, HASH)],
    ['a run id whose hash is short', written.replace(`${HASH}/`, `${HASH.slice(1)}/`)],
    ['an effort the harness hasn’t', written.replace('"effort": "high"', '"effort": "minimal"')],
    ['no ticket', written.replace(/ {2}"ticket": \{[^}]*\},\n/, '')],
  ])('with %s is unreadable', (_, comment) => {
    expect(readUsageComment(comment, ON).ok).toBe(false)
  })

  test.each([
    ['another issue', 'https://github.com/shop-team/shop/issues/215'],
    ['another repo’s issue', 'https://github.com/shop-team/web/issues/214'],
    ['a Jira issue', 'https://acme.atlassian.net/browse/SHOP-214'],
    ['a link that isn’t one', 'issue 214'],
  ])('on %s than it names is unreadable', (_, url) => {
    expect(readUsageComment(written, url).ok).toBe(false)
  })

  test('naming a Jira issue reads on that issue alone', () => {
    const jira = writeUsageComment(exported([line({ 'forecaster.ticket': { tracker: 'jira', site: 'acme.atlassian.net', project: 'SHOP', ref: 'SHOP-7' } })]))

    expect(readUsageComment(jira, 'https://acme.atlassian.net/browse/SHOP-7').ok).toBe(true)
    expect(readUsageComment(jira, 'https://acme.atlassian.net/browse/SHOP-8').ok).toBe(false)
    expect(readUsageComment(jira, 'https://other.atlassian.net/browse/SHOP-7').ok).toBe(false)
  })
})

describe('the CI step’s stamp (#609)', () => {
  const ci = (change: Partial<UsageRecord> = {}) => line({ 'forecaster.recorder': 'ci', ...change })

  test('lines the CI step recorded export as a comment stamped ci, written after its effort and read back the same', () => {
    const comment = exported([ci(), ci({ 'forecaster.record.id': `claudeCode:${'b'.repeat(64)}` })])
    const written = writeUsageComment(comment)

    expect(comment.recorder).toBe('ci')
    expect(written).toContain('  "effort": "high",\n  "recorder": "ci",\n  "models": [')
    expect(readUsageComment(written, ON)).toEqual({ ok: true, record: comment })
  })

  test('lines of any other recorder, or of the CI step’s with another’s, export unstamped', () => {
    expect(exported([line()])).not.toHaveProperty('recorder')
    expect(exported([ci(), line({ 'forecaster.record.id': `claudeCode:${'b'.repeat(64)}` })])).not.toHaveProperty('recorder')
    expect(writeUsageComment(exported([line()]))).not.toContain('recorder')
  })

  test.each([
    ['another recorder', (written: string) => written.replace('"recorder": "ci"', '"recorder": "hook"')],
    [
      'a version 1 comment',
      (written: string) => written.replace(USAGE_COMMENT_MARKER_V2, 'Forecaster usage record v1').replace('"version": 2', '"version": 1'),
    ],
  ])('stamped with %s, a comment is unreadable', (_, change) => {
    expect(readUsageComment(change(writeUsageComment(exported([ci()]))), ON).ok).toBe(false)
  })
})

describe('usage comments of both versions read from the tracker', () => {
  const ADD_OPUS_HIGH = { kind: 'addSetup', harness: 'claudeCode', effort: 'high', provider: 'anthropic', model: 'claude-opus-5-5' } as const
  const v1 = (runId: string): string =>
    writeUsageComment({
      version: 1,
      runId,
      timestamp: '2026-11-20T10:00:00Z',
      harness: 'claudeCode',
      harnessVersion: '2.1.0',
      effort: 'high',
      models: [{ provider: 'anthropic', id: 'claude-opus-5-5', tokens: tokens(1000, 0, 0, 0) }],
    } satisfies UsageCommentV1)
  const v2 = (change: Partial<UsageRecord> = {}): string => writeUsageComment(exported([line(change)]))
  const issue = (number: number, comments: string[]): MarkedTicket => ({
    id: `I_${number}`,
    url: `https://github.com/shop-team/shop/issues/${number}`,
    finishedAt: `2026-12-${String(number - 200).padStart(2, '0')}T10:00:00Z`,
    comments,
  })

  async function read(tickets: MarkedTicket[]) {
    const costing = costingForTest()
    costing.marked = { ok: true, tickets, incomplete: false }
    await costing.readRecords(costing.context)
    return costing
  }

  test('each count, once though the tracker gives both kinds under each marker', async () => {
    const costing = await read([issue(213, [v1('run-1')]), issue(214, [v1('run-2'), v2()])])

    expect((await costing.agentSetupsView(costing.context)).records).toMatchObject({ unmatched: 3, unreadable: { count: 0 } })
  })

  test('a version 2 comment on another ticket than it names is unreadable', async () => {
    const costing = await read([issue(213, [v2()])])

    expect((await costing.agentSetupsView(costing.context)).records).toMatchObject({ unmatched: 0, unreadable: { count: 1 } })
  })

  test('a comment naming no effort matches no setup, and isn’t offered as one', async () => {
    const costing = await read([issue(214, [v1('run-1'), v2({ 'gen_ai.request.reasoning.level': null })])])

    expect((await costing.agentSetupsView(costing.context)).records).toMatchObject({
      unmatched: 2,
      unmatchedSetups: [{ name: 'Claude Code · claude-opus-5-5 · high', runs: 1 }],
    })
    await costing.submit(costing.context, ADD_OPUS_HIGH)
    expect((await costing.agentSetupsView(costing.context)).records).toMatchObject({ unmatched: 1, unmatchedSetups: [] })
  })

  test('a comment naming no effort counts toward its ticket with the comments of its model that match a setup', async () => {
    const alone = v2({ 'gen_ai.request.reasoning.level': null, 'forecaster.ticket': { ...GITHUB, ref: '213' }, 'gen_ai.conversation.id': 'other' })
    const costing = await read([issue(213, [alone]), issue(214, [v1('run-1'), v2({ 'gen_ai.request.reasoning.level': null })])])
    await costing.submit(costing.context, ADD_OPUS_HIGH)

    expect((await costing.agentSetupsView(costing.context, { setup: 1 })).form?.measured).toMatchObject({ tickets: 1, average: tokens(1100, 50, 300, 600) })
  })
})
