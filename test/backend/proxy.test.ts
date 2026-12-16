import { describe, expect, test } from 'vitest'
import { CookieJar, ORIGIN, openBackendForTest } from './backendForTest.js'

// Seam E: the proxy (#545; spec #399's "The proxy"). The page's GitHub connector reads through `/api/github/<path>`,
// which forwards to GitHub only a GET of an endpoint the connector reads, with the signed-in user's token.

const LABELS = '/repos/random11235/forecaster-synthetic/labels?per_page=100'
/** From sign-in to under 5 minutes left on the 8-hour access token, which the proxy refreshes first (#546). */
const NEARLY_EXPIRED = 8 * 60 * 60_000 - 4 * 60_000

/** The reads of GitHub's API the canned GitHub was asked for: every request but sign-in's. */
function reads(harness: ReturnType<typeof openBackendForTest>) {
  return harness.github.requests.filter(({ url }) => url.startsWith('https://api.github.com/') && url !== 'https://api.github.com/user')
}

describe('the proxy', () => {
  test('forwards a listed read to GitHub with the user’s token and the connector’s headers, none of the browser’s', async () => {
    const harness = openBackendForTest()
    const { jar } = await harness.signIn(4001)

    const response = await harness.get(`/api/github${LABELS}`, jar, { 'X-Forwarded-For': '203.0.113.9', 'User-Agent': 'Browser/1.0' })

    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ read: `https://api.github.com${LABELS}` })
    const [forwarded] = reads(harness)
    expect(forwarded?.method).toBe('GET')
    expect(forwarded?.headers.get('Authorization')).toMatch(/^Bearer ghu_4001_/)
    expect(forwarded?.headers.get('Accept')).toBe('application/vnd.github+json')
    expect(forwarded?.headers.get('X-GitHub-Api-Version')).toBe('2022-11-28')
    for (const browsers of ['Cookie', 'X-Forwarded-For', 'Origin']) expect(forwarded?.headers.has(browsers)).toBe(false)
    expect(forwarded?.headers.get('User-Agent')).toBe('Forecaster')
  })

  test('passes back only the status, the body and GitHub’s rate-limit headers, always as JSON never sniffed', async () => {
    const harness = openBackendForTest()
    const { jar } = await harness.signIn(4001)
    harness.github.reads = async () =>
      new Response('<script>alert(1)</script>', {
        status: 403,
        headers: { 'Content-Type': 'text/html', 'X-RateLimit-Remaining': '0', 'X-RateLimit-Reset': '1765000000', 'Retry-After': '30', 'Set-Cookie': 'a=b' },
      })

    const response = await harness.get(`/api/github${LABELS}`, jar)

    expect(response.status).toBe(403)
    expect(await response.text()).toBe('<script>alert(1)</script>')
    expect(response.headers.get('Content-Type')).toBe('application/json')
    expect(response.headers.get('X-Content-Type-Options')).toBe('nosniff')
    expect(response.headers.get('Content-Security-Policy')).toContain("default-src 'none'")
    expect(response.headers.get('X-RateLimit-Remaining')).toBe('0')
    expect(response.headers.get('X-RateLimit-Reset')).toBe('1765000000')
    expect(response.headers.get('Retry-After')).toBe('30')
    expect(response.headers.has('Set-Cookie')).toBe(false)
    expect(response.headers.has('X-GitHub-Request-Id')).toBe(false)
  })

  test('answers 401 to a browser not signed in, sending GitHub nothing', async () => {
    const harness = openBackendForTest()

    const response = await harness.get(`/api/github${LABELS}`, new CookieJar())

    expect(response.status).toBe(401)
    expect(reads(harness)).toEqual([])
  })

  test.each([
    ['a dot-dot segment', '/repos/random11235/forecaster-synthetic/../../../user'],
    ['an encoded dot-dot segment', '/repos/random11235/forecaster-synthetic/%2E%2E/%2e%2e/../user'],
    ['another host, by a double slash', '//evil.example/repos/a/b/labels'],
    ['a double slash inside', '/repos//random11235/labels'],
    ['an encoded slash', '/repos/random11235%2Fforecaster-synthetic/labels'],
    ['an encoded backslash', '/repos/random11235%5Cx/forecaster-synthetic/labels'],
    ['an unlisted query', '/repos/random11235/forecaster-synthetic/labels?per_page=100&state=all'],
    ['an unlisted path', '/user/repos'],
    ['a bad encoding', '/repos/random11235/%E0%A4%A/labels'],
  ])('refuses %s with 404, sending GitHub nothing', async (_, path) => {
    const harness = openBackendForTest()
    const { jar } = await harness.signIn(4001)

    const response = await harness.get(`/api/github${path}`, jar)

    expect(response.status).toBe(404)
    expect(reads(harness)).toEqual([])
  })

  test('refuses anything but a GET', async () => {
    const harness = openBackendForTest()
    const { jar } = await harness.signIn(4001)

    const response = await harness.backend.fetch(
      new Request(`${ORIGIN}/api/github${LABELS}`, { method: 'POST', headers: { Cookie: jar.header, Origin: ORIGIN } }),
    )

    expect(response.status).toBe(404)
    expect(reads(harness)).toEqual([])
  })

  describe('with the access token about to expire', () => {
    test('refreshes it first, and reads with the new one', async () => {
      const harness = openBackendForTest()
      const { jar } = await harness.signIn(4001)
      const before = reads(harness).length
      harness.later(NEARLY_EXPIRED)

      expect((await harness.get(`/api/github${LABELS}`, jar)).status).toBe(200)

      expect(harness.github.refreshes).toBe(1)
      const forwarded = reads(harness).slice(before).at(-1)
      expect(forwarded?.headers.get('Authorization')).toBe(`Bearer ${harness.github.given.at(-2) ?? ''}`)
    })

    test('GitHub refusing the refresh says to sign in again, the cookie cleared, reading nothing', async () => {
      const harness = openBackendForTest()
      const { jar } = await harness.signIn(4001)
      harness.later(NEARLY_EXPIRED)
      harness.github.refusingRefresh = true

      const response = await harness.get(`/api/github${LABELS}`, jar)

      expect(response.status).toBe(401)
      expect(jar.cookies.size).toBe(0)
      expect(reads(harness)).toEqual([])
    })

    test('GitHub not reached answers 502, still signed in', async () => {
      const harness = openBackendForTest()
      const { jar } = await harness.signIn(4001)
      harness.later(NEARLY_EXPIRED)
      harness.github.down = true

      expect((await harness.get(`/api/github${LABELS}`, jar)).status).toBe(502)
      harness.github.down = false
      expect(await harness.signedIn(jar)).toBe(true)
    })
  })

  test('answers 502 when GitHub can’t be reached', async () => {
    const harness = openBackendForTest()
    const { jar } = await harness.signIn(4001)
    harness.github.down = true

    const response = await harness.get(`/api/github${LABELS}`, jar)

    expect(response.status).toBe(502)
    expect(response.headers.get('Content-Type')).toBe('application/json')
  })

  test('answers 429 with Retry-After: 60 past 60 reads a minute for a user, and reads again the next minute', async () => {
    const harness = openBackendForTest()
    const { jar } = await harness.signIn(4001)
    const { jar: other } = await harness.signIn(4002)

    for (let read = 0; read < 60; read++) expect((await harness.get(`/api/github${LABELS}`, jar)).status).toBe(200)
    const limited = await harness.get(`/api/github${LABELS}`, jar)

    expect(limited.status).toBe(429)
    expect(limited.headers.get('Retry-After')).toBe('60')
    expect(reads(harness)).toHaveLength(60)
    expect((await harness.get(`/api/github${LABELS}`, other)).status).toBe(200)
    harness.later(60_000)
    expect((await harness.get(`/api/github${LABELS}`, jar)).status).toBe(200)
  })

  test('logs no more of the path than its first segment', async () => {
    const harness = openBackendForTest()
    const { jar } = await harness.signIn(4001)

    await harness.get(`/api/github${LABELS}`, jar)

    expect(harness.logs.at(-1)).toBe('GET /api 200')
  })
})
