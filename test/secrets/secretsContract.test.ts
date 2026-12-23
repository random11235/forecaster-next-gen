import { afterAll, describe, expect, test } from 'vitest'
import { openKeychainSecrets } from '../../src/secrets/keychainSecrets.js'
import { memoryKeychain, openMemorySecrets } from '../../src/secrets/memorySecrets.js'
import type { Secrets } from '../../src/secrets/secrets.js'

// What every Secrets keeps, whatever it keeps it in: the in-memory fake Seam B uses and the OS keychain.

// The keychain cases keep their tokens under a service of their own, never the app's, and delete them afterwards. They
// run only where an OS keychain answers, as on a developer's Mac; elsewhere they are skipped, saying so.
const TEST_SERVICE = `forecaster-test-${process.pid}`
const TEAMS = ['team', 'other']

async function keychainAnswers(): Promise<boolean> {
  try {
    const secrets = openKeychainSecrets({ services: { trackerToken: TEST_SERVICE, exportKey: `${TEST_SERVICE}-export` } })
    await secrets.save('probe', 'trackerToken', 'probe')
    await secrets.delete('probe', 'trackerToken')
    return true
  } catch {
    return false
  }
}

const keychain = await keychainAnswers()
if (!keychain) console.warn('No OS keychain answers here: the keychain cases of the Secrets contract are skipped.')

const subjects: [string, () => Secrets][] = [['in memory', () => openMemorySecrets()]]
if (keychain) subjects.push(['the OS keychain', () => openKeychainSecrets({ services: { trackerToken: TEST_SERVICE, exportKey: `${TEST_SERVICE}-export` } })])

afterAll(async () => {
  if (!keychain) return
  const secrets = openKeychainSecrets({ services: { trackerToken: TEST_SERVICE, exportKey: `${TEST_SERVICE}-export` } })
  for (const team of TEAMS) {
    await secrets.delete(team, 'trackerToken')
    await secrets.delete(team, 'exportKey')
  }
})

describe.each(subjects)('Secrets contract: %s', (_name, open) => {
  test("a team's saved token reads back", async () => {
    const secrets = open()

    await secrets.save('team', 'trackerToken', 'github_pat_one')

    expect(await secrets.read('team', 'trackerToken')).toBe('github_pat_one')
  })

  test('a team with no saved token has none', async () => {
    const secrets = open()

    await secrets.delete('team', 'trackerToken')

    expect(await secrets.read('team', 'trackerToken')).toBeUndefined()
  })

  test('saving a new token replaces the old one', async () => {
    const secrets = open()

    await secrets.save('team', 'trackerToken', 'github_pat_one')
    await secrets.save('team', 'trackerToken', 'github_pat_two')

    expect(await secrets.read('team', 'trackerToken')).toBe('github_pat_two')
  })

  test("a deleted token is gone, and deleting again doesn't fail", async () => {
    const secrets = open()
    await secrets.save('team', 'trackerToken', 'github_pat_one')

    await secrets.delete('team', 'trackerToken')
    await secrets.delete('team', 'trackerToken')

    expect(await secrets.read('team', 'trackerToken')).toBeUndefined()
  })

  test("tokens are kept by team: saving or deleting one team's leaves another's", async () => {
    const secrets = open()
    await secrets.save('team', 'trackerToken', 'github_pat_one')
    await secrets.save('other', 'trackerToken', 'jira_token_other')

    await secrets.delete('team', 'trackerToken')

    expect(await secrets.read('other', 'trackerToken')).toBe('jira_token_other')
  })

  test("secrets are kept by name: a team's export key and tracker token are each its own, deleted alone", async () => {
    const secrets = open()
    await secrets.save('team', 'trackerToken', 'github_pat_one')
    await secrets.save('team', 'exportKey', 'Basic b3RscA==')

    await secrets.delete('team', 'trackerToken')

    expect(await secrets.read('team', 'exportKey')).toBe('Basic b3RscA==')
  })
})

test('the keychain keeps tokens across openings, as a restart does', async () => {
  if (!keychain) return
  await openKeychainSecrets({ services: { trackerToken: TEST_SERVICE, exportKey: `${TEST_SERVICE}-export` } }).save('team', 'trackerToken', 'github_pat_kept')

  expect(await openKeychainSecrets({ services: { trackerToken: TEST_SERVICE, exportKey: `${TEST_SERVICE}-export` } }).read('team', 'trackerToken')).toBe(
    'github_pat_kept',
  )
})

describe("the tracker token's keychain item, as earlier releases kept it", () => {
  // Before secrets were named (#632), the app kept the tracker token under the service `forecaster-tracker-token`, the
  // item's account the team's ID. It is kept there still, so a token an earlier release saved is read, and one saved now
  // is read by an earlier release.
  const EARLIER_SERVICE = 'forecaster-tracker-token'

  test('a token an earlier release saved is read', async () => {
    const keychain = memoryKeychain()
    await keychain(EARLIER_SERVICE, 'team').setPassword('github_pat_earlier')

    expect(await openKeychainSecrets({ keychain }).read('team', 'trackerToken')).toBe('github_pat_earlier')
  })

  test('a token saved now is where an earlier release reads it', async () => {
    const keychain = memoryKeychain()

    await openKeychainSecrets({ keychain }).save('team', 'trackerToken', 'github_pat_now')

    expect(await keychain(EARLIER_SERVICE, 'team').getPassword()).toBe('github_pat_now')
  })

  test('deleting the token empties the item an earlier release reads', async () => {
    const keychain = memoryKeychain()
    await keychain(EARLIER_SERVICE, 'team').setPassword('github_pat_earlier')

    await openKeychainSecrets({ keychain }).delete('team', 'trackerToken')

    expect(await keychain(EARLIER_SERVICE, 'team').getPassword()).toBeNull()
  })
})

test("the export key is kept under its own keychain service, the team's ID as the item's account", async () => {
  const keychain = memoryKeychain()

  await openKeychainSecrets({ keychain }).save('team', 'exportKey', 'Basic b3RscA==')

  expect(await keychain('forecaster-export-key', 'team').getPassword()).toBe('Basic b3RscA==')
})
