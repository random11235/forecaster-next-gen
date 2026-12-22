import { chmodSync, mkdirSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, test } from 'vitest'
import { assistantLine, GITHUB_TEAM, NOW, recordingForTest } from './recordingForTest.ts'

// Posting the export queue (spec #489, ADR 0013, #606): once a session's lines are in the ledger, each ticket's new
// lines of one session and one month are queued as one usage comment, and the queue posts with the team's recording
// token through the fake tracker, oldest first, within the hook's time limits, a comment leaving the queue only when
// its ticket accepts it. Lines naming no ticket are never sent, and never wait.
const at = recordingForTest()

const PAT = 'github_pat_11AAAAAAA0abcdefghijklmnopqrstuvwxyz'
const ISSUES = 'https://api.github.com/repos/acme/shop/issues'

/** A response's line: its own message id, on `branch`, at `time`. */
function line(id: string, { branch = '214-checkout', time = '2026-12-20T05:39:31.373Z', output = 50 } = {}): string {
  const entry = JSON.parse(assistantLine({ gitBranch: branch, timestamp: time, requestId: `req_${id}` }, { output_tokens: output })) as {
    message: { id: string }
  }
  entry.message.id = `msg_${id}`
  return JSON.stringify(entry)
}

/** A GitHub team connected to acme/shop, its recording token saved, and the session's checkout of acme/shop. */
async function connected() {
  at.remote('https://github.com/acme/shop.git')
  await at.open().setTeams([GITHUB_TEAM])
  await at.open().saveToken({ team: GITHUB_TEAM.id, token: PAT })
}

/** Ends a session of `lines`, as the hook does: recorded, exported and posted. */
const end = (name: string, lines: readonly string[], session?: string) => at.open().record(at.session(at.transcript(name, lines), session))

/** The usage comment a post carried: its marker line, then its fields in a fenced JSON block. */
function commentOf(post: { body: string } | undefined) {
  const [marker, , fence, ...rest] = (post?.body ?? '').split('\n')
  if (marker !== 'Forecaster usage record v2' || fence !== '```json') throw new Error(`not a v2 usage comment: ${post?.body}`)
  return JSON.parse(rest.slice(0, rest.indexOf('```')).join('\n')) as {
    version: number
    runId: string
    ticket: unknown
    timestamp: string
    models: { tokens: { output: number } }[]
  }
}

const waiting = async () => (await at.open().posting())[0]

const answering =
  (...statuses: (number | { status: number; body?: string; headers?: Record<string, string> })[]) =>
  async () => {
    const next = statuses.shift() ?? 201
    const { status, body = '{}', headers = {} } = typeof next === 'number' ? { status: next } : next
    return new Response(body, { status, headers })
  }

describe('exporting, cut off partway', () => {
  test('lines whose comment couldn’t be queued are exported by the next try', async () => {
    await connected()
    const queue = join(at.folder, 'queue')
    mkdirSync(queue)
    chmodSync(queue, 0o555)
    await expect(end('one', [line('1')])).rejects.toThrow('EACCES')
    chmodSync(queue, 0o755)

    expect(await at.open().post()).toEqual({ posted: 1, waiting: 0 })
  })

  test('a comment queued but never logged gives way to one naming its lines afresh, so they post once', async () => {
    await connected()
    at.answer(answering(500))
    await end('one', [line('1')])
    at.write('usage/2026-12.exports.jsonl', '{"version":1,"run')

    expect(await at.open().post()).toEqual({ posted: 1, waiting: 0 })
    expect(await at.open().exported()).toEqual([commentOf(at.posts[1]).runId])
    expect(readdirSync(join(at.folder, 'queue'))).toEqual([])
  })
})

describe('exporting', () => {
  test('a session’s lines on one ticket post as one usage comment, its tokens summed, its run id the session’s hash and a uuid', async () => {
    await connected()

    await end('one', [line('1', { output: 50 }), line('2', { output: 70 })])

    expect(at.posts.map(({ url }) => url)).toEqual([`${ISSUES}/214/comments`])
    const comment = commentOf(at.posts[0])
    expect(comment).toMatchObject({ version: 2, ticket: { tracker: 'github', project: 'acme/shop', ref: '214' } })
    expect(comment.models[0]?.tokens.output).toBe(120)
    expect(comment.runId).toMatch(/^[0-9a-f]{64}\/[0-9a-f-]{36}$/)
    expect(await waiting()).toMatchObject({ waiting: 0, refused: [], lastTry: { poster: 'hook', outcome: 'posted', at: NOW } })
  })

  test('a session that crosses a month end exports one usage comment per month, each logged beside its month’s ledger', async () => {
    await connected()

    await end('one', [line('1', { time: '2026-11-30T23:59:00.000Z' }), line('2', { time: '2026-12-01T00:01:00.000Z' })])

    const posted = at.posts.map(commentOf).sort((a, b) => a.timestamp.localeCompare(b.timestamp))
    expect(posted.map(({ timestamp }) => timestamp)).toEqual(['2026-11-30T23:59:00.000Z', '2026-12-01T00:01:00.000Z'])
    const logged = (month: string) => JSON.parse(at.read(`usage/${month}.exports.jsonl`)) as { runId: string; ids: string[] }
    expect(logged('2026-11')).toEqual({ version: 1, runId: posted[0]?.runId, ids: [expect.stringMatching(/^claudeCode:/)] })
    expect(logged('2026-12').runId).toBe(posted[1]?.runId)
    expect((await at.open().exported()).sort()).toEqual(posted.map(({ runId }) => runId).sort())
  })

  test('lines already exported are never queued again: the next session posts only its own', async () => {
    await connected()
    await end('one', [line('1')])

    await end('two', [line('2', { branch: '215-cart' })], '00000000-0000-4000-8000-000000000002')

    expect(at.posts.map(({ url }) => url)).toEqual([`${ISSUES}/214/comments`, `${ISSUES}/215/comments`])
  })

  test('lines are grouped as the costing groups the ledger’s: a ticket’s fields in another order are the same ticket', async () => {
    await connected()
    await end('one', [line('1'), line('2')])
    // as if never exported, the second line's ticket written in another order
    at.write('usage/2026-12.exports.jsonl', '')
    const [first, second] = at.read('usage/2026-12.jsonl').trimEnd().split('\n') as [string, string]
    const { 'forecaster.ticket': named, ...rest } = JSON.parse(second) as { 'forecaster.ticket': object }
    const reversed = Object.fromEntries(Object.entries(named).reverse())
    at.write('usage/2026-12.jsonl', `${first}\n${JSON.stringify({ ...rest, 'forecaster.ticket': reversed })}\n`)

    await end('two', [line('3', { branch: 'main' })], '00000000-0000-4000-8000-000000000002')

    expect(at.posts).toHaveLength(2)
    expect(commentOf(at.posts[1]).models[0]?.tokens.output).toBe(100)
  })

  test('a line with no ticket is never sent to the tracker, and isn’t counted as waiting', async () => {
    await connected()

    await end('one', [line('1', { branch: 'main' }), line('2', { branch: 'HEAD' })])

    expect(at.posts).toEqual([])
    expect(await waiting()).toMatchObject({ waiting: 0, refused: [] })
    expect(readdirSync(at.folder)).not.toContain('queue')
  })
})

describe('the tracker’s answer', () => {
  test.each([
    ['a 401', 401],
    ['a 403 that isn’t a rate limit', 403],
  ])('%s stops posting: the rest wait, and the token refused is noted', async (_, status) => {
    await connected()
    at.answer(answering(status))

    await end('one', [line('1'), line('2', { branch: '215-cart' })])

    expect(at.posts).toHaveLength(1)
    expect(await waiting()).toMatchObject({ waiting: 2, lastTry: { poster: 'hook', outcome: 'tokenRefused', status } })
  })

  test('a refused token stops the app’s posting until the next session ends, or a new token is saved', async () => {
    await connected()
    at.answer(answering(401))
    await end('one', [line('1')])

    expect(await at.open().post()).toEqual({ posted: 0, waiting: 1 })
    expect(at.posts).toHaveLength(1)

    at.answer(answering(201))
    await at.open().saveToken({ team: GITHUB_TEAM.id, token: `${PAT}2` })
    expect(await at.open().post()).toEqual({ posted: 1, waiting: 0 })
  })

  test('the next session’s end tries a refused token again', async () => {
    await connected()
    at.answer(answering(401, 201))
    await end('one', [line('1')])

    await end('two', [line('2', { branch: 'main' })], '00000000-0000-4000-8000-000000000002')

    expect(at.posts).toHaveLength(2)
    expect(await waiting()).toMatchObject({ waiting: 0, lastTry: { poster: 'hook', outcome: 'posted' } })
  })

  test('a rate limit is a post that didn’t go: its usage comment waits', async () => {
    await connected()
    at.answer(answering({ status: 403, headers: { 'x-ratelimit-remaining': '0' } }))

    await end('one', [line('1')])

    expect(await waiting()).toMatchObject({ waiting: 1, lastTry: { outcome: 'rateLimited' } })
  })

  test('a 404 keeps its usage comment, listed with the tracker’s answer, and the next usage comments still post', async () => {
    await connected()
    at.answer(async (url) => new Response(url.includes('/214/') ? '{"message":"Not Found"}' : '{}', { status: url.includes('/214/') ? 404 : 201 }))

    await end('one', [line('1'), line('2', { branch: '215-cart' })])

    expect(at.posts).toHaveLength(2)
    const refused = at.posts.find(({ url }) => url.includes('/214/'))
    expect(await waiting()).toMatchObject({
      waiting: 0,
      refused: [{ ticket: 'acme/shop#214', status: 404, message: 'Not Found', runId: commentOf(refused).runId }],
      lastTry: { outcome: 'posted' },
    })
  })

  test('a refused usage comment waits for Post again, which posts it, and the next session doesn’t', async () => {
    await connected()
    at.answer(answering(404))
    await end('one', [line('1')])
    const { runId } = commentOf(at.posts[0])

    await end('two', [line('2', { branch: 'main' })], '00000000-0000-4000-8000-000000000002')
    expect(at.posts).toHaveLength(1)
    expect(await at.open().postAgain(runId)).toEqual({ posted: 1, waiting: 0 })

    expect(commentOf(at.posts[1]).runId).toBe(runId)
    expect(await waiting()).toMatchObject({ waiting: 0, refused: [] })
  })

  test.each([
    ['a 404, which a token that can’t see the repo gets too, posts', 404, { waiting: 0, refused: [] }],
    ['a 410, the ticket’s own, waits for Post again', 410, { refused: [{ status: 410 }] }],
  ])('after a token is saved, a usage comment refused with %s', async (_, status, after) => {
    await connected()
    at.answer(answering(status))
    await end('one', [line('1')])

    await at.open().saveToken({ team: GITHUB_TEAM.id, token: `${PAT}2` })
    await at.open().post()

    expect(await waiting()).toMatchObject(after)
  })

  test('Remove takes a refused usage comment out of the queue unposted, its lines kept in the ledger and never queued again', async () => {
    await connected()
    at.answer(answering(404))
    await end('one', [line('1')])
    const { runId } = commentOf(at.posts[0])

    expect(await at.open().remove(runId)).toBe(true)
    await at.open().post()

    expect(at.posts).toHaveLength(1)
    expect(await waiting()).toMatchObject({ waiting: 0, refused: [] })
    expect(await at.open().lines()).toHaveLength(1)
  })
})

describe('the time limits, by the clock recording is opened with', () => {
  test('a post with no answer is aborted once 3 s pass, its usage comment kept, and posting again sends the same run id', async () => {
    await connected()
    at.answer(async (_, init) => {
      at.setNow('2026-12-20T09:00:03.000Z')
      return new Promise<Response>((_, reject) => init?.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError'))))
    })

    await end('one', [line('1')])

    expect(at.posts[0]?.signal?.aborted).toBe(true)
    expect(await waiting()).toMatchObject({ waiting: 1, lastTry: { outcome: 'unreachable' } })
    at.answer(answering(201))
    at.setNow('2026-12-20T09:10:00.000Z')
    await at.open().post()
    expect(commentOf(at.posts[1]).runId).toBe(commentOf(at.posts[0]).runId)
    expect(await waiting()).toMatchObject({ waiting: 0, lastTry: { poster: 'app', outcome: 'posted' } })
  })

  test('a transport that ignores the abort is given up on all the same', async () => {
    await connected()
    at.answer(answering(503))
    await end('one', [line('1')])
    at.answer(async () => {
      at.setNow('2026-12-20T09:00:04.000Z')
      return new Promise<Response>(() => {})
    })

    expect(await at.open().post()).toEqual({ posted: 0, waiting: 1 })
  })

  test('no post starts once 5 s have passed: the usage comments not reached wait', async () => {
    await connected()
    let seconds = 0
    at.answer(async () => {
      seconds += 2.5
      at.setNow(new Date(Date.parse(NOW) + seconds * 1000).toISOString())
      return new Response('{}', { status: 201 })
    })

    await end('one', [line('1'), line('2', { branch: '215-cart' }), line('3', { branch: '216-pay' })])

    expect(at.posts).toHaveLength(2)
    expect(await waiting()).toMatchObject({ waiting: 1 })
  })

  test('a transport that throws is no answer, and recording still returns', async () => {
    await connected()
    at.answer(async () => {
      throw new Error('boom')
    })

    expect(await end('one', [line('1')])).toMatchObject({ status: 'recorded', written: 1 })
    expect(await waiting()).toMatchObject({ waiting: 1, lastTry: { outcome: 'unreachable' } })
  })
})

describe('without the token', () => {
  test('a keychain read that fails leaves the queue waiting, and problems.json says so', async () => {
    at.remote('https://github.com/acme/shop.git')
    await at.open().setTeams([GITHUB_TEAM])
    at.useKeychain(() => ({
      setPassword: async () => {},
      getPassword: () => Promise.reject(new Error('locked')),
      deletePassword: async () => false,
    }))

    await end('one', [line('1')])

    expect(at.posts).toEqual([])
    expect(await waiting()).toMatchObject({ waiting: 1, hookUnread: { at: NOW, why: 'locked' } })
    expect(JSON.parse(at.read('problems.json'))).toMatchObject({ version: 1, tokenUnread: [{ team: GITHUB_TEAM.id, poster: 'hook', at: NOW, why: 'locked' }] })
  })

  test('the queue, the export log and problems.json never hold the token', async () => {
    await connected()
    at.answer(answering({ status: 404, body: `{"message":"bad ${PAT}"}` }))

    await end('one', [line('1')])

    const queue = join('queue', readdirSync(join(at.folder, 'queue'))[0]!)
    expect([at.read(queue), at.read('usage/2026-12.exports.jsonl'), at.read('problems.json')].join()).not.toContain(PAT)
  })
})

describe('the outbox’s files', () => {
  test('an export log line newer than this reader stops the export: nothing is queued or posted', async () => {
    await connected()
    at.write('usage/2026-12.exports.jsonl', '{"version":2,"runId":"x","ids":[],"more":1}\n')

    await end('one', [line('1')])

    expect(at.posts).toEqual([])
    expect(await at.open().exported()).toEqual([])
  })

  test('an export log line cut off, or not one this reader reads, names nothing: its lines still export', async () => {
    await connected()
    at.write('usage/2026-12.exports.jsonl', '[1]\n{"version":1,"runId":"x"}\n{"version":1,"runId":"x","ids":[2]}\n{"version":1,"run')

    await end('one', [line('1')])

    expect(at.posts).toHaveLength(1)
    expect(at.read('usage/2026-12.exports.jsonl')).toMatch(/\{"version":1,"run\n\{"version":1,"runId":"[0-9a-f]{64}\//)
  })

  test.each([
    ['newer than this reader', '{"version":2}'],
    ['unreadable', '{"version":1,"runId":"x"}'],
  ])('a queue file %s stops posting', async (_, text) => {
    await connected()
    at.write('queue/00000000-0000-4000-8000-000000000000.json', text)

    await end('one', [line('1')])

    expect(at.posts).toEqual([])
  })

  test('teams.json unreadable stops the app’s export, posting nothing', async () => {
    await connected()
    at.answer(async () => new Response('{}', { status: 429 }))
    await end('one', [line('1')])
    at.answer(async () => new Response('{"id":1}', { status: 201 }))
    at.write('teams.json', '{"version":1}')

    expect(await at.open().post()).toEqual({ posted: 0, waiting: 0 })
    expect(at.posts).toHaveLength(1)
  })

  test('Remove of a usage comment not waiting, or a run id that isn’t one, removes nothing', async () => {
    expect(await at.open().remove('not-a-run-id')).toBe(false)
    expect(await at.open().remove(`${'a'.repeat(64)}/00000000-0000-4000-8000-000000000000`)).toBe(false)
  })

  test.each([
    ['unreadable, a try missing its fields', '{"version":1,"tokenUnread":[],"tries":[{"team":"t"}],"refused":[]}'],
    ['unreadable, a try not an object', '{"version":1,"tokenUnread":[],"tries":[1],"refused":[]}'],
    ['unreadable, a refusal missing its fields', '{"version":1,"tokenUnread":[],"tries":[],"refused":[{"runId":"r"}]}'],
    ['unreadable, a refusal not an object', '{"version":1,"tokenUnread":[],"tries":[],"refused":[null]}'],
    ['unreadable, a note not an object', '{"version":1,"tokenUnread":[1],"tries":[],"refused":[]}'],
    ['unreadable, a list missing', '{"version":1,"tokenUnread":[],"tries":[]}'],
    ['unreadable, a key it doesn’t know', '{"version":1,"tokenUnread":[],"tries":[],"refused":[],"other":[]}'],
  ])('a problems.json %s is left as it is, and the post still goes', async (_, text) => {
    await connected()
    at.write('problems.json', text)

    await end('one', [line('1')])

    expect(at.posts).toHaveLength(1)
    expect(at.read('problems.json')).toBe(text)
  })

  test('a Jira team’s usage comment posts through Atlassian’s gateway to its issue', async () => {
    const jira = { id: 'team-jira', tracker: 'jira' as const, site: 'acme.atlassian.net', cloudId: 'a1b2c3d4-0000-4000-8000-000000000001', projects: ['SHOP'] }
    await at.open().setTeams([jira])
    await at.open().saveToken({ team: jira.id, token: 'ATATT3x', email: 'dev@acme.com' })

    await end('one', [line('1', { branch: 'SHOP-123-checkout' })])

    expect(at.posts.map(({ url }) => url)).toEqual([`https://api.atlassian.com/ex/jira/${jira.cloudId}/rest/api/2/issue/SHOP-123/comment`])
    expect(await waiting()).toMatchObject({ waiting: 0, lastTry: { outcome: 'posted' } })
  })
})

describe('a team no longer connected', () => {
  test('its usage comments wait, posting nothing, until it is connected again', async () => {
    await connected()
    at.answer(answering(503))
    await end('one', [line('1')])
    const recording = at.open()
    await recording.setTeams([])
    at.answer(answering(201))

    expect(await recording.post()).toEqual({ posted: 0, waiting: 1 })

    await recording.setTeams([GITHUB_TEAM])
    expect(await at.open().post()).toEqual({ posted: 1, waiting: 0 })
  })

  test('connected to another repo, its old repo’s usage comments wait, never posted to the new repo’s ticket of that number', async () => {
    await connected()
    at.answer(answering(503))
    await end('one', [line('1')])
    await at.open().setTeams([{ id: GITHUB_TEAM.id, tracker: 'github', repo: 'acme/other' }])
    await at.open().saveToken({ team: GITHUB_TEAM.id, token: PAT })
    at.answer(answering(201))

    expect(await at.open().post()).toEqual({ posted: 0, waiting: 1 })
    expect(at.posts).toHaveLength(1)
  })
})
