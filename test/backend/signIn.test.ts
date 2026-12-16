import { describe, expect, test } from 'vitest'
import { CLIENT_ID, CookieJar, ORIGIN, openBackendForTest } from './backendForTest.js'

// Seam E: signing in with GitHub through the Forecaster's GitHub App (#543; spec #399's "Sign-in").

const attributes = (response: Response, name: string): string => response.headers.getSetCookie().find((line) => line.startsWith(`${name}=`)) ?? ''

describe('starting sign-in', () => {
  test('sends the EM to GitHub to authorise the App, with a state and a PKCE challenge', async () => {
    const { get } = openBackendForTest()

    const started = await get('/api/auth/start', new CookieJar())

    expect(started.status).toBe(302)
    const authorize = new URL(started.headers.get('Location') ?? '')
    expect(`${authorize.origin}${authorize.pathname}`).toBe('https://github.com/login/oauth/authorize')
    expect(authorize.searchParams.get('client_id')).toBe(CLIENT_ID)
    expect(authorize.searchParams.get('redirect_uri')).toBe(`${ORIGIN}/api/auth/callback`)
    expect(authorize.searchParams.get('code_challenge_method')).toBe('S256')
    expect(authorize.searchParams.get('state')).toMatch(/^[\w-]{43}$/)
    expect(authorize.searchParams.get('code_challenge')).toMatch(/^[\w-]{43}$/)
  })

  test('keeps the state and verifier in a short-lived host-only cookie that GitHub’s redirect back still carries', async () => {
    const { get } = openBackendForTest()

    const cookie = attributes(await get('/api/auth/start'), '__Host-oauth')

    expect(cookie).toMatch(/; Max-Age=600; Path=\/; Secure; HttpOnly; SameSite=Lax$/)
  })

  test('a fresh state each time', async () => {
    const { get } = openBackendForTest()
    const state = async () => new URL((await get('/api/auth/start')).headers.get('Location') ?? '').searchParams.get('state')

    expect(await state()).not.toBe(await state())
  })

  test('answers that sign-in isn’t set up while the Worker has no client secret or key', async () => {
    const { get, reopened } = openBackendForTest()
    reopened({ clientSecret: '' })
    expect((await get('/api/auth/start')).status).toBe(503)
    reopened({ tokenKeys: {} })
    expect((await get('/api/auth/start')).status).toBe(503)
  })
})

describe('GitHub’s redirect back', () => {
  test('signs the EM in, in a session cookie only this site’s own requests carry, and moves to the Connect step', async () => {
    const harness = openBackendForTest()

    const { jar, callback } = await harness.signIn(4001)

    expect(callback.status).toBe(200)
    expect(await callback.text()).toContain('<meta http-equiv="refresh" content="0;url=/#/inputs">')
    expect(attributes(callback, '__Host-session')).toMatch(/^__Host-session=4001\.[\w-]{43}; Max-Age=7776000; Path=\/; Secure; HttpOnly; SameSite=Strict$/)
    expect(await harness.signedIn(jar)).toBe(true)
  })

  test('exchanges the code with the verifier whose challenge it sent, and the client secret', async () => {
    const harness = openBackendForTest()

    await harness.signIn(4001)

    // the canned GitHub refuses an exchange whose verifier doesn't hash to the challenge, so a session proves it matched
    const exchange = harness.github.requests.find((each) => each.url === 'https://github.com/login/oauth/access_token')
    expect(JSON.parse(exchange?.body ?? '{}')).toMatchObject({ client_id: CLIENT_ID, redirect_uri: `${ORIGIN}/api/auth/callback` })
  })

  test('deletes the state cookie, signed in or not', async () => {
    const harness = openBackendForTest()

    const { jar } = await harness.signIn(4001)

    expect([...jar.cookies.keys()]).toEqual(['__Host-session'])
  })

  test('refuses a state that isn’t the one it sent', async () => {
    const harness = openBackendForTest()
    const jar = new CookieJar()
    const started = await harness.get('/api/auth/start', jar)
    const back = new URL(harness.github.authorised(started.headers.get('Location') ?? '', 4001))
    back.searchParams.set('state', 'A'.repeat(43))

    const callback = await harness.get(back.toString(), jar)

    expect(callback.status).toBe(400)
    expect(await harness.signedIn(jar)).toBe(false)
    expect(jar.cookies.size).toBe(0)
  })

  test('says signing in needs cookies when the state cookie is missing', async () => {
    const harness = openBackendForTest()
    const started = await harness.get('/api/auth/start', new CookieJar())
    const back = harness.github.authorised(started.headers.get('Location') ?? '', 4001)

    const callback = await harness.get(back, new CookieJar())

    expect(callback.status).toBe(400)
    expect(await callback.text()).toContain('needs this site’s cookies')
  })

  test('takes a state cookie older than 10 minutes as missing', async () => {
    const harness = openBackendForTest()
    const jar = new CookieJar()
    const started = await harness.get('/api/auth/start', jar)
    const back = harness.github.authorised(started.headers.get('Location') ?? '', 4001)
    harness.later(10 * 60 * 1000 + 1)

    const callback = await harness.get(back, jar)

    expect(callback.status).toBe(400)
    expect(await harness.signedIn(jar)).toBe(false)
  })

  test('doesn’t sign in when GitHub refuses the code, or can’t be reached', async () => {
    const harness = openBackendForTest()
    const jar = new CookieJar()
    const back = new URL(harness.github.authorised((await harness.get('/api/auth/start', jar)).headers.get('Location') ?? '', 4001))
    back.searchParams.set('code', 'a-code-github-never-gave')
    expect((await harness.get(back.toString(), jar)).status).toBe(502)

    harness.github.down = true
    const { jar: second, callback } = await harness.signIn(4002)
    expect(callback.status).toBe(502)
    expect(await harness.signedIn(second)).toBe(false)
  })

  test('signs in with tokens that don’t expire too', async () => {
    const harness = openBackendForTest()
    harness.github.lastingTokens = true

    const { jar } = await harness.signIn(4001)

    expect(await harness.signedIn(jar)).toBe(true)
  })

  test('answers every page it shows with a policy that lets it run nothing and be framed nowhere', async () => {
    const { callback } = await openBackendForTest().signIn(4001)

    expect(callback.headers.get('Content-Security-Policy')).toBe("default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'")
    expect(callback.headers.get('Cache-Control')).toBe('no-store')
  })
})

describe('the store’s cap on token records', () => {
  test('refuses a new user once the store holds as many records as it may, saying so, and revokes the grant they just gave', async () => {
    const harness = openBackendForTest({ maxTokenRecords: 2 })
    await harness.signIn(4001)
    await harness.signIn(4002)

    const { jar, callback } = await harness.signIn(4003)

    expect(callback.status).toBe(503)
    expect(await callback.text()).toContain('can’t take new sign-ins')
    expect(await harness.signedIn(jar)).toBe(false)
    expect(harness.github.revokedGrants).toEqual([4003])
  })

  test('still signs a returning user in', async () => {
    const harness = openBackendForTest({ maxTokenRecords: 2 })
    await harness.signIn(4001)
    await harness.signIn(4002)

    const { jar } = await harness.signIn(4001)

    expect(await harness.signedIn(jar)).toBe(true)
  })
})

test('answers a path of the backend’s it doesn’t have with 404', async () => {
  const answer = await openBackendForTest().get('/api/nothing-here')

  expect(answer.status).toBe(404)
  expect(answer.headers.get('Cache-Control')).toBe('no-store')
})
