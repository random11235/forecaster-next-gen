import { describe, expect, test } from 'vitest'
import { postComment, type CommentPost } from '../../src/connectors/postComment.js'

// Seam C: the comment-posting entry point, through an injected transport. Answers follow GitHub's and Jira's docs.

const TOKEN = 'github_pat_secret'
const GITHUB: CommentPost = { tracker: 'github', repo: 'acme/shop', ticket: '214', token: TOKEN }

interface Sent {
  url: string
  init: RequestInit | undefined
}

/** A transport answering each request with `status`, `body` and `headers`, keeping what was sent. */
function answering(status: number, body: unknown = {}, headers: Record<string, string> = {}) {
  const sent: Sent[] = []
  const transport = async (url: string, init?: RequestInit) => {
    sent.push({ url, init })
    return new Response(JSON.stringify(body), { status, headers })
  }
  return { sent, transport }
}

const live = () => new AbortController().signal

describe('postComment on GitHub', () => {
  test('posts the body once to the issue’s comments with the token, and a 201 is accepted', async () => {
    const { sent, transport } = answering(201, { id: 1 })
    expect(await postComment(GITHUB, 'Forecaster usage record v2', transport, live())).toEqual({ outcome: 'accepted' })
    expect(sent).toHaveLength(1)
    expect(sent[0]?.url).toBe('https://api.github.com/repos/acme/shop/issues/214/comments')
    expect(sent[0]?.init?.method).toBe('POST')
    expect(new Headers(sent[0]?.init?.headers).get('authorization')).toBe(`Bearer ${TOKEN}`)
    expect(JSON.parse(String(sent[0]?.init?.body))).toEqual({ body: 'Forecaster usage record v2' })
  })
})

const JIRA: CommentPost = { tracker: 'jira', cloudId: '1a2b-3c4d', projectKey: 'SHOP', ticket: 'SHOP-123', email: 'dev@example.com', token: 'jira-secret' }

describe('postComment on Jira', () => {
  test('posts once through the gateway to REST API v2’s comment, as the token’s account, and a 201 is accepted', async () => {
    const { sent, transport } = answering(201, { id: '10000' })
    expect(await postComment(JIRA, 'usage', transport, live())).toEqual({ outcome: 'accepted' })
    expect(sent.map(({ url }) => url)).toEqual(['https://api.atlassian.com/ex/jira/1a2b-3c4d/rest/api/2/issue/SHOP-123/comment'])
    expect(new Headers(sent[0]?.init?.headers).get('authorization')).toBe(`Basic ${btoa('dev@example.com:jira-secret')}`)
    expect(JSON.parse(String(sent[0]?.init?.body))).toEqual({ body: 'usage' })
  })
})

describe('postComment classifies the answer, sending once', () => {
  test.each([
    ['GitHub 200', GITHUB, answering(200), { outcome: 'accepted' }],
    ['GitHub 401', GITHUB, answering(401, { message: 'Bad credentials' }), { outcome: 'tokenRefused', status: 401 }],
    ['GitHub 403', GITHUB, answering(403, { message: 'Resource not accessible by personal access token' }), { outcome: 'tokenRefused', status: 403 }],
    ['GitHub 403 with no requests left', GITHUB, answering(403, {}, { 'x-ratelimit-remaining': '0' }), { outcome: 'rateLimited' }],
    ['GitHub 403 secondary limit', GITHUB, answering(403, { message: 'You have exceeded a secondary rate limit.' }), { outcome: 'rateLimited' }],
    ['GitHub 429', GITHUB, answering(429, {}, { 'retry-after': '30' }), { outcome: 'rateLimited' }],
    ['GitHub 404', GITHUB, answering(404, { message: 'Not Found' }), { outcome: 'ticketRefused', status: 404, message: 'Not Found' }],
    ['GitHub 410', GITHUB, answering(410, { message: 'Issue is deleted' }), { outcome: 'ticketRefused', status: 410, message: 'Issue is deleted' }],
    ['GitHub 500', GITHUB, answering(500, { message: 'Server Error' }), { outcome: 'noAnswer' }],
    ['GitHub 502', GITHUB, answering(502, 'Bad gateway'), { outcome: 'noAnswer' }],
    ['Jira 401', JIRA, answering(401, 'Unauthorized'), { outcome: 'tokenRefused', status: 401 }],
    ['Jira 403', JIRA, answering(403, { errorMessages: ['No permission'] }), { outcome: 'tokenRefused', status: 403 }],
    ['Jira 429', JIRA, answering(429, {}, { 'retry-after': '5' }), { outcome: 'rateLimited' }],
    [
      'Jira 404',
      JIRA,
      answering(404, { errorMessages: ['Issue does not exist or you do not have permission to see it.'], errors: {} }),
      { outcome: 'ticketRefused', status: 404, message: 'Issue does not exist or you do not have permission to see it.' },
    ],
    [
      'Jira 400',
      JIRA,
      answering(400, { errorMessages: [], errors: { comment: 'Comment body can not be empty!' } }),
      { outcome: 'ticketRefused', status: 400, message: 'Comment body can not be empty!' },
    ],
  ])('%s', async (_, post, { sent, transport }, answer) => {
    expect(await postComment(post, 'usage', transport, live())).toEqual(answer)
    expect(sent).toHaveLength(1)
  })
})

describe('postComment with no answer in time', () => {
  test('the network failing, as fetch rejects with a TypeError, is no answer', async () => {
    const transport = () => Promise.reject(new TypeError('fetch failed'))
    expect(await postComment(GITHUB, 'usage', transport, live())).toEqual({ outcome: 'noAnswer' })
  })

  test('a silent tracker, aborted by the caller at its deadline, is no answer', async () => {
    const controller = new AbortController()
    const transport = (_: string, init?: RequestInit) =>
      new Promise<Response>((_, reject) => init?.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError'))))
    const answer = postComment(JIRA, 'usage', transport, controller.signal)
    controller.abort()
    expect(await answer).toEqual({ outcome: 'noAnswer' })
  })

  test('a signal already aborted sends nothing and is no answer', async () => {
    const { sent, transport } = answering(201)
    expect(await postComment(GITHUB, 'usage', transport, AbortSignal.abort())).toEqual({ outcome: 'noAnswer' })
    expect(sent).toHaveLength(0)
  })
})

describe('postComment reaches only the connected repo or project', () => {
  test.each([
    ['a GitHub ticket that is no issue number', { ...GITHUB, ticket: '214/../../../user' }],
    ['a GitHub repo with a path in it', { ...GITHUB, repo: 'acme/shop/../../orgs/acme' }],
    ['a GitHub repo that is no owner and name', { ...GITHUB, repo: 'acme' }],
    ['a Jira key of another project', { ...JIRA, ticket: 'OPS-7' }],
    ['a Jira key with a path in it', { ...JIRA, ticket: 'SHOP-1/../../myself' }],
    ['a Jira cloud id with a path in it', { ...JIRA, cloudId: '1a2b/../other' }],
  ] satisfies [string, CommentPost][])('refuses %s as the ticket, sending nothing', async (_, post) => {
    const { sent, transport } = answering(201)
    expect(await postComment(post, 'usage', transport, live())).toMatchObject({ outcome: 'ticketRefused', status: null })
    expect(sent).toHaveLength(0)
  })
})

describe('postComment never gives out the token', () => {
  test('a tracker’s answer echoing the token is kept without it', async () => {
    const { transport } = answering(422, { message: `Invalid request for ${TOKEN}` })
    expect(await postComment(GITHUB, 'usage', transport, live())).toEqual({ outcome: 'ticketRefused', status: 422, message: 'Invalid request for [token]' })
  })

  test('a transport failing other than the network propagates, naming the request but not the token', async () => {
    const transport = (url: string) => Promise.reject(new Error(`no recording for POST ${url}`))
    const error: unknown = await postComment(GITHUB, 'usage', transport, live()).catch((thrown: unknown) => thrown)
    expect(error).toBeInstanceOf(Error)
    expect(String(error)).toContain('/repos/acme/shop/issues/214/comments')
    expect(String(error)).not.toContain(TOKEN)
  })
})
