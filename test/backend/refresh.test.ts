import { describe, expect, test } from 'vitest'
import { CookieJar, openBackendForTest, type BackendForTest } from './backendForTest.js'

// Seam E: refreshing the access token (#546; spec #399's "Refreshing"), through the page's session check, which
// refreshes a token that is due. GitHub's access tokens last 8 hours and its refresh tokens work once.

const MINUTE = 60_000
const HOUR = 60 * MINUTE
/** From sign-in to under 5 minutes left on the 8-hour access token. */
const NEARLY_EXPIRED = 8 * HOUR - 4 * MINUTE

/** Resolves once GitHub has been offered `count` refresh tokens in all. */
async function refreshAsked(harness: BackendForTest, count: number): Promise<void> {
  while (harness.github.refreshes < count) await new Promise((resolve) => setTimeout(resolve, 0))
}

/** An EM signed in, their access token now nearly expired: their browser, and a request whose refresh GitHub holds. */
async function heldRefresh(harness: BackendForTest): Promise<{ jar: CookieJar; release: () => void; held: Promise<boolean> }> {
  const { jar } = await harness.signIn(4001)
  harness.later(NEARLY_EXPIRED)
  const release = harness.github.holdNextRefresh()
  const held = harness.signedIn(jar)
  await refreshAsked(harness, 1)
  return { jar, release, held }
}

describe('the access token', () => {
  test('with 5 minutes or more left, is used as it is', async () => {
    const harness = openBackendForTest()
    const { jar } = await harness.signIn(4001)
    harness.later(8 * HOUR - 5 * MINUTE)

    expect(await harness.signedIn(jar)).toBe(true)
    expect(harness.github.refreshes).toBe(0)
  })

  test('without a refresh token, as from an App whose tokens don’t expire, is used as it is', async () => {
    const harness = openBackendForTest()
    harness.github.lastingTokens = true
    const { jar } = await harness.signIn(4001)
    harness.later(9 * HOUR)

    expect(await harness.signedIn(jar)).toBe(true)
    expect(harness.github.refreshes).toBe(0)
  })
})

describe('a request with under 5 minutes left on the access token', () => {
  test('two at once both stay signed in, with one refresh from GitHub', async () => {
    const harness = openBackendForTest()
    const { jar } = await harness.signIn(4001)
    harness.later(NEARLY_EXPIRED)

    const both = await Promise.all([harness.signedIn(jar), harness.signedIn(jar)])

    expect(both).toEqual([true, true])
    expect(harness.github.refreshes).toBe(1)
  })

  test('that read the tokens before another’s refresh was written, and claims after, refreshes no more (#614)', async () => {
    const harness = openBackendForTest()
    const { jar } = await harness.signIn(4001)
    harness.later(NEARLY_EXPIRED)
    const claiming = harness.store.holdNext('SET refresh_claim = ?2') // the first request stops just before it claims
    const late = harness.signedIn(jar)
    await claiming.reached

    expect(await harness.signedIn(jar)).toBe(true)
    claiming.release()

    expect(await late).toBe(true)
    expect(harness.github.refreshes).toBe(1)
  })

  test('waits out the claim of a request that crashed refreshing, 30 seconds, then refreshes itself', async () => {
    const harness = openBackendForTest()
    const { jar } = await heldRefresh(harness) // never released: that request crashed
    const claimed = harness.now()

    expect(await harness.signedIn(jar)).toBe(true)
    expect(harness.now() - claimed).toBeGreaterThanOrEqual(30_000)
    expect(harness.github.refreshes).toBe(2)
  })

  test('whose claim lapsed before GitHub answered doesn’t overwrite the tokens a sign-in has stored since', async () => {
    const harness = openBackendForTest()
    const { jar, release, held } = await heldRefresh(harness)
    harness.later(31_000)
    await harness.signIn(4001)
    const signedInRefreshToken = harness.github.given.at(-1)

    release()
    expect(await held).toBe(true)
    harness.later(NEARLY_EXPIRED)
    expect(await harness.signedIn(jar)).toBe(true)

    expect(harness.github.refreshesSent.at(-1)).toBe(signedInRefreshToken)
  })

  test('answers 503, at capacity, when the store can’t take the claim, and stays signed in', async () => {
    const harness = openBackendForTest()
    const { jar } = await harness.signIn(4001)
    harness.later(7 * HOUR)
    await harness.signedIn(jar) // marks the session used, so the next request, within the hour, writes nothing before claiming
    harness.later(NEARLY_EXPIRED - 7 * HOUR)
    harness.store.failing('writes')

    expect((await harness.get('/api/auth/session', jar)).status).toBe(503)
    harness.store.failing(false)
    expect(await harness.signedIn(jar)).toBe(true)
    expect(harness.github.refreshes).toBe(1)
  })

  test('GitHub having refreshed it, the store failing the write a moment, stays signed in on the new tokens', async () => {
    const harness = openBackendForTest()
    const { jar, release, held } = await heldRefresh(harness)
    harness.store.failing({ nextWrites: 2 })

    release()

    expect(await held).toBe(true)
    harness.later(NEARLY_EXPIRED)
    expect(await harness.signedIn(jar)).toBe(true)
    expect(harness.github.refreshes).toBe(2)
  })

  test.each([
    ['down', 'down'],
    ['answering an error page', 'erroring'],
  ] as const)('with GitHub %s, stays signed in, and refreshes once it is back', async (_, how) => {
    const harness = openBackendForTest()
    const { jar } = await harness.signIn(4001)
    harness.later(NEARLY_EXPIRED)
    harness.github[how] = true

    expect(await harness.signedIn(jar)).toBe(true)
    expect(await harness.signedIn(jar)).toBe(true)
    harness.github[how] = false
    expect(await harness.signedIn(jar)).toBe(true)
    expect(harness.github.refreshes).toBe(3)
    expect(await harness.signedIn(jar)).toBe(true)
    expect(harness.github.refreshes).toBe(3)
  })
})

describe('GitHub refusing a refresh token', () => {
  test('the newest, twice, ends every session of the EM’s, clearing the cookie', async () => {
    const harness = openBackendForTest()
    const { jar: laptop } = await harness.signIn(4001)
    const { jar: desktop } = await harness.signIn(4001)
    harness.later(NEARLY_EXPIRED)
    harness.github.refusingRefresh = true

    expect(await harness.signedIn(laptop)).toBe(false)
    expect(harness.github.refreshes).toBe(2)
    expect(laptop.cookies.size).toBe(0)
    expect(await harness.signedIn(desktop)).toBe(false)
  })

  test('the newest, twice, with a second request waiting on the first, ends both', async () => {
    const harness = openBackendForTest()
    const { jar } = await harness.signIn(4001)
    harness.later(NEARLY_EXPIRED)
    harness.github.refusingRefresh = true

    expect(await Promise.all([harness.signedIn(jar), harness.signedIn(jar)])).toEqual([false, false])
    expect(harness.github.refreshes).toBe(2)
  })

  test('an older one, already refreshed by another request, ends no session', async () => {
    const harness = openBackendForTest()
    const { jar, release, held } = await heldRefresh(harness)
    harness.later(31_000)
    expect(await harness.signedIn(jar)).toBe(true)

    release()

    expect(await held).toBe(true)
    expect(harness.github.refreshes).toBe(2)
    expect(await harness.signedIn(jar)).toBe(true)
  })
})
