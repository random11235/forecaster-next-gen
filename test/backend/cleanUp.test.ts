import { describe, expect, test } from 'vitest'
import { DAY, openBackendForTest, tokenKey, type BackendForTest } from './backendForTest.js'

// Seam E: the hourly clean-up, the `scheduled` handler (#547; spec #399's "Clean-up"): token records unused for 90 days
// revoked with GitHub and deleted, at most 20 a run; records under a retired key deleted; ended sessions deleted.

const usersKept = (harness: BackendForTest): unknown[] =>
  harness.store.sqlite
    .prepare('SELECT id FROM users ORDER BY id')
    .all()
    .map((row) => row.id)

/** The access tokens each grant was revoked with, in order. */
const revokedWith = (harness: BackendForTest): string[] =>
  harness.github.requests.filter(({ method }) => method === 'DELETE').map(({ body }) => (JSON.parse(body) as { access_token: string }).access_token)

describe('the hourly clean-up', () => {
  test('revokes and deletes a record unused for 90 days, refreshing its expired access token first, and keeps a newer one', async () => {
    const harness = openBackendForTest()
    await harness.signIn(4001)
    harness.later(60 * DAY)
    await harness.signIn(4002)
    harness.later(30 * DAY + 1)

    await harness.backend.scheduled('hourly')

    expect(harness.github.refreshesSent).toEqual(['ghr_4001_1refreshtoken'])
    expect(revokedWith(harness)).toEqual(['ghu_4001_3accesstoken'])
    expect(harness.github.revokedGrants).toEqual([4001])
    expect(usersKept(harness)).toEqual([4002])
  })

  test('takes at most 20 records a run, the longest unused first, asking GitHub at most twice for each', async () => {
    const harness = openBackendForTest()
    for (let user = 1; user <= 25; user++) {
      await harness.signIn(5000 + user)
      harness.later(1000)
    }
    harness.later(90 * DAY)
    const asked = harness.github.requests.length

    await harness.backend.scheduled('hourly')

    expect(harness.github.revokedGrants).toEqual(Array.from({ length: 20 }, (_, at) => 5001 + at))
    expect(harness.github.requests.length - asked).toBeLessThanOrEqual(40)
    expect(usersKept(harness)).toEqual([5021, 5022, 5023, 5024, 5025])
    await harness.backend.scheduled('hourly')
    expect(usersKept(harness)).toEqual([])
  })

  test('with GitHub down, keeps the record for the next run, which revokes and deletes it', async () => {
    const harness = openBackendForTest()
    await harness.signIn(4001)
    harness.later(90 * DAY + 1)
    harness.github.down = true

    await harness.backend.scheduled('hourly')
    expect(usersKept(harness)).toEqual([4001])

    harness.github.down = false
    harness.later(60 * 60 * 1000)
    await harness.backend.scheduled('hourly')
    expect(harness.github.revokedGrants).toEqual([4001])
    expect(usersKept(harness)).toEqual([])
  })

  test('deletes a record whose grant GitHub no longer has, as when the EM revoked it in GitHub’s settings', async () => {
    const harness = openBackendForTest()
    await harness.signIn(4001)
    harness.github.revokedGrants.push(4001)
    harness.later(90 * DAY + 1)

    await harness.backend.scheduled('hourly')

    expect(usersKept(harness)).toEqual([])
  })

  test('deletes every record under a retired key, however recently used, asking GitHub nothing', async () => {
    const harness = openBackendForTest()
    await harness.signIn(4001)
    harness.reopened({ tokenKeys: { 2: tokenKey('two') } })
    await harness.signIn(4002)
    const asked = harness.github.requests.length

    await harness.backend.scheduled('hourly')

    expect(usersKept(harness)).toEqual([4002])
    expect(harness.github.requests.length).toBe(asked)
  })

  test('with no key configured at all, deletes no record as retired', async () => {
    const harness = openBackendForTest()
    await harness.signIn(4001)
    harness.reopened({ tokenKeys: {} })

    await harness.backend.scheduled('hourly')

    expect(usersKept(harness)).toEqual([4001])
  })
})

// The breach plan's revoke-all mode (#548; docs/breach-plan.md): with `revokeAll` set, the every-minute run takes every
// token record, however recently used, 25 a run, until none is left; the hourly run then leaves it to that one.
describe('revoke-all mode', () => {
  test('takes every record, however recently used, 25 a run and at most 50 requests to GitHub, until none is left', async () => {
    const harness = openBackendForTest({ revokeAll: true })
    for (let user = 1; user <= 30; user++) await harness.signIn(5000 + user)
    harness.later(9 * 60 * 60 * 1000)
    const asked = harness.github.requests.length

    await harness.backend.scheduled('everyMinute')

    expect(harness.github.revokedGrants).toHaveLength(25)
    expect(harness.github.requests.length - asked).toBeLessThanOrEqual(50)
    expect(usersKept(harness)).toHaveLength(5)
    harness.later(60 * 1000)
    await harness.backend.scheduled('everyMinute')
    expect(harness.github.revokedGrants).toHaveLength(30)
    expect(usersKept(harness)).toEqual([])
  })

  test('keeps a record GitHub can’t be reached for, and takes it in the next run', async () => {
    const harness = openBackendForTest({ revokeAll: true })
    await harness.signIn(4001)
    harness.github.down = true

    await harness.backend.scheduled('everyMinute')
    expect(usersKept(harness)).toEqual([4001])

    harness.github.down = false
    harness.later(60 * 1000)
    await harness.backend.scheduled('everyMinute')
    expect(harness.github.revokedGrants).toEqual([4001])
    expect(usersKept(harness)).toEqual([])
  })

  test('the hourly run takes nothing while it is on, and the every-minute run nothing while it is off', async () => {
    const on = openBackendForTest({ revokeAll: true })
    await on.signIn(4001)
    await on.backend.scheduled('hourly')
    expect(usersKept(on)).toEqual([4001])

    const off = openBackendForTest()
    await off.signIn(4001)
    off.later(90 * DAY + 1)
    await off.backend.scheduled('everyMinute')
    expect(usersKept(off)).toEqual([4001])
  })
})
