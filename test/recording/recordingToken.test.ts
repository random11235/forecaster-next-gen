import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, test } from 'vitest'
import type { Keychain } from '../../src/recording/recording.js'
import { memoryKeychain } from '../../src/secrets/memorySecrets.js'
import { assistantLine, GITHUB_TEAM, JIRA_TEAM, neverDeleting, NOW, recordingForTest, refusingToDelete } from './recordingForTest.ts'

// The recording token (spec #489, ADR 0014, #605): saved for a team teams.json names, in the keychain recording is
// opened with, under a service of its own, keyed by team; refused where it isn't the kind the team's tracker takes, or
// is the connection's own. Once a team has usage comments waiting, its token is read, and a read that fails, or
// takes over 1 s, is noted for the page, and its comments wait.
const at = recordingForTest()

const PAT = 'github_pat_11AAAAAAA0abcdefghijklmnopqrstuvwxyz'

/** A keychain whose reads all fail with `message`; or, with none, never answer. */
function failing(message?: string): Keychain {
  return () => ({
    setPassword: async () => {},
    getPassword: () => (message === undefined ? new Promise<null>(() => {}) : Promise.reject(new Error(message))),
    deletePassword: async () => false,
  })
}

/** A session on a branch naming acme/shop#214, recorded as the hook records it. */
async function recordOnTicket() {
  at.remote('https://github.com/acme/shop.git')
  return at.open().record(at.session(at.transcript('one', [assistantLine()])))
}

/** Every file in the folder, as text. */
function folderText(folder = at.folder): string {
  return readdirSync(folder)
    .map((name) => join(folder, name))
    .map((path) => (statSync(path).isDirectory() ? folderText(path) : readFileSync(path, 'utf8')))
    .join('\n')
}

describe('saving a team’s recording token', () => {
  test('a fine-grained GitHub token is saved under forecaster-recording-token, by team, and the page reads it as saved', async () => {
    const keychain = memoryKeychain()
    at.useKeychain(keychain)
    await at.open().setTeams([GITHUB_TEAM])

    expect(await at.open().saveToken({ team: GITHUB_TEAM.id, token: ` ${PAT} ` })).toEqual({ status: 'saved' })
    expect(JSON.parse((await keychain('forecaster-recording-token', GITHUB_TEAM.id).getPassword()) ?? '')).toEqual({ version: 1, token: PAT })
    expect(await at.open().posting()).toEqual([{ team: GITHUB_TEAM, token: 'saved', waiting: 0, refused: [] }])
  })

  test('a Jira token is saved with its account’s email', async () => {
    const keychain = memoryKeychain()
    at.useKeychain(keychain)
    await at.open().setTeams([JIRA_TEAM])

    expect(await at.open().saveToken({ team: JIRA_TEAM.id, token: 'ATATT3x', email: 'dev@acme.com' })).toEqual({ status: 'saved' })
    expect(JSON.parse((await keychain('forecaster-recording-token', JIRA_TEAM.id).getPassword()) ?? '')).toEqual({
      version: 1,
      token: 'ATATT3x',
      email: 'dev@acme.com',
    })
  })

  test.each([
    ['a classic token', GITHUB_TEAM.id, { token: 'ghp_abc' }, /isn’t a fine-grained token\. Those start with github_pat_/],
    ['the connection’s own', GITHUB_TEAM.id, { token: PAT, connectionToken: PAT }, /the token your connection uses, which stays read-only/],
    ['the connection’s own, kept with spaces around it', GITHUB_TEAM.id, { token: PAT, connectionToken: ` ${PAT}\n` }, /the token your connection uses/],
    ['no token', GITHUB_TEAM.id, { token: '  ' }, /Paste the token first/],
    ['a Jira token with no email', JIRA_TEAM.id, { token: 'ATATT3x' }, /email of the Atlassian account/],
    ['a team not connected', 'team-other', { token: PAT }, /isn’t connected to a tracker/],
  ])('%s is refused, saying why, and nothing is saved', async (_, team, given, why) => {
    await at.open().setTeams([GITHUB_TEAM, JIRA_TEAM])

    const saved = await at.open().saveToken({ team, ...given })

    expect(saved).toEqual({ status: 'refused', why: expect.stringMatching(why) })
    expect(JSON.stringify(saved)).not.toContain(given.token.trim() || '\u0000')
    expect((await at.open().posting()).map(({ token }) => token)).toEqual(['none', 'none'])
  })

  test('a keychain that won’t save says so, naming the team, never quoting the token', async () => {
    at.useKeychain(() => ({ setPassword: () => Promise.reject(new Error(`denied ${PAT}`)), getPassword: async () => null, deletePassword: async () => false }))
    await at.open().setTeams([GITHUB_TEAM])

    const saved = await at.open().saveToken({ team: GITHUB_TEAM.id, token: PAT })

    expect(saved).toEqual({ status: 'failed', why: expect.stringContaining('team "team-github"') })
    expect(JSON.stringify(saved)).not.toContain(PAT)
  })
})

describe('deleting a team’s recording token', () => {
  test('takes a removed team’s out of the keychain, and leaves other teams’', async () => {
    const keychain = memoryKeychain()
    at.useKeychain(keychain)
    const other = { ...GITHUB_TEAM, id: 'team-other', repo: 'acme/other' }
    await at.open().setTeams([GITHUB_TEAM, other])
    for (const { id } of [GITHUB_TEAM, other]) await at.open().saveToken({ team: id, token: PAT })
    await at.open().setTeams([other])

    expect(await at.open().deleteRemovedTokens()).toEqual([])

    expect(await keychain('forecaster-recording-token', GITHUB_TEAM.id).getPassword()).toBeNull()
    expect(await at.open().posting()).toMatchObject([{ team: other, token: 'saved' }])
  })

  test('its waiting comments stay, posting nothing, and the notes on the old token go', async () => {
    await at.open().setTeams([GITHUB_TEAM])
    await at.open().saveToken({ team: GITHUB_TEAM.id, token: PAT })
    at.answer(async () => new Response('{}', { status: 401 }))
    await recordOnTicket()

    await at.open().setTeams([])
    await at.open().deleteRemovedTokens()
    await at.open().setTeams([GITHUB_TEAM])

    expect(await at.open().post()).toEqual({ posted: 0, waiting: 1 })
    expect(at.posts).toHaveLength(1)
    expect(await at.open().posting()).toEqual([{ team: GITHUB_TEAM, token: 'none', waiting: 1, refused: [] }])
  })

  test('a keychain that won’t delete says so, naming the team, never quoting the token', async () => {
    at.useKeychain(refusingToDelete(memoryKeychain()))
    await at.open().setTeams([GITHUB_TEAM])
    await at.open().saveToken({ team: GITHUB_TEAM.id, token: PAT })
    await at.open().setTeams([])

    const deleted = await at.open().deleteRemovedTokens()

    expect(deleted).toEqual([expect.stringContaining('team "team-github"')])
    expect(JSON.stringify(deleted)).not.toContain(PAT)
  })
})

test('deletes a keychain never answers are given up on together, after 1 s, and are still to do', async () => {
  const keychain = memoryKeychain()
  const teams = ['one', 'two', 'three', 'four'].map((id) => ({ ...GITHUB_TEAM, id }))
  at.useKeychain(neverDeleting(keychain))
  await at.open().setTeams(teams)
  for (const { id } of teams) await at.open().saveToken({ team: id, token: PAT })
  await at.open().setTeams([])
  const started = Date.now()

  expect(await at.open().deleteRemovedTokens()).toHaveLength(4)

  expect(Date.now() - started).toBeLessThan(3000)
  expect(await at.open().disconnected()).toMatchObject({ tokens: 4 })
})

describe('the hook’s read, once a team has usage comments waiting', () => {
  test('a keychain that refuses is noted for the page, with when and what it answered', async () => {
    await at.open().setTeams([GITHUB_TEAM])
    at.useKeychain(failing('Platform secure storage failure: the collection is locked'))

    await recordOnTicket()

    expect(await at.open().posting()).toEqual([
      {
        team: GITHUB_TEAM,
        token: { failed: 'Platform secure storage failure: the collection is locked' },
        hookUnread: { at: NOW, why: 'Platform secure storage failure: the collection is locked' },
        waiting: 1,
        refused: [],
      },
    ])
  })

  test('a keychain that takes over 1 s to answer, as one prompting does, counts as failed', async () => {
    await at.open().setTeams([GITHUB_TEAM])
    at.useKeychain(failing())
    const started = Date.now()

    await recordOnTicket()

    expect(Date.now() - started).toBeLessThan(3000)
    expect(JSON.parse(at.read('problems.json'))).toMatchObject({
      version: 1,
      tokenUnread: [{ team: GITHUB_TEAM.id, poster: 'hook', at: NOW, why: expect.stringContaining('didn’t answer within 1 s') }],
    })
  })

  test('a later read that gives the token clears what was noted', async () => {
    const keychain = memoryKeychain()
    await at.open().setTeams([GITHUB_TEAM])
    at.useKeychain(keychain)
    await at.open().saveToken({ team: GITHUB_TEAM.id, token: PAT })
    at.useKeychain(failing('locked'))
    await recordOnTicket()
    at.useKeychain(keychain)
    const next = JSON.parse(assistantLine()) as { message: { id: string } }
    next.message.id = 'msg_2'

    await at.open().record(at.session(at.transcript('two', [JSON.stringify(next)])))

    expect(JSON.parse(at.read('problems.json'))).toMatchObject({ version: 1, tokenUnread: [] })
    expect(at.posts).toHaveLength(2)
  })

  test('saving a token clears the hook’s last failed read of the old one', async () => {
    const keychain = memoryKeychain()
    await at.open().setTeams([GITHUB_TEAM])
    at.useKeychain(failing('locked'))
    await recordOnTicket()
    at.useKeychain(keychain)

    await at.open().saveToken({ team: GITHUB_TEAM.id, token: PAT })

    expect(await at.open().posting()).toEqual([{ team: GITHUB_TEAM, token: 'saved', waiting: 1, refused: [] }])
    expect(JSON.parse(at.read('problems.json'))).toEqual({ version: 1, tokenUnread: [], tries: [], refused: [] })
  })

  test('a token item a newer Forecaster saved fails, saying to update the app', async () => {
    const keychain = memoryKeychain()
    await keychain('forecaster-recording-token', GITHUB_TEAM.id).setPassword(JSON.stringify({ version: 2, token: PAT, scopes: [] }))
    at.useKeychain(keychain)
    await at.open().setTeams([GITHUB_TEAM])

    expect(await at.open().posting()).toEqual([
      {
        team: GITHUB_TEAM,
        token: { failed: expect.stringContaining('A newer version of Forecaster saved the token. Update Forecaster.') },
        waiting: 0,
        refused: [],
      },
    ])
  })

  test('the hook’s read that gives the token clears only the hook’s note, keeping the app’s', async () => {
    const appNote = { team: GITHUB_TEAM.id, poster: 'app', at: NOW, why: 'locked' }
    await at.open().setTeams([GITHUB_TEAM])
    at.write('problems.json', JSON.stringify({ version: 1, tokenUnread: [appNote, { ...appNote, poster: 'hook' }], tries: [], refused: [] }))

    await recordOnTicket()

    expect(JSON.parse(at.read('problems.json'))).toMatchObject({ version: 1, tokenUnread: [appNote] })
  })

  test('lines on no ticket read no token, and note nothing', async () => {
    await at.open().setTeams([GITHUB_TEAM])
    at.useKeychain(failing('locked'))

    await at.open().record(at.session(at.transcript('one', [assistantLine({ gitBranch: 'main' })])))

    expect(() => at.read('problems.json')).toThrow(/ENOENT/)
  })

  test('the token is in no file of the folder, saved and read', async () => {
    await at.open().setTeams([GITHUB_TEAM])
    await at.open().saveToken({ team: GITHUB_TEAM.id, token: PAT })

    await recordOnTicket()

    expect(at.read('usage/2026-12.jsonl')).toContain('"ref":"214"')
    expect(folderText()).not.toContain(PAT)
  })
})
