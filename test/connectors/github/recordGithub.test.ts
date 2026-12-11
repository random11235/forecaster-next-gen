import { describe, expect, test } from 'vitest'
import type { Transport } from '../../../src/connectors/connector.js'
import { json as jsonResponse } from '../standIn.js'
import { githubConnector } from '../../../src/connectors/github.js'
import { recordGithub } from '../../../scripts/record.js'

// The recording script's own logic, on a stand-in GitHub: what it keeps of each response, and what it says when the
// recording token is refused. The live run is `npm run record:github`.

const TOKEN = 'github_pat_recording-token-under-test'
const REPO_ID = 4242

/** A response from the stand-in GitHub, with the rate-limit header GitHub sends. */
const json = (status: number, body: unknown) => jsonResponse(status, body, { 'x-ratelimit-remaining': '4999' })

/** A stand-in GitHub that accepts only TOKEN, knows only the synthetic repo, and answers with more fields than are read. */
const github: Transport = async (url, init) => {
  if (new Headers(init?.headers).get('authorization') !== `Bearer ${TOKEN}`) {
    return json(401, { message: 'Bad credentials', documentation_url: 'https://docs.github.com/rest', status: '401' })
  }
  const known = url.includes('forecaster-synthetic/') || url.includes('forecaster-synthetic%20')
  // A search of labels names the repo by its id, which the repo itself gives.
  if (url.endsWith('/repos/random11235/forecaster-synthetic')) return json(200, { id: REPO_ID, name: 'forecaster-synthetic', owner: { login: 'someone' } })
  if (url.includes(`/search/labels?repository_id=${REPO_ID}&`)) {
    return json(200, { total_count: 1, incomplete_results: false, items: [{ id: 1, name: 'comparable', color: '0e8a16', description: 'Synthetic', score: 1 }] })
  }
  if (url.includes('/milestones')) {
    return known
      ? json(200, [{ title: 'Search revamp', number: 2, description: 'Synthetic', creator: { login: 'someone' }, open_issues: 3 }])
      : json(404, { message: 'Not Found', status: '404' })
  }
  if (url.includes('/labels')) {
    return known
      ? json(200, [{ id: 1, name: 'comparable', color: '0e8a16', description: 'Synthetic', url: 'https://api.github.com/someone' }])
      : json(404, { message: 'Not Found', status: '404' })
  }
  // A marked ticket's comments, each with its author and more.
  if (known && url.includes('/issues/7/comments?')) {
    return json(200, [{ id: 1, body: 'Forecaster usage record v1\n\nrecord', user: { login: 'someone' }, created_at: '2026-11-06T08:00:00Z' }])
  }
  // Search names a repo it can't see with a 422, not a 404.
  if (!known) {
    const cannot = 'The listed users and repositories cannot be searched either because the resources do not exist or you do not have permission to view them.'
    return json(422, { message: 'Validation Failed', errors: [{ message: cannot, resource: 'Search', field: 'q', code: 'invalid' }], status: '422' })
  }
  return json(200, {
    total_count: 1,
    incomplete_results: false,
    items: [
      {
        node_id: 'I_1',
        number: 7,
        state: 'closed',
        closed_at: '2026-11-06T08:47:38Z',
        html_url: 'https://github.com/random11235/forecaster-synthetic/issues/7',
        title: 'Search leaf 1',
        body: 'Synthetic',
        user: { login: 'someone' },
      },
    ],
    search_type: 'lexical',
  })
}

/** GitHub's answer when the search rate limit is spent: a 403, with the limit's reset a minute from now. */
const rateLimited = (): Response =>
  jsonResponse(
    403,
    { message: 'API rate limit exceeded for user ID 1.' },
    { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': String(Math.ceil(Date.now() / 1000) + 60) },
  )

/** The stand-in GitHub, its rate limit spent on the first try of each search, as a run of more than 30 searches finds it. */
const limitingFirstTries =
  (tried: Set<string>): Transport =>
  async (url, init) => {
    if (url.includes('/search/issues?') && !tried.has(url)) {
      tried.add(url)
      return rateLimited()
    }
    return github(url, init)
  }

describe('the GitHub recording script', () => {
  test('keeps only the fields the connector reads, and no headers', async () => {
    const result = await recordGithub(TOKEN, github, githubConnector)

    if (!result.ok) throw new Error(result.message)
    const responses = result.recordings.synthetic.map((recording) => recording.response.body)
    expect(responses).toContainEqual([{ title: 'Search revamp' }])
    expect(responses).toContainEqual([{ name: 'comparable' }])
    expect(responses).toContainEqual({ id: REPO_ID })
    expect(responses).toContainEqual({ items: [{ name: 'comparable' }] })
    expect(responses).toContainEqual({
      total_count: 1,
      incomplete_results: false,
      items: [
        {
          node_id: 'I_1',
          number: 7,
          title: 'Search leaf 1',
          state: 'closed',
          closed_at: '2026-11-06T08:47:38Z',
          html_url: 'https://github.com/random11235/forecaster-synthetic/issues/7',
        },
      ],
    })
    // a marked ticket's comments keep their bodies, never their authors
    expect(responses).toContainEqual([{ body: 'Forecaster usage record v1\n\nrecord' }])
    expect(JSON.stringify(result.recordings)).not.toMatch(/someone|Synthetic|ratelimit|Bearer/)
  })

  test('never writes the token into a recording', async () => {
    const result = await recordGithub(TOKEN, github, githubConnector)

    expect(JSON.stringify(result)).not.toContain(TOKEN)
  })

  test('records only from the synthetic repo', async () => {
    const result = await recordGithub(TOKEN, github, githubConnector)

    if (!result.ok) throw new Error(result.message)
    const urls = Object.values(result.recordings).flatMap((recordings) => recordings.map((recording) => decodeURIComponent(recording.request.url)))
    expect(urls.length).toBeGreaterThan(0)
    for (const url of urls) {
      // A search of labels names the synthetic repo by the id it gave.
      if (url.includes('/search/labels?')) expect(url).toContain(`repository_id=${REPO_ID}&`)
      else expect(url).toMatch(/^https:\/\/api\.github\.com\/.*random11235\/forecaster-synthetic/)
    }
  })

  test('records each failure the tracker gives: a refused token and an unknown repo', async () => {
    const result = await recordGithub(TOKEN, github, githubConnector)

    if (!result.ok) throw new Error(result.message)
    // The milestone choices, a search of choices and one for nothing, the read from the start and from the cut, then the read of marked comments.
    expect(result.recordings.refusedToken.map((recording) => recording.response.status)).toEqual([401, 401, 401, 401, 401, 401])
    expect(result.recordings.unknown.map((recording) => recording.response.status)).toEqual([422, 422, 422, 422, 422, 422])
  })

  test('waits out the rate limit, then records the answer after it, never the limit itself', async () => {
    const tried = new Set<string>()
    const waits: number[] = []
    const result = await recordGithub(TOKEN, limitingFirstTries(tried), githubConnector, async (ms) => void waits.push(ms))

    if (!result.ok) throw new Error(result.message)
    expect(JSON.stringify(result.recordings)).not.toMatch(/rate limit/)
    expect(result.recordings.unknown.map((recording) => recording.response.status)).toEqual([422, 422, 422, 422, 422, 422])
    expect(waits.length).toBeGreaterThan(0)
    for (const ms of waits) expect(ms).toBeGreaterThan(0)
    for (const ms of waits) expect(ms).toBeLessThanOrEqual(61_000)
  })

  test('records nothing when the rate limit never lifts, saying so', async () => {
    const result = await recordGithub(
      TOKEN,
      async () => rateLimited(),
      githubConnector,
      async () => {},
    )

    expect(result).toEqual({ ok: false, message: expect.stringMatching(/rate limit.*Nothing was recorded/s) })
  })

  test('says plainly when the recording token is refused, and records nothing', async () => {
    const result = await recordGithub('github_pat_expired', github, githubConnector)

    expect(result).toEqual({ ok: false, message: expect.stringContaining('GitHub refused the recording token') })
    if (result.ok) return
    expect(result.message).toContain('forecaster-github-recording')
    expect(result.message).toContain('2027-03-11')
  })
})
