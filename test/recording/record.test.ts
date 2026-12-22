import { readFileSync } from 'node:fs'
import { Ajv2020 } from 'ajv/dist/2020.js'
import { describe, expect, test } from 'vitest'
import { assistantLine, recordingForTest, SESSION, userLine } from './recordingForTest.ts'

// recording/'s record (spec #489, ADRs 0009 and 0011): a session's responses past its cursor, each one ledger line in
// the month file of its time, written once by its id across every session, with its last line's tokens; a turn it
// can't read held, with the cursor stopped there; `<synthetic>` and zeroed copies dropped; non-JSON lines lost.
const at = recordingForTest()

const schema = JSON.parse(readFileSync(new URL('../../docs/design/usage-record.schema.json', import.meta.url), 'utf8')) as object
const valid = new Ajv2020({ strict: true }).compile(schema)

const FORK = 'fork-session/00000000-0000-4000-8000-000000000001.jsonl'
const FORK_COPY = 'fork-session/00000000-0000-4000-8000-000000000002.jsonl'
const COPY_SESSION = '00000000-0000-4000-8000-000000000002'

/** The ledger's lines, as recording reads them back: their ids, outputs and sessions. */
async function ledger() {
  return (await at.open().lines()).map((line) => ({
    id: line['forecaster.record.id'].slice(11, 19),
    output: line['gen_ai.usage.output_tokens'],
    session: line['gen_ai.conversation.id'],
  }))
}

describe('a session’s responses', () => {
  test('3 responses streamed over 8 lines give 3 lines, each with its last line’s time and tokens, input counting cache', async () => {
    const recorded = await at.open().record(at.session(at.fixture(FORK)))

    expect(recorded).toEqual({ status: 'recorded', written: 3, held: 0, lost: 0 })
    const lines = at.read('usage/2026-12.jsonl').trimEnd().split('\n')
    expect(lines).toHaveLength(3)
    expect(JSON.parse(lines[2]!)).toEqual({
      'forecaster.record.version': 1,
      'forecaster.record.id': 'claudeCode:63b8c9ab7b101aaa5e4cf92ca7125d80e973a0dff91dab656ceae5889bccd0b0',
      'forecaster.record.kind': 'response',
      'forecaster.recorder': 'hook',
      time: '2026-12-20T05:40:36.628Z',
      'forecaster.recorded_at': '2026-12-20T09:00:00.000Z',
      'forecaster.harness.name': 'claudeCode',
      'forecaster.harness.version': '2.1.331',
      'gen_ai.provider.name': 'anthropic',
      'gen_ai.response.model': 'claude-opus-5-5',
      'gen_ai.request.reasoning.level': 'medium',
      'gen_ai.conversation.id': SESSION,
      'gen_ai.usage.input_tokens': 73860,
      'gen_ai.usage.cache_read.input_tokens': 63882,
      'gen_ai.usage.cache_write.input_tokens': 9976,
      'gen_ai.usage.output_tokens': 661,
    })
    expect(lines.map((line) => valid(JSON.parse(line)))).toEqual([true, true, true])
  })

  test('a response’s tokens are its last line’s, a later line holding more output', async () => {
    const path = at.transcript('streamed', [
      assistantLine({}, { output_tokens: 5 }),
      userLine(),
      assistantLine({ timestamp: '2026-12-20T05:39:40.000Z' }, { output_tokens: 80 }),
    ])

    await at.open().record(at.session(path))

    expect((await at.open().lines()).map((line) => [line.time, line['gen_ai.usage.output_tokens']])).toEqual([['2026-12-20T05:39:40.000Z', 80]])
  })

  test('responses on either side of a month’s end go into the file of each one’s own month', async () => {
    const path = at.transcript('months', [
      assistantLine({ timestamp: '2026-11-30T23:59:59.000Z' }),
      assistantLine({ timestamp: '2026-12-01T00:00:01.000Z', message: { ...messageOf(assistantLine()), id: 'msg_2' } }),
    ])

    await at.open().record(at.session(path))

    expect(
      at
        .read('usage/2026-11.jsonl')
        .trimEnd()
        .split('\n')
        .map((line) => JSON.parse(line).time),
    ).toEqual(['2026-11-30T23:59:59.000Z'])
    expect(
      at
        .read('usage/2026-12.jsonl')
        .trimEnd()
        .split('\n')
        .map((line) => JSON.parse(line).time),
    ).toEqual(['2026-12-01T00:00:01.000Z'])
  })

  test('effort is `effort`, never `perTurnEffort`, and a response with none is recorded with null', async () => {
    const path = at.transcript('efforts', [
      assistantLine({ effort: 'low', perTurnEffort: 'max' }),
      assistantLine({ effort: undefined, message: { ...messageOf(assistantLine()), id: 'msg_2', model: 'claude-haiku-4-5' } }),
      assistantLine({ effort: null, message: { ...messageOf(assistantLine()), id: 'msg_3' } }),
    ])

    await at.open().record(at.session(path))

    expect((await at.open().lines()).map((line) => line['gen_ai.request.reasoning.level'])).toEqual(['low', null, null])
  })

  test('a session read again writes only the responses past its cursor', async () => {
    const path = at.transcript('again', [assistantLine()])
    await at.open().record(at.session(path))
    at.append(path, [assistantLine({ message: { ...messageOf(assistantLine()), id: 'msg_2' } })])

    const recorded = await at.open().record(at.session(path))

    expect(recorded).toMatchObject({ written: 1 })
    expect((await ledger()).map((line) => line.id)).toEqual(['116b88f1', 'efe8f849'])
  })
})

describe('each response once', () => {
  test('a fork’s copied lines, read after the source, write nothing, and its synthetic last line is dropped', async () => {
    await at.open().record(at.session(at.fixture(FORK)))

    const copy = await at.open().record(at.session(at.fixture(FORK_COPY), COPY_SESSION))

    expect(copy).toEqual({ status: 'recorded', written: 0, held: 0, lost: 0 })
    expect(await ledger()).toHaveLength(3)
  })

  test('a fork’s copy read first gives the same 3 lines, naming the session that made each request', async () => {
    await at.open().record(at.session(at.fixture(FORK_COPY), COPY_SESSION))
    await at.open().record(at.session(at.fixture(FORK)))

    expect((await ledger()).map((line) => line.session)).toEqual([SESSION, SESSION, SESSION])
  })

  test('a response whose id another session wrote into another month’s file isn’t written again', async () => {
    await at.open().record(at.session(at.transcript('november', [assistantLine({ timestamp: '2026-11-30T23:59:59.000Z' })]), 'other-session'))

    const later = await at.open().record(at.session(at.transcript('december', [assistantLine({ timestamp: '2026-12-01T00:00:01.000Z' })])))

    expect(later).toMatchObject({ written: 0 })
    expect(at.read('usage/2026-11.jsonl').trimEnd().split('\n')).toHaveLength(1)
    expect(() => at.read('usage/2026-12.jsonl')).toThrow('ENOENT')
  })

  test('a compaction’s zeroed copies are dropped: 3 lines with the first lines’ counts', async () => {
    await at.open().record(at.session(at.fixture('auto-compact/00000000-0000-4000-8000-000000000001.jsonl')))

    expect((await ledger()).map((line) => line.output)).toEqual([360, 296, 661])
  })

  test('a /btw replay of a response under a new requestId, keyed by message.id, writes nothing', async () => {
    await at.open().record(at.session(at.fixture('btw/00000000-0000-4000-8000-000000000001.jsonl')))

    const replay = await at.open().record(at.session(at.fixture('btw/00000000-0000-4000-8000-000000000001/subagents/agent-side-question.jsonl')))

    expect(replay).toMatchObject({ written: 0 })
    expect(await ledger()).toHaveLength(3)
  })
})

describe('held, not guessed', () => {
  /** The held turn's message, a response of its own. */
  const SECOND = { ...messageOf(assistantLine()), id: 'msg_2' }

  test.each([
    ['message.model', { message: { ...SECOND, model: undefined } }],
    ['message.id', { message: { ...SECOND, id: undefined } }],
    ['requestId', { requestId: undefined }],
    ['timestamp', { timestamp: undefined }],
    ['a timestamp that isn’t an instant', { timestamp: 'yesterday' }],
    ['gitBranch', { gitBranch: undefined }],
    ['version', { version: undefined }],
    ['an effort of the wrong kind', { effort: 3 }],
    ['an effort Claude Code has no level of', { effort: 'ultra' }],
    ['a requestSessionId of the wrong kind', { requestSessionId: 7 }],
    ['a forkedFrom with no session', { forkedFrom: {} }],
    ['message.usage', { message: { ...SECOND, usage: undefined } }],
  ])('a turn missing %s holds it and the rest: the turns before it are written, and a later read retries', async (_, fields) => {
    const path = at.transcript('held', [
      assistantLine(),
      assistantLine({ message: SECOND, ...fields }),
      assistantLine({ message: { ...messageOf(assistantLine()), id: 'msg_3' } }),
    ])

    const first = await at.open().record(at.session(path))
    const retried = await at.open().record(at.session(path))

    expect(first).toEqual({ status: 'recorded', written: 1, held: 2, lost: 0 })
    expect(retried).toEqual({ status: 'recorded', written: 0, held: 2, lost: 0 })
  })

  test.each(['input_tokens', 'cache_read_input_tokens', 'cache_creation_input_tokens', 'output_tokens'])(
    'a turn whose %s isn’t a count is held',
    async (count) => {
      const path = at.transcript('count', [assistantLine({}, { [count]: -1 })])

      expect(await at.open().record(at.session(path))).toMatchObject({ written: 0, held: 1 })
    },
  )

  test('a cut-off last line waits with the response before it, which it may go on, written whole once the line is', async () => {
    const whole = assistantLine({ timestamp: '2026-12-20T05:39:40.000Z' }, { output_tokens: 80 })
    const path = at.transcript('cut', [assistantLine({}, { output_tokens: 5 }), whole.slice(0, 40)], { cutOff: true })

    const first = await at.open().record(at.session(path))
    at.append(path, [whole.slice(40)])
    const second = await at.open().record(at.session(path))

    expect([first, second]).toEqual([
      { status: 'recorded', written: 0, held: 0, lost: 0 },
      { status: 'recorded', written: 1, held: 0, lost: 0 },
    ])
    expect((await at.open().lines()).map((line) => line['gen_ai.usage.output_tokens'])).toEqual([80])
  })

  test.each([
    ['missing a field', { requestId: undefined }],
    ['of an effort Claude Code has no level of', { effort: 'ultra' }],
  ])('a response whose later line is %s waits whole, then is written with that line’s tokens', async (_, fields) => {
    const first = assistantLine({}, { output_tokens: 5 })
    const session = at.session(at.transcript('later', [first, assistantLine(fields, { output_tokens: 80 })]))
    expect(await at.open().record(session)).toMatchObject({ written: 0, held: 1 })

    at.transcript('later', [first, assistantLine({}, { output_tokens: 80 })])
    await at.open().record(session)

    expect((await ledger()).map((line) => line.output)).toEqual([80])
  })

  test('a response before another’s cut-off line waits too, and both are written once that line is whole', async () => {
    const second = assistantLine({ message: SECOND })
    const path = at.transcript('cut', [assistantLine(), second.slice(0, 40)], { cutOff: true })
    expect(await at.open().record(at.session(path))).toMatchObject({ written: 0 })

    at.append(path, [second.slice(40)])

    expect(await at.open().record(at.session(path))).toMatchObject({ written: 2 })
  })

  test('a lost line inside a held response is counted lost only once the response is read', async () => {
    const lines = (last: string) => at.transcript('lost', [assistantLine(), 'not json', last])
    const session = at.session(lines(assistantLine({ requestId: undefined })))
    expect(await at.open().record(session)).toMatchObject({ held: 1, lost: 0 })

    lines(assistantLine())

    expect(await at.open().record(session)).toMatchObject({ written: 1, lost: 1 })
    expect(await at.open().counts()).toMatchObject({ lost: 1 })
  })

  test('a non-JSON line before the last is skipped and counted lost once; the lines after it are written', async () => {
    const path = at.transcript('lost', ['{"type":"assistant", oops', userLine(), assistantLine()])

    const first = await at.open().record(at.session(path))
    const again = await at.open().record(at.session(path))

    expect([first, again]).toEqual([
      { status: 'recorded', written: 1, held: 0, lost: 1 },
      { status: 'recorded', written: 0, held: 0, lost: 0 },
    ])
  })

  test('a transcript not on disk writes nothing', async () => {
    expect(await at.open().record(at.session('/nowhere/session.jsonl'))).toEqual({ status: 'recorded', written: 0, held: 0, lost: 0 })
  })
})

/** The `message` of an assistant line, to lay fields over. */
function messageOf(line: string): Record<string, unknown> {
  return (JSON.parse(line) as { message: Record<string, unknown> }).message
}
