import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, test } from 'vitest'
import { recordCi, type CiJob, type UsageRecord } from '../../src/recording/recording.js'
import { assistantLine, recordingForTest, userLine } from './recordingForTest.ts'

// recording/'s CI step (spec #489, "The CI step"; #609): a GitHub Actions job's sessions recorded on its runner into a
// temporary folder, as `forecaster.recorder: ci`, each response once, on the ticket its branches name, else the step's
// `issue` input's, else GITHUB_HEAD_REF's (ADR 0010); then each ticket's lines posted as a usage comment stamped `ci`
// with the job's token. A runner's checkout is a detached HEAD, which names no ticket.
const at = recordingForTest()

const S1 = '00000000-0000-4000-8000-000000000021'
const S2 = '00000000-0000-4000-8000-000000000022'
const TOKEN = 'ghs_job-token'

/** Claude Code's `projects/` folder on the runner. */
const projects = () => join(at.folder, '..', 'runner', 'projects')

/** A runner's session `id`, its responses `ids` on `branch`, a detached HEAD unless given, run in the test's checkout. */
function runnerSession(id: string, ids: readonly string[], branch = 'HEAD', project = '-home-runner-work-shop-shop'): string {
  const folder = join(projects(), project)
  mkdirSync(folder, { recursive: true })
  const path = join(folder, `${id}.jsonl`)
  const lines = ids.flatMap((msg, i) => [
    userLine(),
    assistantLine({
      sessionId: id,
      cwd: at.repo,
      gitBranch: branch,
      entrypoint: 'sdk-cli',
      timestamp: new Date(Date.parse('2026-12-20T05:00:00.000Z') + i * 1000).toISOString(),
      requestId: `req_${msg}`,
      message: {
        id: msg,
        type: 'message',
        role: 'assistant',
        model: 'claude-opus-5-5',
        usage: { input_tokens: 1, cache_creation_input_tokens: 0, cache_read_input_tokens: 0, output_tokens: 10 },
      },
    }),
  ])
  writeFileSync(path, lines.map((line) => `${line}\n`).join(''))
  return path
}

/** The job, on `acme/shop`, with the token and what a case gives. */
const job = (given: Partial<CiJob> = {}): CiJob => ({ projects: projects(), repo: 'acme/shop', token: TOKEN, ...given })

/** Records the job into the test's folder, posting to the fake tracker. */
function record(given: Partial<CiJob> = {}) {
  const posted: { url: string; body: string; auth: string }[] = []
  const done = recordCi(
    {
      folder: at.folder,
      clock: { now: () => at.now },
      transport: async (url, init) => {
        posted.push({ url, body: (JSON.parse(String(init?.body)) as { body: string }).body, auth: new Headers(init?.headers).get('authorization') ?? '' })
        return new Response('{"id":1}', { status: 201 })
      },
    },
    job(given),
  )
  return { done, posted }
}

const lines = (): Promise<UsageRecord[]> => at.open().lines()

describe('the ticket a runner’s turn is recorded on', () => {
  test('a detached HEAD takes the step’s issue input, # or not, over GITHUB_HEAD_REF', async () => {
    at.remote('https://github.com/acme/shop')
    runnerSession(S1, ['msg_a'])

    const { done } = record({ issue: '#214', headRef: '300-other' })

    expect(await done).toMatchObject({ status: 'recorded', written: 1, posted: 1, unposted: 0, noTicket: 0 })
    expect((await lines()).map((line) => line['forecaster.ticket'])).toEqual([{ tracker: 'github', project: 'acme/shop', ref: '214' }])
  })

  test('with no issue input, GITHUB_HEAD_REF names the ticket', async () => {
    at.remote('https://github.com/acme/shop')
    runnerSession(S1, ['msg_a'])

    await record({ headRef: 'agent/315-retries' }).done

    expect((await lines()).map((line) => line['forecaster.ticket']?.ref)).toEqual(['315'])
  })

  test('a turn’s own branch comes before the issue input', async () => {
    at.remote('https://github.com/acme/shop')
    runnerSession(S1, ['msg_a'], '216-cart')

    await record({ issue: '214' }).done

    expect((await lines()).map((line) => line['forecaster.ticket']?.ref)).toEqual(['216'])
  })

  test('with neither, the turn is recorded with no ticket, counted, and never posted', async () => {
    at.remote('https://github.com/acme/shop')
    runnerSession(S1, ['msg_a', 'msg_b'])

    const { done, posted } = record({ issue: '', headRef: '' })

    expect(await done).toEqual({ status: 'recorded', written: 2, posted: 0, unposted: 0, noTicket: 2 })
    expect(await lines()).toHaveLength(2)
    expect((await lines()).every((line) => line['forecaster.ticket'] === undefined)).toBe(true)
    expect(posted).toEqual([])
  })

  test('in a checkout of another repo, its own branch names none, and the input names the job’s repo’s issue', async () => {
    at.remote('https://github.com/someone/else')
    runnerSession(S1, ['msg_a'], '216-cart')

    const { done, posted } = record({ issue: '214' })

    expect(await done).toMatchObject({ written: 1, posted: 1, noTicket: 0 })
    expect((await lines()).map((line) => line['forecaster.ticket'])).toEqual([{ tracker: 'github', project: 'acme/shop', ref: '214' }])
    expect(posted.map(({ url }) => url)).toEqual(['https://api.github.com/repos/acme/shop/issues/214/comments'])
  })
})

describe('what the step records and posts', () => {
  test('each line is the CI step’s, and a response copied into two sessions counts once', async () => {
    at.remote('git@github.com:acme/shop.git')
    runnerSession(S1, ['msg_a', 'msg_b'])
    // a resumed session's transcript carries its source's responses again
    runnerSession(S2, ['msg_a', 'msg_b', 'msg_c'])

    expect(await record({ issue: '214' }).done).toMatchObject({ written: 3 })
    const recorded = await lines()
    expect(recorded.map((line) => line['forecaster.recorder'])).toEqual(['ci', 'ci', 'ci'])
    expect(new Set(recorded.map((line) => line['forecaster.record.id'])).size).toBe(3)
  })

  test('each ticket’s lines post with the job’s token as one usage comment stamped ci, its session id hashed', async () => {
    at.remote('https://github.com/acme/shop')
    runnerSession(S1, ['msg_a', 'msg_b'])

    const { done, posted } = record({ issue: '214' })

    expect(await done).toMatchObject({ posted: 1, unposted: 0 })
    expect(posted.map(({ url, auth }) => ({ url, auth }))).toEqual([
      { url: 'https://api.github.com/repos/acme/shop/issues/214/comments', auth: `Bearer ${TOKEN}` },
    ])
    const fields = JSON.parse(posted[0]!.body.split('```json\n')[1]!.split('\n```')[0]!) as Record<string, unknown>
    expect(posted[0]!.body.startsWith('Forecaster usage record v2\n')).toBe(true)
    expect(fields).toMatchObject({ version: 2, recorder: 'ci', ticket: { tracker: 'github', project: 'acme/shop', ref: '214' } })
    expect(posted[0]!.body).not.toContain(S1)
  })

  test('a comment the tracker refuses is counted as unposted', async () => {
    at.remote('https://github.com/acme/shop')
    runnerSession(S1, ['msg_a'])

    const done = recordCi(
      {
        folder: at.folder,
        clock: { now: () => at.now },
        transport: async () => new Response('{"message":"Resource not accessible by integration"}', { status: 403 }),
      },
      job({ issue: '214' }),
    )

    expect(await done).toMatchObject({ status: 'recorded', written: 1, posted: 0, unposted: 1 })
  })

  test('a folder holding a file newer than the step reads stops it, recording nothing', async () => {
    runnerSession(S1, ['msg_a'])
    at.write('usage/2026-12.jsonl', `${JSON.stringify({ 'forecaster.record.version': 99 })}\n`)
    expect(await record({ issue: '214' }).done).toMatchObject({ status: 'stopped', why: 'newer' })
  })
})
