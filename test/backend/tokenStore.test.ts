import { createCipheriv, randomBytes } from 'node:crypto'
import { describe, expect, test } from 'vitest'
import { CLIENT_SECRET, openBackendForTest, tokenKey, type BackendForTest, type CookieJar } from './backendForTest.js'

// Seam E: the token store's encryption, and what the backend never shows (#543; spec #399's "Token store" and
// "Never in a log"). What is at rest is only seen in the store, so these tests read and change its rows there.

interface Row {
  id: number
  tokens: string
  iv: string
  key_version: number
}

const rows = (harness: BackendForTest): Row[] =>
  harness.store.sqlite.prepare('SELECT id, tokens, iv, key_version FROM users ORDER BY id').all() as unknown as Row[]

describe('a token record', () => {
  test('holds the user’s tokens encrypted, not as GitHub gave them', async () => {
    const harness = openBackendForTest()
    await harness.signIn(4001)

    const [row] = rows(harness)
    expect(row?.key_version).toBe(1)
    expect(Buffer.from(row?.tokens ?? '', 'base64').toString('latin1')).not.toMatch(/gh[ur]_/)
  })

  test('is encrypted with a fresh IV each time it is written', async () => {
    const harness = openBackendForTest()
    await harness.signIn(4001)
    const first = rows(harness)[0]?.iv
    await harness.signIn(4001)

    expect(rows(harness)[0]?.iv).not.toBe(first)
  })

  test('tampered with, ends its user’s sessions', async () => {
    const harness = openBackendForTest()
    const { jar } = await harness.signIn(4001)
    const bytes = Buffer.from(rows(harness)[0]?.tokens ?? '', 'base64')
    bytes[0] = (bytes[0] ?? 0) ^ 1
    harness.store.sqlite.prepare('UPDATE users SET tokens = ? WHERE id = 4001').run(bytes.toString('base64'))

    expect(await harness.signedIn(jar)).toBe(false)
  })

  test.each([
    ['isn’t JSON', 'not json'],
    ['isn’t a token set', '{"accessToken":4001}'],
  ])('sealed under the key, but whose content %s, ends its user’s sessions, as one tampered with', async (_, content) => {
    const harness = openBackendForTest()
    const { jar } = await harness.signIn(4001)
    // sealed as the backend seals a record: AES-GCM, the user ID and key version as additional data, the tag after
    const iv = randomBytes(12)
    const cipher = createCipheriv('aes-256-gcm', Buffer.from(tokenKey('one'), 'base64'), iv).setAAD(Buffer.from('forecaster-token-record:4001:1'))
    const sealed = Buffer.concat([cipher.update(content, 'utf8'), cipher.final(), cipher.getAuthTag()])
    harness.store.sqlite.prepare('UPDATE users SET tokens = ?, iv = ? WHERE id = 4001').run(sealed.toString('base64'), iv.toString('base64'))

    expect(await harness.signedIn(jar)).toBe(false)
  })

  test('moved to another user, opens for neither', async () => {
    const harness = openBackendForTest()
    await harness.signIn(4001)
    const { jar } = await harness.signIn(4002)
    harness.store.sqlite.exec(
      `UPDATE users SET tokens = (SELECT tokens FROM users WHERE id = 4001), iv = (SELECT iv FROM users WHERE id = 4001) WHERE id = 4002`,
    )

    expect(await harness.signedIn(jar)).toBe(false)
  })
})

describe('rotating the encryption key', () => {
  test('a record under an older key that is still given opens, and is re-encrypted under the newest at its next sign-in', async () => {
    const harness = openBackendForTest()
    const { jar } = await harness.signIn(4001)
    harness.reopened({ tokenKeys: { 1: tokenKey('one'), 2: tokenKey('two') } })

    expect(await harness.signedIn(jar)).toBe(true)
    await harness.signIn(4001)
    expect(rows(harness)[0]?.key_version).toBe(2)
  })

  test('a record under a retired key ends its user’s sessions', async () => {
    const harness = openBackendForTest()
    const { jar } = await harness.signIn(4001)
    harness.reopened({ tokenKeys: { 2: tokenKey('two') } })

    expect(await harness.signedIn(jar)).toBe(false)
    const { jar: again } = await harness.signIn(4001)
    expect(await harness.signedIn(again)).toBe(true)
  })
})

describe('what the backend never shows', () => {
  test('no token, code or client secret in an answer’s body or headers, or in the log', async () => {
    const harness = openBackendForTest()
    const shown: string[] = []
    const kept = async (response: Response) => {
      shown.push(await response.clone().text(), JSON.stringify([...response.headers]))
    }
    const { jar, callback } = await harness.signIn(4001)
    await kept(callback)
    await kept(await harness.get('/api/auth/session', jar))
    await kept(await harness.post('/api/auth/signout', jar))

    const secrets = [...harness.github.given, CLIENT_SECRET, tokenKey('one')]
    expect(harness.github.given).toHaveLength(3)
    for (const secret of secrets) {
      expect(shown.join('\n')).not.toContain(secret)
      expect(harness.logs.join('\n')).not.toContain(secret)
    }
  })

  test('logs each request as its method, the first segment of its path and its status, nothing more', async () => {
    const harness = openBackendForTest()

    await harness.signIn(4001)

    expect(harness.logs).toEqual(['GET /api 302', 'GET /api 200'])
  })
})

describe('deleting a token record', () => {
  const HOUR = 60 * 60 * 1000
  const sessionsKept = (harness: BackendForTest): unknown[] =>
    harness.store.sqlite
      .prepare('SELECT user_id FROM sessions ORDER BY user_id')
      .all()
      .map((row) => row.user_id)
  const nothing = (): void => undefined

  // D1 enforces the foreign key, which also cascades; these turn it off, so only the batch deletes the sessions. Another
  // EM, signed in after what is arranged, keeps theirs.
  test.each([
    ['Disconnect', nothing, async (harness: BackendForTest, jar: CookieJar) => void (await harness.post('/api/auth/disconnect', jar))],
    [
      'GitHub refusing the refresh token twice',
      (harness: BackendForTest) => {
        harness.later(8 * HOUR)
        harness.github.refusingRefresh = true
      },
      async (harness: BackendForTest, jar: CookieJar) => void (await harness.signedIn(jar)),
    ],
    [
      'the clean-up, for a record unused for 90 days',
      (harness: BackendForTest) => harness.later(91 * 24 * HOUR),
      async (harness: BackendForTest) => harness.backend.scheduled('hourly'),
    ],
    [
      'the clean-up, for a record under a retired key',
      (harness: BackendForTest) => harness.reopened({ tokenKeys: { 2: tokenKey('two') } }),
      async (harness: BackendForTest) => harness.backend.scheduled('hourly'),
    ],
  ])('by %s deletes its sessions with it, not by the foreign key alone, and no one else’s', async (_, arranged, deleted) => {
    const harness = openBackendForTest()
    const { jar } = await harness.signIn(4001)
    await harness.signIn(4001)
    harness.store.sqlite.exec('PRAGMA foreign_keys = OFF')
    arranged(harness)
    await harness.signIn(4002)

    await deleted(harness, jar)

    expect(rows(harness).map(({ id }) => id)).toEqual([4002])
    expect(sessionsKept(harness)).toEqual([4002])
  })
})
