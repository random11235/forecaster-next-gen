import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { scheduleOf, settingsOf } from '../../src/backend/worker.js'

// The Worker's settings, read from its secrets and variables as scripts/githubAppSetup.sh names them (#543).

test('reads the client ID and secret, the App’s slug, and each TOKEN_KEY_V<n> secret as the key of version n', () => {
  // as Cloudflare gives them, with a variable of another name beside them
  const env = {
    DB: { prepare: () => expect.fail('no query'), batch: () => expect.fail('no query') },
    GITHUB_CLIENT_ID: 'Iv23li',
    GITHUB_CLIENT_SECRET: 'secret',
    GITHUB_APP_SLUG: 'forecaster',
    TOKEN_KEY_V1: 'one',
    TOKEN_KEY_V12: 'twelve',
    TOKEN_KEY_VX: 'not a version',
  }
  const settings = settingsOf(env)

  expect(settings).toEqual({ clientId: 'Iv23li', clientSecret: 'secret', appSlug: 'forecaster', tokenKeys: { 1: 'one', 12: 'twelve' } })
})

test('with none of them set, gives empty ones, which sign-in answers as not set up', () => {
  expect(settingsOf({ DB: { prepare: () => expect.fail('no query'), batch: () => expect.fail('no query') } })).toEqual({
    clientId: '',
    clientSecret: '',
    tokenKeys: {},
  })
})

test('turns revoke-all mode on only where REVOKE_ALL is true', () => {
  const env = { DB: { prepare: () => expect.fail('no query'), batch: () => expect.fail('no query') } }

  expect(settingsOf({ ...env, REVOKE_ALL: 'true' }).revokeAll).toBe(true)
  expect(settingsOf({ ...env, REVOKE_ALL: 'false' }).revokeAll).toBeUndefined()
})

test('wrangler.toml’s two cron triggers run the hourly clean-up and the every-minute one (#548)', () => {
  const crons = /crons = (\[.*\])/.exec(readFileSync(new URL('../../wrangler.toml', import.meta.url), 'utf8'))?.[1] ?? '[]'

  expect((JSON.parse(crons) as string[]).map(scheduleOf).sort()).toEqual(['everyMinute', 'hourly'])
})
