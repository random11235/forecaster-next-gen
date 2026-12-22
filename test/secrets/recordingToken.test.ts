import { describe, expect, test } from 'vitest'
import { memoryKeychain } from '../../src/secrets/memorySecrets.js'
import { openRecordingTokens, RECORDING_TOKEN_SERVICE, type Keychain } from '../../src/secrets/recordingToken.js'

// The recording token's keychain item (#605): saved as `{"version": 1, "token", "email"?}` under its own service, by
// team; read strictly, failing where the keychain refuses, takes over its limit, or holds what isn't such an item.

/** A keychain whose items answer a read with `read`, and refuse every save. */
const answering =
  (read: () => Promise<string | null>): Keychain =>
  () => ({ setPassword: () => Promise.reject(new Error('denied github_pat_secret')), getPassword: read, deletePassword: async () => false })

describe('saved, then read', () => {
  test('a token, and one with its email, read back as saved, under forecaster-recording-token by team', async () => {
    const keychain = memoryKeychain()
    const tokens = openRecordingTokens(keychain)

    await tokens.save('github', { token: 'github_pat_1' })
    await tokens.save('jira', { token: 'ATATT', email: 'dev@acme.com' })

    expect(await tokens.read('github')).toEqual({ status: 'read', token: { token: 'github_pat_1' } })
    expect(await tokens.read('jira')).toEqual({ status: 'read', token: { token: 'ATATT', email: 'dev@acme.com' } })
    expect(await keychain(RECORDING_TOKEN_SERVICE, 'github').getPassword()).toBe('{"version":1,"token":"github_pat_1"}')
  })

  test('a team with none saved has none', async () => {
    expect(await openRecordingTokens(memoryKeychain()).read('team')).toEqual({ status: 'none' })
  })

  test('a save the keychain refuses throws naming the team, never the keychain’s error', async () => {
    await expect(openRecordingTokens(answering(async () => null)).save('team', { token: 'github_pat_secret' })).rejects.toThrow(
      /^This computer's keychain couldn't save the recording token for team "team"\./,
    )
  })
})

test('deleted, a team has none, and the other teams keep theirs', async () => {
  const tokens = openRecordingTokens(memoryKeychain())
  for (const team of ['one', 'two']) await tokens.save(team, { token: 'github_pat_1' })

  await tokens.delete('one')

  expect([await tokens.read('one'), await tokens.read('two')]).toMatchObject([{ status: 'none' }, { status: 'read' }])
})

test('a delete the keychain refuses throws naming the team, never the keychain’s error', async () => {
  const keychain: Keychain = (...item) => ({ ...memoryKeychain()(...item), deletePassword: () => Promise.reject(new Error('denied github_pat_secret')) })

  await expect(openRecordingTokens(keychain).delete('team')).rejects.toThrow(/^The OS keychain couldn't delete the recording token for team "team"\./)
})

describe('a delete the keychain doesn’t answer within its limit', () => {
  /** A keychain whose deletes take the item only once `finish` is called, as a call already started does, abort or not. */
  function slowToDelete() {
    const keychain = memoryKeychain()
    const deletes: { signal: AbortSignal | undefined; finish: () => Promise<void>; refuse: () => void }[] = []
    const slow: Keychain = (...item) => ({
      ...keychain(...item),
      deletePassword: (signal) =>
        new Promise((resolve, reject) =>
          deletes.push({ signal, finish: async () => resolve(await keychain(...item).deletePassword()), refuse: () => reject(new Error('denied')) }),
        ),
    })
    return { tokens: openRecordingTokens(slow, { limitMs: 20 }), deletes }
  }

  test('fails at the limit, and is told to stop', async () => {
    const { tokens, deletes } = slowToDelete()

    await expect(tokens.delete('team')).rejects.toThrow(/^The OS keychain couldn't delete the recording token for team "team"\./)

    expect(deletes).toHaveLength(1)
    expect(deletes[0]?.signal?.aborted).toBe(true)
  })

  test('takes no token saved since: a save fails while the delete may still finish, and holds once it has', async () => {
    const { tokens, deletes } = slowToDelete()
    await tokens.save('team', { token: 'github_pat_old' })
    await expect(tokens.delete('team')).rejects.toThrow()

    await expect(tokens.save('team', { token: 'github_pat_new' })).rejects.toThrow(/still deleting the old recording token for team "team"/)
    await tokens.save('other', { token: 'github_pat_other' })
    await deletes[0]?.finish()
    await tokens.save('team', { token: 'github_pat_new' })

    expect(await tokens.read('team')).toEqual({ status: 'read', token: { token: 'github_pat_new' } })
  })

  test('a save waiting on it goes ahead once the keychain refuses it', async () => {
    const { tokens, deletes } = slowToDelete()
    await expect(tokens.delete('team')).rejects.toThrow()
    const saved = tokens.save('team', { token: 'github_pat_new' })
    deletes[0]?.refuse()

    await expect(saved).resolves.toBeUndefined()
    expect(await tokens.read('team')).toEqual({ status: 'read', token: { token: 'github_pat_new' } })
  })

  test('is not asked again while it may still finish', async () => {
    const { tokens, deletes } = slowToDelete()
    await expect(tokens.delete('team')).rejects.toThrow()
    const again = tokens.delete('team')
    await deletes[0]?.finish()

    await expect(again).resolves.toBeUndefined()
    expect(deletes).toHaveLength(1)
  })
})

describe('a read that fails', () => {
  test.each([
    ['the keychain refuses', () => Promise.reject(new Error('  the collection\n is locked ')), 'the collection is locked'],
    ['the keychain refuses, saying nothing', () => Promise.reject(new Error('')), 'The keychain refused and gave no reason. If it’s locked, unlock it.'],
    ['the keychain throws what isn’t an Error', () => Promise.reject('denied'), 'denied'],
    ['the keychain refuses at length', () => Promise.reject(new Error('denied '.repeat(40))), `${'denied '.repeat(27)}denied…`],
    ['the item isn’t JSON', async () => 'github_pat_1', 'isn’t a recording token this version of Forecaster can read. Save the token again.'],
    ['the item is JSON null', async () => 'null', 'isn’t a recording token'],
    ['the item has another key', async () => '{"version":1,"token":"t","scope":"x"}', 'isn’t a recording token'],
    ['the item’s email isn’t text', async () => '{"version":1,"token":"t","email":1}', 'isn’t a recording token'],
    ['the item has no token', async () => '{"version":1,"token":""}', 'isn’t a recording token'],
    ['a newer Forecaster saved it', async () => '{"version":2,"token":"t"}', 'A newer version of Forecaster saved the token. Update Forecaster.'],
  ])('%s', async (_, read, why) => {
    expect(await openRecordingTokens(answering(read)).read('team')).toEqual({ status: 'failed', why: expect.stringContaining(why) })
  })

  test('a keychain that doesn’t answer within its limit, as one prompting, fails at the limit', async () => {
    const tokens = openRecordingTokens(
      answering(() => new Promise(() => {})),
      { limitMs: 20 },
    )

    expect(await tokens.read('team')).toEqual({ status: 'failed', why: expect.stringContaining('didn’t answer within 0.02 s') })
  })

  test('a keychain item read in memory can be deleted, once', async () => {
    const item = memoryKeychain()(RECORDING_TOKEN_SERVICE, 'team')
    await item.setPassword('x')

    expect([await item.deletePassword(), await item.deletePassword()]).toEqual([true, false])
  })
})
