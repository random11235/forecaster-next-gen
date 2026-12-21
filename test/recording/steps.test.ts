import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { describe, expect, test } from 'vitest'
import { assistantLine, recordingForTest } from './recordingForTest.ts'

// A response whose usage lists steps besides its own (ADR 0009, as #615 amends it): an advisor's call, a fallback to
// another model, a compaction. Each model other than the response's own is recorded at its own steps added up; its own
// model at the higher of its own steps added up and the total less the other models' steps, each count on its own.
// The fixtures are #596's advisor/ and #615's advisor-included/, fallback/ and compaction/: fork-session/…0001 with
// the last response's usage changed (test/recording/fixtures/transcripts/README.md).
const at = recordingForTest()

/** The response the fixtures give steps to, the last of three. */
const STEPPED = 'msg_fixture03'
const idOf = (key: string) => `claudeCode:${createHash('sha256').update(key).digest('hex')}`

/** Uncached input, cache reads, cache writes and output. */
type Counts = [number, number, number, number]

/** The ledger's lines of the stepped response, by model: their counts, and each line's id. */
async function steppedLines(): Promise<Record<string, { counts: Counts; id: string }>> {
  const ids = [idOf(STEPPED), ...['claude-fable-5-2', 'claude-sonnet-5-5'].map((model) => idOf(`${STEPPED}\n${model}`))]
  const stepped = (await at.open().lines()).filter((line) => ids.includes(line['forecaster.record.id']))
  return Object.fromEntries(
    stepped.map((line) => {
      const cacheRead = line['gen_ai.usage.cache_read.input_tokens']
      const cacheWrite = line['gen_ai.usage.cache_write.input_tokens']
      const counts: Counts = [line['gen_ai.usage.input_tokens'] - cacheRead - cacheWrite, cacheRead, cacheWrite, line['gen_ai.usage.output_tokens']]
      return [line['gen_ai.response.model'], { counts, id: line['forecaster.record.id'] }]
    }),
  )
}

const add = (...counts: Counts[]): Counts => counts.reduce((a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2], a[3] + b[3]])
const record = (fixture: string) => at.open().record(at.session(at.fixture(`${fixture}/00000000-0000-4000-8000-000000000001.jsonl`)))

/** The fixtures' steps, as they count them: the response's own on claude-opus-5-5, and the advisor's, fallback's and compaction's. */
const OWN: Counts = [2, 63882, 9976, 661]
const ADVISOR: Counts = [3, 0, 41205, 812]
const FALLBACK: Counts = [4, 63882, 0, 120]
const COMPACTION: Counts = [1, 20000, 0, 300]

describe('a response with steps is recorded, not held', () => {
  test('a total that leaves the advisor’s step out: the steps added up, the advisor’s under its own model', async () => {
    // advisor/'s top-level counts are its `message` step's alone
    expect(await record('advisor')).toEqual({ status: 'recorded', written: 4, held: 0, lost: 0 })

    const lines = await steppedLines()
    expect(lines).toEqual({
      'claude-opus-5-5': { counts: OWN, id: idOf(STEPPED) },
      'claude-fable-5-2': { counts: ADVISOR, id: idOf(`${STEPPED}\nclaude-fable-5-2`) },
    })
    expect(add(lines['claude-opus-5-5']!.counts, lines['claude-fable-5-2']!.counts)).toEqual(add(OWN, ADVISOR))
  })

  test('a total that includes the advisor’s step: the total, the advisor’s tokens once, under its own model alone', async () => {
    // advisor-included/'s top-level counts are both steps added up: 5, 63882, 51181, 1473
    expect(await record('advisor-included')).toEqual({ status: 'recorded', written: 4, held: 0, lost: 0 })

    const lines = await steppedLines()
    expect(lines['claude-opus-5-5']!.counts).toEqual(OWN)
    expect(lines['claude-fable-5-2']!.counts).toEqual(ADVISOR)
    expect(add(lines['claude-opus-5-5']!.counts, lines['claude-fable-5-2']!.counts)).toEqual([5, 63882, 51181, 1473])
  })

  test('a fallback to another model is recorded under that model, with its own counts', async () => {
    // fallback/'s top-level counts include the fallback's step
    expect(await record('fallback')).toEqual({ status: 'recorded', written: 4, held: 0, lost: 0 })

    expect(await steppedLines()).toEqual({
      'claude-opus-5-5': { counts: OWN, id: idOf(STEPPED) },
      'claude-sonnet-5-5': { counts: FALLBACK, id: idOf(`${STEPPED}\nclaude-sonnet-5-5`) },
    })
  })

  test('a compaction’s step naming no model is the response’s own: one line, its steps added up', async () => {
    // compaction/'s top-level counts leave the compaction's step out, so its steps, added up, are higher
    expect(await record('compaction')).toEqual({ status: 'recorded', written: 3, held: 0, lost: 0 })

    expect(await steppedLines()).toEqual({ 'claude-opus-5-5': { counts: add(OWN, COMPACTION), id: idOf(STEPPED) } })
  })

  test('each count is compared on its own: a total higher in one count and lower in another takes the higher of each', async () => {
    const step = { type: 'compaction', input_tokens: 9, cache_read_input_tokens: 0, cache_creation_input_tokens: 0, output_tokens: 0 }
    const own = { type: 'message', input_tokens: 2, cache_read_input_tokens: 1000, cache_creation_input_tokens: 100, output_tokens: 50 }
    const path = at.transcript('each', [assistantLine({}, { output_tokens: 70, iterations: [step, own] })])

    await at.open().record(at.session(path))

    const [line] = await at.open().lines()
    expect([line!['gen_ai.usage.input_tokens'] - 1100, line!['gen_ai.usage.output_tokens']]).toEqual([11, 70])
  })

  test('the responses after one with an advisor’s step are no longer held', async () => {
    const advisor = {
      type: 'advisor_message',
      model: 'claude-fable-5-2',
      input_tokens: 3,
      cache_read_input_tokens: 0,
      cache_creation_input_tokens: 5,
      output_tokens: 8,
    }
    const own = { type: 'message', input_tokens: 2, cache_read_input_tokens: 1000, cache_creation_input_tokens: 100, output_tokens: 50 }
    const second = JSON.parse(assistantLine()) as { message: Record<string, unknown> }
    const path = at.transcript('after', [assistantLine({}, { iterations: [own, advisor] }), assistantLine({ message: { ...second.message, id: 'msg_2' } })])

    expect(await at.open().record(at.session(path))).toEqual({ status: 'recorded', written: 3, held: 0, lost: 0 })
  })

  test('a response held under the old rule, still in its transcript, is recorded on the next read, and counted once', async () => {
    // the old rule stopped the cursor at the stepped response's first line, its two responses before it written
    const path = at.fixture('advisor/00000000-0000-4000-8000-000000000001.jsonl')
    const lines = readFileSync(path, 'utf8').trimEnd().split('\n')
    const first = lines.findIndex((line) => line.includes(`"id":"${STEPPED}"`))
    const before = at.transcript('held-before', lines.slice(0, first))
    await at.open().record(at.session(before))
    at.append(before, lines.slice(first))

    const next = await at.open().record(at.session(before))
    const again = await at.open().record(at.session(before))
    const sweptToo = await at.open().record(at.session(path))

    expect([next, again, sweptToo]).toMatchObject([{ written: 2, held: 0 }, { written: 0 }, { written: 0 }])
    expect(await at.open().lines()).toHaveLength(4)
    expect((await steppedLines())['claude-fable-5-2']!.counts).toEqual(ADVISOR)
  })
})

describe('held as before', () => {
  const own = { type: 'message', input_tokens: 2, cache_read_input_tokens: 1000, cache_creation_input_tokens: 100, output_tokens: 50 }

  test.each([
    ['a step of a type no rule reads', [own, { ...own, type: 'tool_message' }]],
    ['a step with no type', [own, { input_tokens: 1, cache_read_input_tokens: 0, cache_creation_input_tokens: 0, output_tokens: 1 }]],
    ['a step missing a count', [own, { type: 'advisor_message', model: 'claude-fable-5-2', input_tokens: 3, output_tokens: 8 }]],
    [
      'the response’s own step missing a count, beside another',
      [
        { type: 'message', input_tokens: 2, output_tokens: 50 },
        { ...own, type: 'compaction' },
      ],
    ],
    ['a step whose model isn’t text', [own, { ...own, type: 'advisor_message', model: 7 }]],
    ['iterations that aren’t a list', { ...own }],
  ])('%s holds its response', async (_, iterations) => {
    const path = at.transcript('held', [assistantLine({}, { iterations })])

    expect(await at.open().record(at.session(path))).toEqual({ status: 'recorded', written: 0, held: 1, lost: 0 })
  })
})
