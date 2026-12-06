import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { describe, expect, test } from 'vitest'
import { recordUsage, type RecorderIo } from '../../scripts/recordUsage.ts'

// The recorder (scripts/recordUsage.ts, spec #451), on recorded Claude Code `result` events: one model as
// `--output-format json` gives it, several as `stream-json` does. Posting goes through an injected runner for `gh` and
// a transport for Jira. The built app's copy (dist/recordUsage.js, built by the global setup) is run once as a user runs it.

const fixture = (name: string): string => readFileSync(new URL(`fixtures/${name}`, import.meta.url), 'utf8')
const ONE_MODEL = fixture('result-one-model.json')
const SEVERAL = fixture('result-several-models.stream.jsonl')

const LABELS = ['--harness', 'claudeCode', '--harness-version', '2.1.331', '--effort', 'high']
const NOW = '2026-12-06T09:00:00Z'

/** What the recorder was given and did: each command it ran, with its stdin, and each request it sent. */
function recorder(stdin: string, { status = 0, answer = 201, env = {} }: { status?: number; answer?: number; env?: Record<string, string> } = {}) {
  const ran: { command: string; args: readonly string[]; input: string }[] = []
  const sent: { url: string; init: RequestInit }[] = []
  const io: RecorderIo = {
    stdin,
    env,
    now: () => NOW,
    run: async (command, args, input) => {
      ran.push({ command, args, input })
      return { status, stderr: status === 0 ? '' : 'HTTP 404: Not Found' }
    },
    transport: async (url, init) => {
      sent.push({ url, init })
      return new Response('{}', { status: answer })
    },
  }
  return { io, ran, sent }
}

/** The JSON block of a record's comment. */
const fieldsOf = (comment: string): unknown => JSON.parse(comment.slice(comment.indexOf('{'), comment.lastIndexOf('}') + 1))

describe('the record it prints', () => {
  test('from json, one model: its tokens by kind, thinking inside output, both cache-write lifetimes summed', async () => {
    const { stdout, code } = await recordUsage(['--print', ...LABELS], recorder(ONE_MODEL).io)

    expect(code).toBe(0)
    expect(stdout.startsWith('Forecaster usage record v1\n\n```json\n')).toBe(true)
    expect(fieldsOf(stdout)).toEqual({
      version: 1,
      runId: '6f1c2b9e-3d4a-4e8b-9a51-0c7d2e8f4b13',
      timestamp: NOW,
      harness: 'claudeCode',
      harnessVersion: '2.1.331',
      effort: 'high',
      models: [{ provider: 'anthropic', id: 'claude-opus-5-5', tokens: { input: 512, output: 41207, cacheWrite: 84211, cacheRead: 2311870 } }],
    })
  })

  test('from stream-json, several models: the last result line’s, each model by provider and id', async () => {
    const { stdout } = await recordUsage(['--print', ...LABELS], recorder(SEVERAL).io)

    expect(fieldsOf(stdout)).toMatchObject({
      runId: 'a3e9d1c4-7b2f-4f60-8c15-9e4d0b6a2f87',
      models: [
        { provider: 'anthropic', id: 'claude-haiku-5-5', tokens: { input: 520, output: 10211, cacheWrite: 33000, cacheRead: 320400 } },
        { provider: 'anthropic', id: 'claude-opus-5-5', tokens: { input: 1210, output: 80110, cacheWrite: 200000, cacheRead: 4800000 } },
      ],
    })
  })

  test('is the same, byte for byte, on a rerun of the same input', async () => {
    const args = ['--print', ...LABELS, '--timestamp', '2026-12-01T10:00:00Z']

    const first = await recordUsage(args, recorder(SEVERAL).io)
    const rerun = await recordUsage(args, { ...recorder(SEVERAL).io, now: () => '2027-01-01T00:00:00Z' })

    expect(rerun.stdout).toBe(first.stdout)
  })
})

describe('it refuses, posting nothing', () => {
  test.each([
    ['an event that isn’t a result', '{"type":"assistant","session_id":"s"}', LABELS, 'Not recorded: it isn’t a result event (its type is assistant).'],
    ['a result with no modelUsage', '{"type":"result","session_id":"s"}', LABELS, 'Not recorded: the result event has no modelUsage.'],
    ['nothing on stdin', '', LABELS, 'Not recorded: nothing came on stdin.'],
    ['no effort', ONE_MODEL, LABELS.slice(0, 4), 'Give --effort.'],
    ['an effort Claude Code hasn’t', ONE_MODEL, [...LABELS.slice(0, 4), '--effort', 'minimal'], 'Not recorded: its effort isn’t one of Claude Code’s'],
    ['a harness other than Claude Code', ONE_MODEL, ['--harness', 'codex', '--harness-version', '1', '--effort', 'high'], 'Claude Code runs only'],
    ['no ticket, unprinted', ONE_MODEL, LABELS, 'Give the ticket to post on'],
    ['a ticket on neither tracker', ONE_MODEL, ['--ticket', 'issue twelve', ...LABELS], 'isn’t a GitHub issue'],
  ])('%s', async (_, stdin, args, said) => {
    const { io, ran, sent } = recorder(stdin)

    const { code, stderr } = await recordUsage(args, io)

    expect(code).toBe(1)
    expect(stderr).toContain(said)
    expect([ran, sent]).toEqual([[], []])
  })
})

describe('posting on GitHub', () => {
  test.each([
    ['by number', '460', ['460']],
    ['in a repo', 'acme/shop#460', ['460', '--repo', 'acme/shop']],
    ['by URL', 'https://github.com/acme/shop/issues/460', ['https://github.com/acme/shop/issues/460']],
  ])('%s, runs gh issue comment with the record on stdin', async (_, ticket, issue) => {
    const { io, ran } = recorder(ONE_MODEL)
    const printed = await recordUsage(['--print', ...LABELS], recorder(ONE_MODEL).io)

    const { code } = await recordUsage(['--ticket', ticket, ...LABELS], io)

    expect(code).toBe(0)
    expect(ran).toEqual([{ command: 'gh', args: ['issue', 'comment', ...issue, '--body-file', '-'], input: printed.stdout }])
  })

  test('says why when gh fails', async () => {
    const { stderr, code } = await recordUsage(['--ticket', '460', ...LABELS], recorder(ONE_MODEL, { status: 1 }).io)

    expect(code).toBe(1)
    expect(stderr).toBe('Not posted: gh issue comment failed (exit 1).\nHTTP 404: Not Found\n')
  })
})

describe('posting on Jira', () => {
  const ENV = { FORECASTER_JIRA_SITE: 'acme.atlassian.net', FORECASTER_JIRA_EMAIL: 'em@acme.test', FORECASTER_JIRA_TOKEN: 'secret' }

  test('posts the record as the issue’s comment, as the account and token the environment gives', async () => {
    const { io, sent } = recorder(ONE_MODEL, { env: ENV })
    const printed = await recordUsage(['--print', ...LABELS], recorder(ONE_MODEL).io)

    expect((await recordUsage(['--ticket', 'SHOP-460', ...LABELS], io)).code).toBe(0)
    expect(sent).toEqual([
      {
        url: 'https://acme.atlassian.net/rest/api/2/issue/SHOP-460/comment',
        init: {
          method: 'POST',
          headers: { authorization: `Basic ${btoa('em@acme.test:secret')}`, accept: 'application/json', 'content-type': 'application/json' },
          body: JSON.stringify({ body: printed.stdout }),
        },
      },
    ])
  })

  test.each([
    [
      'with no token in the environment',
      { ...ENV, FORECASTER_JIRA_TOKEN: '' },
      201,
      'Not posted: set FORECASTER_JIRA_SITE, FORECASTER_JIRA_EMAIL, FORECASTER_JIRA_TOKEN',
    ],
    ['when Jira refuses it', ENV, 403, 'Not posted: Jira answered 403 for SHOP-460.'],
  ])('fails %s', async (_, env, answer, said) => {
    const { stderr, code } = await recordUsage(['--ticket', 'SHOP-460', ...LABELS], recorder(ONE_MODEL, { env, answer }).io)

    expect(code).toBe(1)
    expect(stderr).toContain(said)
  })
})

test('the built app’s recorder runs with Node, reading the event on stdin', () => {
  const built = new URL('../../dist/recordUsage.js', import.meta.url)

  const stdout = execFileSync('node', [built.pathname, '--print', ...LABELS, '--timestamp', NOW], { input: SEVERAL, encoding: 'utf8' })

  expect(stdout).toContain('"runId": "a3e9d1c4-7b2f-4f60-8c15-9e4d0b6a2f87"')
})
