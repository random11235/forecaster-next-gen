import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { beforeEach, describe, expect, test } from 'vitest'
import type { RecordingTeam } from '../../src/recording/recording.js'
import { memoryKeychain } from '../../src/secrets/memorySecrets.js'
import { assistantLine, GITHUB_TEAM, JIRA_TEAM, recordingForTest, refusingToDelete, SESSION } from './recordingForTest.ts'

// What a repo no longer connected leaves behind (spec #489, the outbox; ADR 0014): its recording token, until the
// keychain deletes it, and its usage comments waiting, which post to no other repo.
const at = recordingForTest()

const PAT = 'github_pat_11AAAAAAA0abcdefghijklmnopqrstuvwxyz'
const NEW_PAT = 'github_pat_22BBBBBBB0abcdefghijklmnopqrstuvwxyz'
const MOVED = { ...GITHUB_TEAM, repo: 'acme/other' }
const NOTHING = { tokens: 0, comments: [] }

let keychain = memoryKeychain()
beforeEach(() => {
  keychain = memoryKeychain()
  at.useKeychain(keychain)
})

/** What the keychain holds for the team. */
const held = () => keychain('forecaster-recording-token', GITHUB_TEAM.id).getPassword()

/** acme/shop connected with a token, and a session's comment on its #214 waiting, the token refused. */
async function commentWaiting() {
  at.remote('https://github.com/acme/shop.git')
  await at.open().setTeams([GITHUB_TEAM])
  await at.open().saveToken({ team: GITHUB_TEAM.id, token: PAT })
  at.answer(async () => new Response('{}', { status: 401 }))
  await at.open().record(at.session(at.transcript(SESSION, [assistantLine()])))
}

describe('a removed team’s recording token', () => {
  test('is still to delete, whoever opens the folder next, until the keychain deletes it', async () => {
    at.useKeychain(refusingToDelete(keychain))
    await at.open().setTeams([GITHUB_TEAM])
    await at.open().saveToken({ team: GITHUB_TEAM.id, token: PAT })
    expect(await at.open().disconnected()).toEqual(NOTHING)

    await at.open().setTeams([])
    await at.open().deleteRemovedTokens()
    expect(await at.open().disconnected()).toEqual({ ...NOTHING, tokens: 1 })

    at.useKeychain(keychain)
    await at.open().deleteRemovedTokens()
    expect(await at.open().disconnected()).toEqual(NOTHING)
    expect(await held()).toBeNull()
  })

  test('the keychain won’t delete is still to delete, though another team’s was deleted', async () => {
    const other = { ...GITHUB_TEAM, id: 'team-other', repo: 'acme/other' }
    at.useKeychain((service, account) => (account === other.id ? refusingToDelete(keychain) : keychain)(service, account))
    await at.open().setTeams([GITHUB_TEAM, other])
    for (const { id } of [GITHUB_TEAM, other]) await at.open().saveToken({ team: id, token: PAT })
    await at.open().setTeams([])

    expect(await at.open().deleteRemovedTokens()).toHaveLength(1)

    expect(await held()).toBeNull()
    expect(await at.open().disconnected()).toEqual({ ...NOTHING, tokens: 1 })
  })

  test('is kept once the team is connected again', async () => {
    await at.open().setTeams([GITHUB_TEAM])
    await at.open().setTeams([])
    await at.open().setTeams([GITHUB_TEAM])
    await at.open().saveToken({ team: GITHUB_TEAM.id, token: PAT })

    await at.open().deleteRemovedTokens()

    expect(await at.open().posting()).toMatchObject([{ token: 'saved' }])
  })

  test('where it had none, leaves nothing to say, though the keychain refuses', async () => {
    at.useKeychain(refusingToDelete(memoryKeychain()))
    await at.open().setTeams([GITHUB_TEAM])
    await at.open().setTeams([])
    await at.open().deleteRemovedTokens()

    expect(await at.open().disconnected()).toEqual(NOTHING)
  })
})

describe('the recording token of a team connected to another repo', () => {
  test('is the old repo’s: it is deleted, and the new repo has none', async () => {
    await at.open().setTeams([GITHUB_TEAM])
    await at.open().saveToken({ team: GITHUB_TEAM.id, token: PAT })

    await at.open().setTeams([MOVED])

    expect(await at.open().posting()).toMatchObject([{ team: MOVED, token: 'none' }])
    expect(await at.open().deleteRemovedTokens()).toEqual([])
    expect(await held()).toBeNull()
  })

  /** Moved to acme/other with acme/shop's token, which the keychain won't delete, and a comment on acme/other's #214 waiting. */
  async function movedUndeleted() {
    at.useKeychain(refusingToDelete(keychain))
    at.remote('https://github.com/acme/other.git')
    await at.open().setTeams([GITHUB_TEAM])
    await at.open().saveToken({ team: GITHUB_TEAM.id, token: PAT })
    await at.open().setTeams([MOVED])
    expect(await at.open().deleteRemovedTokens()).toHaveLength(1)
    at.transcript(SESSION, [assistantLine({ cwd: at.repo })])
    await at.open().sweep({ projects: join(at.repo, '..') })
  }

  test('isn’t the new repo’s while the keychain won’t delete it: the app posts nothing with it, then or later', async () => {
    await movedUndeleted()
    await at.open().setTeams([MOVED])
    await at.open().post()

    expect(at.posts).toEqual([])
    expect(await at.open().posting()).toMatchObject([{ token: 'none', waiting: 1 }])
    expect(await at.open().disconnected()).toEqual({ ...NOTHING, tokens: 1 })
  })

  test('is no longer taken for the new repo’s where the file saying it is still to delete is damaged', async () => {
    await movedUndeleted()
    at.write('removedTokens.json', '{"version":1,')
    await at.open().post()
    expect(at.posts).toEqual([])
    expect(await at.open().posting()).toMatchObject([{ token: 'none', waiting: 1 }])

    at.useKeychain(keychain)
    await at.open().deleteRemovedTokens()

    expect(await held()).toBeNull()
  })

  test.each(['teams.json', 'removedTokens.json'])('goes at the next start where %s is damaged, as nothing says it is the new repo’s', async (file) => {
    await movedUndeleted()
    if (file === 'teams.json') at.write('removedTokens.json', '{"version":1,"teams":[]}')
    at.write(file, 'not json')
    expect(await at.open().disconnected()).toEqual(NOTHING)

    await at.open().setTeams([MOVED])

    expect(await at.open().posting()).toMatchObject([{ token: 'none' }])
    expect(await at.open().disconnected()).toEqual({ ...NOTHING, tokens: 1 })
    at.useKeychain(keychain)
    await at.open().deleteRemovedTokens()
    expect(await held()).toBeNull()
  })

  test('gives way to one saved for the new repo, which no later deletion takes', async () => {
    await movedUndeleted()
    await at.open().saveToken({ team: MOVED.id, token: NEW_PAT })

    at.useKeychain(keychain)
    await at.open().setTeams([MOVED])
    await at.open().deleteRemovedTokens()

    expect(await held()).toContain(NEW_PAT)
    expect(await at.open().posting()).toMatchObject([{ token: 'saved' }])
  })

  test('is still to delete once another moved team’s new token is saved', async () => {
    const [other, otherMoved] = ['acme/tools', 'acme/kit'].map((repo) => ({ ...GITHUB_TEAM, id: 'team-other', repo })) as [RecordingTeam, RecordingTeam]
    at.useKeychain(refusingToDelete(keychain))
    await at.open().setTeams([GITHUB_TEAM, other])
    for (const { id } of [GITHUB_TEAM, other]) await at.open().saveToken({ team: id, token: PAT })
    await at.open().setTeams([MOVED, otherMoved])

    await at.open().saveToken({ team: other.id, token: NEW_PAT })

    expect(await at.open().posting()).toMatchObject([{ token: 'none' }, { token: 'saved' }])
    expect(await at.open().disconnected()).toEqual({ ...NOTHING, tokens: 1 })
  })

  test('isn’t the new repo’s, though that repo is disconnected and connected again', async () => {
    const recording = at.open()
    await recording.setTeams([GITHUB_TEAM])
    await recording.saveToken({ team: GITHUB_TEAM.id, token: PAT })

    for (const teams of [[MOVED], [], [MOVED]]) await recording.setTeams(teams)

    expect(await recording.posting()).toMatchObject([{ team: MOVED, token: 'none' }])
  })

  test('isn’t the first repo’s where the team goes back to it, having had a token of its own there', async () => {
    const recording = at.open()
    await recording.setTeams([GITHUB_TEAM])
    await recording.saveToken({ team: GITHUB_TEAM.id, token: PAT })
    for (const teams of [[], [MOVED]]) await recording.setTeams(teams)
    await recording.saveToken({ team: MOVED.id, token: NEW_PAT })

    await recording.setTeams([GITHUB_TEAM])

    expect(await recording.posting()).toMatchObject([{ team: GITHUB_TEAM, token: 'none' }])
  })

  test.each([
    ['site', { site: 'other.atlassian.net' }],
    ['cloud id', { cloudId: 'cloud-2' }],
  ])('is deleted, not the new site’s, for a Jira team whose %s alone changes', async (_, change) => {
    await at.open().setTeams([JIRA_TEAM])
    await at.open().saveToken({ team: JIRA_TEAM.id, token: 'a-token', email: 'dev@acme.test' })

    await at.open().setTeams([{ ...JIRA_TEAM, ...change }])

    expect(await at.open().posting()).toMatchObject([{ token: 'none' }])
    await at.open().deleteRemovedTokens()
    expect(await keychain('forecaster-recording-token', JIRA_TEAM.id).getPassword()).toBeNull()
  })

  test('is still to delete where the new repo’s can’t be saved', async () => {
    await movedUndeleted()
    at.useKeychain((service, account) => ({
      ...refusingToDelete(keychain)(service, account),
      setPassword: () => Promise.reject(new Error('locked')),
    }))

    expect(await at.open().saveToken({ team: MOVED.id, token: NEW_PAT })).toMatchObject({ status: 'failed' })

    expect(await at.open().posting()).toMatchObject([{ token: 'none' }])
    expect(await at.open().disconnected()).toEqual({ ...NOTHING, tokens: 1 })
  })

  test.each([
    ['connected again to the same repo', [], GITHUB_TEAM],
    ['whose repo’s name changes only its case', [GITHUB_TEAM], { ...GITHUB_TEAM, repo: 'Acme/Shop' }],
  ])('is kept for a team %s', async (_, between, after) => {
    at.useKeychain(refusingToDelete(keychain))
    const recording = at.open()
    await recording.setTeams([GITHUB_TEAM])
    await recording.saveToken({ team: GITHUB_TEAM.id, token: PAT })
    await recording.setTeams(between)
    await recording.deleteRemovedTokens()

    await recording.setTeams([after])
    at.useKeychain(keychain)
    await at.open().deleteRemovedTokens()

    expect(await at.open().posting()).toMatchObject([{ token: 'saved' }])
  })

  test('is kept for a Jira team whose projects alone change', async () => {
    await at.open().setTeams([JIRA_TEAM])
    await at.open().saveToken({ team: JIRA_TEAM.id, token: 'a-token', email: 'dev@acme.test' })

    const more = { ...JIRA_TEAM, projects: ['SHOP', 'PAY'] }
    await at.open().setTeams([more])
    await at.open().deleteRemovedTokens()

    expect(await at.open().posting()).toMatchObject([{ token: 'saved' }])
  })
})

describe('usage comments for a repo its team connects no longer', () => {
  test('aren’t the new repo’s waiting, nor is their last try its last try, but are listed apart', async () => {
    await commentWaiting()
    expect(await at.open().posting()).toMatchObject([{ waiting: 1, lastTry: { outcome: 'tokenRefused' } }])

    await at.open().setTeams([MOVED])

    expect(await at.open().posting()).toEqual([{ team: MOVED, token: 'none', waiting: 0, refused: [] }])
    expect(await at.open().disconnected()).toEqual({ tokens: 1, comments: [{ runId: expect.any(String), ticket: 'acme/shop#214' }] })
  })

  test('keep their month until removed, then let it be pruned', async () => {
    await commentWaiting()
    await at.open().setTeams([MOVED])
    await at.open().deleteRemovedTokens()
    at.setNow('2028-06-20T09:00:00.000Z')
    const month = join(at.folder, 'usage', '2026-12.jsonl')
    await at.open().prune()
    expect(existsSync(month)).toBe(true)

    for (const { runId } of (await at.open().disconnected()).comments) await at.open().remove(runId)
    await at.open().prune()

    expect(await at.open().disconnected()).toEqual(NOTHING)
    expect(existsSync(month)).toBe(false)
  })
})
