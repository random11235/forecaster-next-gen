import { readFileSync } from 'node:fs'
import { Ajv2020 } from 'ajv/dist/2020.js'
import { describe, expect, test } from 'vitest'
import { readUsageRecord, readUsageRecords, writeUsageRecord, type UsageRecord } from '../../src/cost/usageRecord.js'

// The usage record (spec #489, "The ledger"): one model response as one ledger line, JSON in a fixed key order, so the
// same response is the same bytes, read back strictly, and valid under the JSON Schema the repo publishes.

const LINE: UsageRecord = {
  'forecaster.record.version': 1,
  'forecaster.record.id': `claudeCode:${'a'.repeat(64)}`,
  'forecaster.record.kind': 'response',
  'forecaster.recorder': 'hook',
  time: '2026-12-19T10:00:00.123Z',
  'forecaster.recorded_at': '2026-12-19T10:05:00Z',
  'forecaster.harness.name': 'claudeCode',
  'forecaster.harness.version': '2.1.331',
  'gen_ai.provider.name': 'anthropic',
  'gen_ai.response.model': 'claude-opus-5-5-20261201',
  'gen_ai.request.reasoning.level': 'high',
  'gen_ai.conversation.id': '1b0c9f2e-5d4a-4c3b-9a8e-7f6d5c4b3a21',
  'gen_ai.usage.input_tokens': 120_000,
  'gen_ai.usage.cache_read.input_tokens': 100_000,
  'gen_ai.usage.cache_write.input_tokens': 15_000,
  'gen_ai.usage.output_tokens': 3_000,
  'gen_ai.usage.reasoning.output_tokens': 1_000,
  'forecaster.usage.cache_write_1h.input_tokens': 5_000,
  'forecaster.speed': 'normal',
  'forecaster.ticket': { tracker: 'github', project: 'shop-team/shop', ref: '214' },
}

const OPTIONAL = ['gen_ai.usage.reasoning.output_tokens', 'forecaster.usage.cache_write_1h.input_tokens', 'forecaster.speed', 'forecaster.ticket'] as const

const JIRA = { tracker: 'jira', site: 'acme.atlassian.net', project: 'SHOP', ref: 'SHOP-123' } as const

/** The line with `key` taken out. */
const without = (line: UsageRecord, key: string): UsageRecord => Object.fromEntries(Object.entries(line).filter(([name]) => name !== key)) as UsageRecord

/** The line written with its JSON fields changed by `change`. */
function changed(change: (fields: Record<string, unknown>) => void): string {
  const fields = JSON.parse(writeUsageRecord(LINE)) as Record<string, unknown>
  change(fields)
  return JSON.stringify(fields)
}

const schema = JSON.parse(readFileSync(new URL('../../docs/design/usage-record.schema.json', import.meta.url), 'utf8')) as object
const valid = new Ajv2020({ strict: true }).compile(schema)

describe('a usage record, as a ledger line', () => {
  test.each([
    ['a GitHub ticket', LINE],
    ['a Jira ticket', { ...LINE, 'forecaster.ticket': JIRA }],
    ['no ticket', without(LINE, 'forecaster.ticket')],
    ['no effort', { ...LINE, 'gen_ai.request.reasoning.level': null }],
    ...OPTIONAL.map((key): [string, UsageRecord] => [`no ${key}`, without(LINE, key)]),
  ])('with %s round-trips byte for byte, valid under the JSON Schema', (_, line) => {
    const written = writeUsageRecord(line)
    const read = readUsageRecord(written)

    expect(read).toEqual({ status: 'read', record: line })
    expect(read.status === 'read' && writeUsageRecord(read.record)).toBe(written)
    expect(valid(JSON.parse(written)), JSON.stringify(valid.errors)).toBe(true)
  })

  test('is one line of JSON, its keys in a fixed order whatever order they were given in', () => {
    const reversed = Object.fromEntries(Object.entries(LINE).reverse()) as UsageRecord

    expect(writeUsageRecord(reversed)).toBe(writeUsageRecord(LINE))
    expect(writeUsageRecord(LINE)).not.toContain('\n')
    expect(Object.keys(JSON.parse(writeUsageRecord(LINE)) as object)[0]).toBe('forecaster.record.version')
  })

  test('with a key the schema doesn’t name is refused by the schema and unreadable', () => {
    const line = changed((fields) => (fields['gen_ai.usage.cost'] = 1.2))

    expect(valid(JSON.parse(line))).toBe(false)
    expect(readUsageRecord(line).status).toBe('unreadable')
  })

  test.each([
    'forecaster.record.id',
    'time',
    'gen_ai.conversation.id',
    'gen_ai.request.reasoning.level',
    'gen_ai.usage.input_tokens',
    'gen_ai.usage.output_tokens',
  ])('missing %s is unreadable', (key) => {
    expect(readUsageRecord(changed((fields) => delete fields[key])).status).toBe('unreadable')
  })

  type Change = (fields: Record<string, unknown>) => void
  // the schema checks each field alone; a rule between fields is the reader's
  test.each<[string, Change]>([
    ['cache counts that exceed its input', (fields) => (fields['gen_ai.usage.input_tokens'] = 114_999)],
    ['reasoning that exceeds its output', (fields) => (fields['gen_ai.usage.reasoning.output_tokens'] = 3_001)],
    ['1-hour writes that exceed its cache writes', (fields) => (fields['forecaster.usage.cache_write_1h.input_tokens'] = 15_001)],
    ['an id of another harness', (fields) => (fields['forecaster.record.id'] = `codex:${'a'.repeat(64)}`)],
    ['an effort the harness hasn’t', (fields) => (fields['gen_ai.request.reasoning.level'] = 'minimal')],
    ['a Jira ticket of another project', (fields) => (fields['forecaster.ticket'] = { ...JIRA, ref: 'OPS-1' })],
  ])('with %s is unreadable', (_, change) => {
    expect(readUsageRecord(changed(change)).status).toBe('unreadable')
  })

  test.each<[string, Change]>([
    ['a count that isn’t whole', (fields) => (fields['gen_ai.usage.output_tokens'] = 1.5)],
    ['a negative count', (fields) => (fields['gen_ai.usage.cache_read.input_tokens'] = -1)],
    ['a time that isn’t an instant', (fields) => (fields.time = '19 Dec 2026')],
    ['an unknown recorder', (fields) => (fields['forecaster.recorder'] = 'cron')],
    ['an unknown kind', (fields) => (fields['forecaster.record.kind'] = 'turn')],
    ['an older version', (fields) => (fields['forecaster.record.version'] = 0)],
    ['an unknown harness', (fields) => (fields['forecaster.harness.name'] = 'cursor')],
    ['a write time that isn’t an instant', (fields) => (fields['forecaster.recorded_at'] = '2026-12-19')],
    ['a blank model', (fields) => (fields['gen_ai.response.model'] = ' ')],
    ['an unknown speed', (fields) => (fields['forecaster.speed'] = 'slow')],
    ['a GitHub ticket with no number', (fields) => (fields['forecaster.ticket'] = { tracker: 'github', project: 'shop-team/shop', ref: 'x' })],
    ['a ticket with a key no ticket has', (fields) => (fields['forecaster.ticket'] = { ...JIRA, branch: 'shop-123-fix' })],
  ])('with %s is unreadable, and refused by the schema', (_, change) => {
    const line = changed(change)

    expect(readUsageRecord(line).status).toBe('unreadable')
    expect(valid(JSON.parse(line))).toBe(false)
  })

  test.each(['[]', '{ not json', ''])('%j is unreadable', (line) => {
    expect(readUsageRecord(line).status).toBe('unreadable')
  })

  test('of a newer version than this reader knows is held, not dropped', () => {
    const newer = changed((fields) => ((fields['forecaster.record.version'] = 2), (fields['forecaster.new'] = true)))

    expect(readUsageRecord(newer)).toEqual({ status: 'held', version: 2 })
  })
})

describe('a ledger’s lines', () => {
  test('read in order, each unreadable one counted, each held one kept and counted', () => {
    const newer = changed((fields) => (fields['forecaster.record.version'] = 3))
    const other = { ...LINE, 'forecaster.record.id': `claudeCode:${'b'.repeat(64)}` }
    const ledger = `${writeUsageRecord(LINE)}\n{ not json\n${newer}\n${writeUsageRecord(other)}\n`

    expect(readUsageRecords(ledger)).toEqual({ records: [LINE, other], unreadable: 1, held: [newer] })
  })
})
