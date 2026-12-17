import { describe, expect, test } from 'vitest'
import { CLIENT_ID, CLIENT_SECRET, CookieJar, openBackendForTest, type BackendForTest } from './backendForTest.js'

// Seam E: Disconnect (#547; spec #399's "Sessions"): the EM's grant revoked with GitHub, their token record and every
// session deleted, the cookie cleared, and the page sent back saying whether GitHub took the access back.

const HOUR = 60 * 60 * 1000
const DISCONNECT = '/api/auth/disconnect'

const usersKept = (harness: BackendForTest): unknown[] =>
  harness.store.sqlite
    .prepare('SELECT id FROM users')
    .all()
    .map((row) => row.id)
const sessionsKept = (harness: BackendForTest): unknown[] =>
  harness.store.sqlite
    .prepare('SELECT user_id FROM sessions')
    .all()
    .map((row) => row.user_id)

/** The requests that revoked a grant: each one's Authorization header and the access token it named. */
const revokes = (harness: BackendForTest) =>
  harness.github.requests
    .filter(({ url, method }) => method === 'DELETE' && url === `https://api.github.com/applications/${CLIENT_ID}/grant`)
    .map(({ headers, body }) => ({ authorization: headers.get('Authorization'), accessToken: (JSON.parse(body) as { access_token: string }).access_token }))

describe('Disconnect', () => {
  test('revokes the grant with the App’s ID and secret, deletes the record and every session, clears the cookie', async () => {
    const harness = openBackendForTest()
    const { jar: laptop } = await harness.signIn(4001)
    const { jar: desktop } = await harness.signIn(4001)
    await harness.signIn(4002)

    const answer = await harness.post(DISCONNECT, laptop)

    expect(answer.status).toBe(303)
    expect(answer.headers.get('Location')).toBe('/?disconnected=revoked#/inputs')
    expect(laptop.cookies.size).toBe(0)
    expect(harness.github.revokedGrants).toEqual([4001])
    expect(revokes(harness)).toEqual([{ authorization: `Basic ${btoa(`${CLIENT_ID}:${CLIENT_SECRET}`)}`, accessToken: 'ghu_4001_2accesstoken' }])
    expect(usersKept(harness)).toEqual([4002])
    expect(sessionsKept(harness)).toEqual([4002])
    expect(await harness.signedIn(desktop)).toBe(false)
  })

  test('refreshes an expired access token first, revoking with the new one', async () => {
    const harness = openBackendForTest()
    const { jar } = await harness.signIn(4001)
    harness.later(8 * HOUR)

    await harness.post(DISCONNECT, jar)

    expect(harness.github.refreshes).toBe(1)
    expect(revokes(harness).map(({ accessToken }) => accessToken)).toEqual(['ghu_4001_2accesstoken'])
    expect(harness.github.revokedGrants).toEqual([4001])
  })

  test.each([
    ['GitHub down', (harness: BackendForTest) => (harness.github.down = true)],
    ['GitHub erroring', (harness: BackendForTest) => (harness.github.erroring = true)],
    ['the grant already revoked', (harness: BackendForTest) => harness.github.revokedGrants.push(4001)],
  ])('with %s, still deletes the record and every session, saying GitHub didn’t take the access back', async (_, arrange) => {
    const harness = openBackendForTest()
    const { jar } = await harness.signIn(4001)
    arrange(harness)

    const answer = await harness.post(DISCONNECT, jar)

    expect(answer.headers.get('Location')).toBe('/?disconnected=unrevoked#/inputs')
    expect(jar.cookies.size).toBe(0)
    expect(usersKept(harness)).toEqual([])
    expect(sessionsKept(harness)).toEqual([])
  })

  test('with its access token expired and GitHub down, deletes the record without revoking', async () => {
    const harness = openBackendForTest()
    const { jar } = await harness.signIn(4001)
    harness.later(8 * HOUR)
    harness.github.down = true

    const answer = await harness.post(DISCONNECT, jar)

    expect(answer.headers.get('Location')).toBe('/?disconnected=unrevoked#/inputs')
    expect(usersKept(harness)).toEqual([])
  })

  test('with no live session, clears the cookie and revokes nothing', async () => {
    const harness = openBackendForTest()
    await harness.signIn(4001)
    const jar = new CookieJar()
    jar.cookies.set('__Host-session', `4001.${'A'.repeat(43)}`)

    const answer = await harness.post(DISCONNECT, jar)

    expect(answer.headers.get('Location')).toBe('/?disconnected=unrevoked#/inputs')
    expect(jar.cookies.size).toBe(0)
    expect(revokes(harness)).toEqual([])
    expect(usersKept(harness)).toEqual([4001])
  })

  test('is refused from another site’s page, or with no Origin or a null one', async () => {
    const harness = openBackendForTest()
    const { jar } = await harness.signIn(4001)

    for (const origin of ['https://evil.test', null, 'null']) expect((await harness.post(DISCONNECT, jar, origin)).status).toBe(403)
    expect(usersKept(harness)).toEqual([4001])
  })
})
