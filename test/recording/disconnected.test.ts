import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, test } from 'vitest'
import { memoryKeychain } from '../../src/secrets/memorySecrets.js'
import { assistantLine, GITHUB_TEAM, recordingForTest, refusingToDelete, SESSION } from './recordingForTest.ts'

// What a repo no longer connected leaves behind (spec #489, the outbox; ADR 0014): its recording token, until the
// keychain deletes it, and its usage comments waiting, which post to no other repo.
const at = recordingForTest()

const PAT = 'github_pat_11AAAAAAA0abcdefghijklmnopqrstuvwxyz'
const MOVED = { ...GITHUB_TEAM, repo: 'acme/other' }
const NOTHING = { tokens: 0, comments: [] }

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
    const keychain = memoryKeychain()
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
    expect(await keychain('forecaster-recording-token', GITHUB_TEAM.id).getPassword()).toBeNull()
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

describe('usage comments for a repo its team connects no longer', () => {
  test('aren’t the new repo’s waiting, nor is their last try its last try, but are listed apart', async () => {
    await commentWaiting()
    expect(await at.open().posting()).toMatchObject([{ waiting: 1, lastTry: { outcome: 'tokenRefused' } }])

    await at.open().setTeams([MOVED])

    expect(await at.open().posting()).toEqual([{ team: MOVED, token: 'saved', waiting: 0, refused: [] }])
    expect(await at.open().disconnected()).toEqual({ tokens: 0, comments: [{ runId: expect.any(String), ticket: 'acme/shop#214' }] })
  })

  test('keep their month until removed, then let it be pruned', async () => {
    await commentWaiting()
    await at.open().setTeams([MOVED])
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
