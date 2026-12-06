import { describe, expect, test } from 'vitest'
import { costingForTest } from './costingForTest.js'
import { readUsageRecord, USAGE_RECORD_MARKER, writeUsageRecord, type UsageRecord } from '../../src/cost/usageRecord.js'

// The usage record's format (spec #451): written as the marker line and a fenced JSON block, and read back strictly,
// a field missing or wrong making it unreadable, never defaulted.

const RECORD: UsageRecord = {
  version: 1,
  runId: 'a3e9d1c4-7b2f-4f60-8c15-9e4d0b6a2f87',
  timestamp: '2026-12-06T09:00:00Z',
  harness: 'claudeCode',
  harnessVersion: '2.1.331',
  effort: 'high',
  models: [
    { provider: 'anthropic', id: 'claude-haiku-5-5', tokens: { input: 520, output: 10211, cacheWrite: 33000, cacheRead: 320400 } },
    { provider: 'anthropic', id: 'claude-opus-5-5', tokens: { input: 1210, output: 80110, cacheWrite: 200000, cacheRead: 4800000 } },
  ],
}

/** The record's comment with its JSON fields changed by `change`. */
function changed(change: (fields: Record<string, unknown>) => void): string {
  const comment = writeUsageRecord(RECORD)
  const json = comment.slice(comment.indexOf('{'), comment.lastIndexOf('}') + 1)
  const fields = JSON.parse(json) as Record<string, unknown>
  change(fields)
  return comment.replace(json, JSON.stringify(fields, null, 2))
}

/** The first model's tokens in a record's JSON fields. */
function firstTokens(fields: Record<string, unknown>): Record<string, number> {
  const [first] = fields.models as { tokens: Record<string, number> }[]
  if (!first) throw new Error('The record has no models.')
  return first.tokens
}

describe('a usage record', () => {
  test('is written as the marker line, then a fenced JSON block of version 1 holding no cost', () => {
    const comment = writeUsageRecord(RECORD)

    expect(comment.split('\n').slice(0, 3)).toEqual([USAGE_RECORD_MARKER, '', '```json'])
    expect(comment).toContain('"version": 1')
    expect(comment).not.toMatch(/cost/i)
    expect(comment.trimEnd().endsWith('```')).toBe(true)
  })

  test('reads back as written, models in a fixed order, so the same record is written byte for byte the same', () => {
    const reversed = writeUsageRecord({ ...RECORD, models: [...RECORD.models].reverse() })

    expect(readUsageRecord(writeUsageRecord(RECORD))).toEqual({ ok: true, record: RECORD })
    expect(reversed).toBe(writeUsageRecord(RECORD))
  })

  test('reads from a comment with Windows line ends', () => {
    expect(readUsageRecord(writeUsageRecord(RECORD).replace(/\n/g, '\r\n'))).toEqual({ ok: true, record: RECORD })
  })

  test.each([
    ['no marker', `Usage\n${writeUsageRecord(RECORD)}`],
    ['no fenced block', `${USAGE_RECORD_MARKER}\n\n{}`],
    ['text between the marker and the block', writeUsageRecord(RECORD).replace('\n\n', '\n\nUsage:\n')],
    ['text after the block', `${writeUsageRecord(RECORD)}\nThanks!`],
    ['a day that doesn’t exist', changed((fields) => (fields.timestamp = '2026-02-30T09:00:00Z'))],
    ['JSON that isn’t', `${USAGE_RECORD_MARKER}\n\n\`\`\`json\n{ version: 1 }\n\`\`\``],
    ['another version', changed((fields) => (fields.version = 2))],
    ['no run id', changed((fields) => delete fields.runId)],
    ['a timestamp that isn’t an instant', changed((fields) => (fields.timestamp = '6 Dec 2026'))],
    ['an unknown harness', changed((fields) => (fields.harness = 'cursor'))],
    ['no harness version', changed((fields) => (fields.harnessVersion = ''))],
    ['an effort the harness hasn’t', changed((fields) => (fields.effort = 'minimal'))],
    ['no models', changed((fields) => (fields.models = []))],
    ['a kind of token missing', changed((fields) => delete firstTokens(fields).cacheRead)],
    ['a count that isn’t whole', changed((fields) => (firstTokens(fields).input = 1.5))],
    ['a cost', changed((fields) => (fields.costUSD = 9.04))],
  ])('with %s is unreadable', (_, comment) => {
    expect(readUsageRecord(comment).ok).toBe(false)
  })
})

test('the Recording usage page names Claude Code’s levels, and its example is a record the tool reads', async () => {
  const view = await costingForTest().recordingUsageView()

  expect(view.harness).toEqual({ harness: 'claudeCode', name: 'Claude Code', efforts: ['low', 'medium', 'high', 'xhigh', 'max'] })
  expect(readUsageRecord(view.example).ok).toBe(true)
})
