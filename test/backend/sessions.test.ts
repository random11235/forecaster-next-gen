import { describe, expect, test } from 'vitest'
import { CookieJar, DAY, ORIGIN, openBackendForTest } from './backendForTest.js'

// Seam E: sessions, and Sign out (#543; spec #399's "Sessions").

describe('a session', () => {
  test('isn’t signed in without one, or with a cookie the store doesn’t know, whose cookie is cleared', async () => {
    const harness = openBackendForTest()
    expect(await harness.signedIn(new CookieJar())).toBe(false)

    const jar = new CookieJar()
    jar.cookies.set('__Host-session', `4001.${'A'.repeat(43)}`)
    expect(await harness.signedIn(jar)).toBe(false)
    expect(jar.cookies.size).toBe(0)
  })

  test('isn’t another user’s for the same secret', async () => {
    const harness = openBackendForTest()
    await harness.signIn(4002)
    const { jar } = await harness.signIn(4001)

    jar.cookies.set('__Host-session', (jar.cookies.get('__Host-session') ?? '').replace(/^4001\./, '4002.'))

    expect(await harness.signedIn(jar)).toBe(false)
  })

  test('ends after 30 days unused', async () => {
    const harness = openBackendForTest()
    const { jar } = await harness.signIn(4001)

    harness.later(30 * DAY + 1)

    expect(await harness.signedIn(jar)).toBe(false)
  })

  test('used within each 30 days, lasts', async () => {
    const harness = openBackendForTest()
    const { jar } = await harness.signIn(4001)

    harness.later(29 * DAY)
    expect(await harness.signedIn(jar)).toBe(true)
    harness.later(29 * DAY)
    expect(await harness.signedIn(jar)).toBe(true)
  })

  test('ends 90 days after sign-in, however much it is used', async () => {
    const harness = openBackendForTest()
    const { jar } = await harness.signIn(4001)
    for (let day = 0; day < 3; day++) {
      harness.later(29 * DAY)
      expect(await harness.signedIn(jar)).toBe(true)
    }

    harness.later(3 * DAY + 1)

    expect(await harness.signedIn(jar)).toBe(false)
  })

  test('answers 503, at capacity, not signed out, when the store fails', async () => {
    const harness = openBackendForTest()
    const { jar } = await harness.signIn(4001)
    harness.store.failing(true)

    const answer = await harness.get('/api/auth/session', jar)

    expect(answer.status).toBe(503)
    expect(await answer.json()).toEqual({ error: 'The Forecaster’s server is at capacity. Try again later.' })
    harness.store.failing(false)
    expect(await harness.signedIn(jar)).toBe(true)
  })
})

describe('Sign out', () => {
  test('ends this browser’s session and clears its cookie, leaving the EM’s others', async () => {
    const harness = openBackendForTest()
    const { jar: laptop } = await harness.signIn(4001)
    const { jar: desktop } = await harness.signIn(4001)

    const answer = await harness.post('/api/auth/signout', laptop)

    expect(answer.status).toBe(303)
    expect(answer.headers.get('Location')).toBe('/#/inputs')
    expect(laptop.cookies.size).toBe(0)
    expect(await harness.signedIn(desktop)).toBe(true)
  })

  test('ends the session on the server, so its old cookie no longer signs in', async () => {
    const harness = openBackendForTest()
    const { jar } = await harness.signIn(4001)
    const kept = jar.cookies.get('__Host-session') ?? ''

    await harness.post('/api/auth/signout', jar)
    jar.cookies.set('__Host-session', kept)

    expect(await harness.signedIn(jar)).toBe(false)
  })

  test('is refused from another site’s page, or with no Origin or a null one', async () => {
    const harness = openBackendForTest()
    const { jar } = await harness.signIn(4001)

    expect((await harness.post('/api/auth/signout', jar, 'https://evil.test')).status).toBe(403)
    expect((await harness.post('/api/auth/signout', jar, null)).status).toBe(403)
    expect((await harness.post('/api/auth/signout', jar, 'null')).status).toBe(403)
    expect(await harness.signedIn(jar)).toBe(true)
    expect((await harness.post('/api/auth/signout', jar, ORIGIN)).status).toBe(303)
  })
})

describe('the hourly clean-up', () => {
  test('deletes the sessions that have ended, keeping the live ones', async () => {
    const harness = openBackendForTest()
    await harness.signIn(4001)
    harness.later(31 * DAY)
    const { jar } = await harness.signIn(4002)

    await harness.backend.scheduled('hourly')

    // a deleted session is only seen in the store: an ended one is refused just the same
    expect(harness.store.sqlite.prepare('SELECT user_id FROM sessions').all()).toEqual([{ user_id: 4002 }])
    expect(await harness.signedIn(jar)).toBe(true)
  })
})

test('the page’s question, whether the EM is signed in, is answered with the Forecaster app’s page to install it from, where it’s set (#544)', async () => {
  const harness = openBackendForTest({ appSlug: 'forecaster-app' })
  const { jar } = await harness.signIn(4001)

  expect(await (await harness.get('/api/auth/session', jar)).json()).toEqual({ signedIn: true, app: 'https://github.com/apps/forecaster-app' })
  expect(await (await harness.get('/api/auth/session', new CookieJar())).json()).toEqual({ signedIn: false, app: 'https://github.com/apps/forecaster-app' })
})
