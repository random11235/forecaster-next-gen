import { describe, expect, test } from 'vitest'
import { costingForTest } from './costingForTest.js'
import {
  readUsageComment,
  USAGE_COMMENT_MARKER_V1,
  usageCommentOfResult,
  writeUsageComment,
  type RunLabels,
  type UsageComment,
} from '../../src/cost/usageRecord.js'

// The usage record's format (spec #451): written as the marker line and a fenced JSON block, and read back strictly,
// a field missing or wrong making it unreadable, never defaulted.

const HAIKU = { provider: 'anthropic', id: 'claude-haiku-5-5', tokens: { input: 520, output: 10211, cacheWrite: 33000, cacheRead: 320400 } }
const OPUS = { provider: 'anthropic', id: 'claude-opus-5-5', tokens: { input: 1210, output: 80110, cacheWrite: 200000, cacheRead: 4800000 } }

/** The ticket a comment is read on. */
const ON = 'https://github.com/shop-team/shop/issues/214'

const RECORD: UsageComment = {
  version: 1,
  runId: 'a3e9d1c4-7b2f-4f60-8c15-9e4d0b6a2f87',
  timestamp: '2026-12-06T09:00:00Z',
  harness: 'claudeCode',
  harnessVersion: '2.1.331',
  effort: 'high',
  models: [HAIKU, OPUS],
}

/** The record's comment with its JSON fields changed by `change`. */
function changed(change: (fields: Record<string, unknown>) => void): string {
  const comment = writeUsageComment(RECORD)
  const json = comment.slice(comment.indexOf('{'), comment.lastIndexOf('}') + 1)
  const fields = JSON.parse(json) as Record<string, unknown>
  change(fields)
  return comment.replace(json, JSON.stringify(fields, null, 2))
}

/** The first model in a record's JSON fields. */
function firstModel(fields: Record<string, unknown>): Record<string, unknown> & { tokens: Record<string, number> } {
  const [first] = fields.models as (Record<string, unknown> & { tokens: Record<string, number> })[]
  if (!first) throw new Error('The record has no models.')
  return first
}

/** The first model's tokens in a record's JSON fields. */
const firstTokens = (fields: Record<string, unknown>): Record<string, number> => firstModel(fields).tokens

describe('a usage record', () => {
  test('is written as the marker line, then a fenced JSON block of version 1 holding no cost', () => {
    const comment = writeUsageComment(RECORD)

    expect(comment.split('\n').slice(0, 3)).toEqual([USAGE_COMMENT_MARKER_V1, '', '```json'])
    expect(comment).toContain('"version": 1')
    expect(comment).not.toMatch(/cost/i)
    expect(comment.trimEnd().endsWith('```')).toBe(true)
  })

  test('is written byte for byte as the command-line recorder has always written it', () => {
    expect(writeUsageComment(RECORD)).toBe(`Forecaster usage record v1

\`\`\`json
{
  "version": 1,
  "runId": "a3e9d1c4-7b2f-4f60-8c15-9e4d0b6a2f87",
  "timestamp": "2026-12-06T09:00:00Z",
  "harness": "claudeCode",
  "harnessVersion": "2.1.331",
  "effort": "high",
  "models": [
    {
      "provider": "anthropic",
      "id": "claude-haiku-5-5",
      "tokens": {
        "input": 520,
        "output": 10211,
        "cacheWrite": 33000,
        "cacheRead": 320400
      }
    },
    {
      "provider": "anthropic",
      "id": "claude-opus-5-5",
      "tokens": {
        "input": 1210,
        "output": 80110,
        "cacheWrite": 200000,
        "cacheRead": 4800000
      }
    }
  ]
}
\`\`\`
`)
  })

  test('reads back as written, models in a fixed order, so the same record is written byte for byte the same', () => {
    const reversed = writeUsageComment({ ...RECORD, models: [...RECORD.models].reverse() })

    expect(readUsageComment(writeUsageComment(RECORD), ON)).toEqual({ ok: true, record: RECORD })
    expect(reversed).toBe(writeUsageComment(RECORD))
  })

  test('of one model used through two providers reads back with both', () => {
    const both = { ...RECORD, models: [{ ...OPUS, provider: 'amazon-bedrock' }, OPUS] }

    expect(readUsageComment(writeUsageComment(both), ON)).toEqual({ ok: true, record: both })
  })

  test('reads from a comment with Windows line ends', () => {
    expect(readUsageComment(writeUsageComment(RECORD).replace(/\n/g, '\r\n'), ON)).toEqual({ ok: true, record: RECORD })
  })

  test.each([
    ['no marker', `Usage\n${writeUsageComment(RECORD)}`],
    ['no fenced block', `${USAGE_COMMENT_MARKER_V1}\n\n{}`],
    ['text between the marker and the block', writeUsageComment(RECORD).replace('\n\n', '\n\nUsage:\n')],
    ['text after the block', `${writeUsageComment(RECORD)}\nThanks!`],
    ['a day that doesn’t exist', changed((fields) => (fields.timestamp = '2026-02-30T09:00:00Z'))],
    ['JSON that isn’t', `${USAGE_COMMENT_MARKER_V1}\n\n\`\`\`json\n{ version: 1 }\n\`\`\``],
    ['JSON that isn’t an object', `${USAGE_COMMENT_MARKER_V1}\n\n\`\`\`json\n[]\n\`\`\``],
    ['another version', changed((fields) => (fields.version = 2))],
    ['no run id', changed((fields) => delete fields.runId)],
    ['a run id with a /', changed((fields) => (fields.runId = `${'a'.repeat(64)}/a3e9d1c4-7b2f-4f60-8c15-9e4d0b6a2f87`))],
    ['the marker of version 2', writeUsageComment(RECORD).replace('record v1', 'record v2')],
    ['a timestamp that isn’t an instant', changed((fields) => (fields.timestamp = '6 Dec 2026'))],
    ['an unknown harness', changed((fields) => (fields.harness = 'cursor'))],
    ['no harness version', changed((fields) => (fields.harnessVersion = ''))],
    ['an effort the harness hasn’t', changed((fields) => (fields.effort = 'minimal'))],
    ['an effort that isn’t text', changed((fields) => (fields.effort = 3))],
    ['no models', changed((fields) => (fields.models = []))],
    ['one model twice, though written', writeUsageComment({ ...RECORD, models: [OPUS, OPUS] })],
    ['a cost on a model', changed((fields) => (firstModel(fields).costUSD = 1.2))],
    ['a model with no id', changed((fields) => delete firstModel(fields).id)],
    ['a kind of token missing', changed((fields) => delete firstTokens(fields).cacheRead)],
    ['a kind of token no record has', changed((fields) => (firstTokens(fields).reasoning = 5))],
    ['tokens that aren’t an object', changed((fields) => Object.assign(firstModel(fields), { tokens: null }))],
    ['a count that isn’t whole', changed((fields) => (firstTokens(fields).input = 1.5))],
    ['a cost', changed((fields) => (fields.costUSD = 9.04))],
  ])('with %s is unreadable', (_, comment) => {
    expect(readUsageComment(comment, ON).ok).toBe(false)
  })
})

describe('a usage record of a Claude Code `result` event', () => {
  const LABELS: RunLabels = { harness: 'claudeCode', harnessVersion: '2.1.331', effort: 'high', timestamp: '2026-12-06T09:00:00Z' }
  /** A model's usage in `modelUsage`, as Claude Code counts it. */
  const used = ({ tokens }: typeof OPUS, provider?: unknown) => ({
    inputTokens: tokens.input,
    outputTokens: tokens.output,
    cacheCreationInputTokens: tokens.cacheWrite,
    cacheReadInputTokens: tokens.cacheRead,
    ...(provider !== undefined && { provider }),
  })
  const result = (modelUsage: unknown) => ({ type: 'result', session_id: RECORD.runId, modelUsage })

  test('holds each model’s tokens by kind, its run id the session’s, and the labels the run gave', () => {
    expect(usageCommentOfResult(result({ 'claude-opus-5-5': used(OPUS), 'claude-haiku-5-5': used(HAIKU) }), LABELS)).toEqual({ ok: true, record: RECORD })
  })

  test.each([
    ['none given', undefined, 'anthropic'],
    ['Claude Code’s firstParty', 'firstParty', 'anthropic'],
    ['bedrock', 'bedrock', 'amazon-bedrock'],
    ['one models.dev has no name of its own for', 'foundry', 'foundry'],
  ])('names the provider as models.dev does: %s', (_, provider, named) => {
    const read = usageCommentOfResult(result({ 'claude-opus-5-5': used(OPUS, provider) }), LABELS)

    expect(read.ok && read.record.models.map(({ provider }) => provider)).toEqual([named])
  })

  test.each([
    ['an event that isn’t an object', 'result', LABELS, 'it isn’t a result event'],
    ['another type of event', { type: 'assistant' }, LABELS, 'it isn’t a result event (its type is assistant)'],
    ['no modelUsage', { type: 'result', session_id: 's' }, LABELS, 'the result event has no modelUsage'],
    ['an empty modelUsage', result({}), LABELS, 'the result event has no modelUsage'],
    ['a model’s usage that isn’t an object', result({ 'claude-opus-5-5': 5 }), LABELS, "modelUsage's claude-opus-5-5 isn’t an object"],
    [
      'another harness',
      result({ 'claude-opus-5-5': used(OPUS) }),
      { ...LABELS, harness: 'codex' },
      'the recorder records Claude Code runs only: give --harness claudeCode',
    ],
  ])('refuses %s, saying why', (_, event, labels, reason) => {
    expect(usageCommentOfResult(event, labels)).toEqual({ ok: false, reason })
  })
})

test('the Recording usage page names Claude Code’s levels, and its example is a record the tool reads', async () => {
  const costing = costingForTest()
  const view = await costing.recordingUsageView(costing.context)

  expect(view.harness).toEqual({ harness: 'claudeCode', name: 'Claude Code', efforts: ['low', 'medium', 'high', 'xhigh', 'max'], provider: 'anthropic' })
  expect(readUsageComment(view.example, ON).ok).toBe(true)
})
