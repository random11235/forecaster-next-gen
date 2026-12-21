import { mkdirSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, test } from 'vitest'
import { assistantLine, GITHUB_TEAM, recordingForTest, SESSION } from './recordingForTest.ts'

// The folder's versions (spec #489, "What the folder holds"; #607): a ledger line or a file of a version newer than
// this reader knows stops it whole: the hook writes and posts nothing, leaving its session to a newer app's sweep. An
// older file is migrated, as the app does when it starts.
const at = recordingForTest()

const PAT = 'github_pat_11AAAAAAA0abcdefghijklmnopqrstuvwxyz'

/** A team connected to acme/shop with its token, and a comment of an earlier session still waiting, rate limited. */
async function aCommentWaiting() {
  at.remote('https://github.com/acme/shop.git')
  await at.open().setTeams([GITHUB_TEAM])
  await at.open().saveToken({ team: GITHUB_TEAM.id, token: PAT })
  at.answer(async () => new Response('{}', { status: 429, headers: { 'retry-after': '60' } }))
  await at.open().record(at.session(at.transcript('earlier', [assistantLine({ requestId: 'req_0' }).replace('"msg_1"', '"msg_0"')]), 'earlier'))
  at.answer(async () => new Response('{"id":1}', { status: 201 }))
}

/** Every file in the folder and its text, but the lock's. */
function snapshot(): Record<string, string> {
  const files: Record<string, string> = {}
  for (const name of readdirSync(at.folder, { recursive: true, withFileTypes: true })) {
    if (!name.isFile()) continue
    const path = join(name.parentPath, name.name).slice(at.folder.length + 1)
    files[path] = at.read(path)
  }
  return files
}

describe('a version newer than this reader knows', () => {
  test.each([
    ['a ledger line', 'usage/2026-11.jsonl', '{"forecaster.record.version":2}\n'],
    ['an export log’s line', 'usage/2026-11.exports.jsonl', '{"version":2,"runId":"r","ids":[]}\n'],
    ['teams.json', 'teams.json', '{"version":2}'],
    ['problems.json', 'problems.json', '{"version":3}'],
    ['retention.json', 'retention.json', '{"version":2,"months":24}'],
    ['a queued comment', 'queue/00000000-0000-4000-8000-00000000000f.json', '{"version":2}'],
    ['another session’s file', 'sessions/another.json', '{"version":2}'],
  ])('in %s: the hook writes and posts nothing', async (_, file, text) => {
    await aCommentWaiting()
    at.write(file, text)
    const posts = at.posts.length
    const before = snapshot()

    const recorded = await at.open().record(at.session(at.transcript(SESSION, [assistantLine()])))

    expect(recorded).toEqual({ status: 'stopped', why: 'newer', file: join(at.folder, file) })
    expect(at.posts).toHaveLength(posts)
    expect(snapshot()).toEqual(before)
    expect(await at.open().newer()).toBe(join(at.folder, file))
  })

  test('stops the app’s posting, its sweep and its count of past sessions too', async () => {
    await aCommentWaiting()
    at.write('teams.json', '{"version":2}')
    at.transcript('waiting', [assistantLine({ requestId: 'req_9' }).replace('"msg_1"', '"msg_9"')])
    const posts = at.posts.length
    const before = snapshot()
    const stopped = { status: 'stopped', why: 'newer', file: join(at.folder, 'teams.json') }

    expect(await at.open().post()).toEqual({ posted: 0, waiting: 0 })
    expect(await at.open().postAgain('any')).toEqual({ posted: 0, waiting: 0 })
    expect(await at.open().sweep({ projects: join(at.repo, '..', 'projects') })).toEqual(stopped)
    expect(await at.open().pastSessions({ projects: join(at.repo, '..', 'projects') })).toEqual(stopped)
    expect(at.posts).toHaveLength(posts)
    expect(snapshot()).toEqual(before)
  })

  test('stops migrating and pruning too', async () => {
    at.write('usage/2024-01.jsonl', '{"forecaster.record.version":2}\n')

    expect(await at.open().migrate()).toEqual({ status: 'stopped', why: 'newer', file: join(at.folder, 'usage/2024-01.jsonl') })
    expect(await at.open().prune()).toMatchObject({ status: 'stopped', why: 'newer' })
    expect(readdirSync(join(at.folder, 'usage'))).toEqual(['2024-01.jsonl'])
  })

  test('teams.json newer than this app knows isn’t written over', async () => {
    at.write('teams.json', '{"version":2}')

    await at.open().setTeams([GITHUB_TEAM])

    expect(at.read('teams.json')).toBe('{"version":2}')
  })

  test('none, where every file is of this version', async () => {
    await aCommentWaiting()

    expect(await at.open().newer()).toBeUndefined()
  })
})

describe('a version no reader knows', () => {
  test.each([
    ['given as text', '{"version":"2","teams":[]}'],
    ['below 1', '{"version":0,"teams":[]}'],
    ['in a file that isn’t an object', '[2]'],
  ])('%s: the file is unreadable, not newer, and stops the read', async (_, text) => {
    at.write('teams.json', text)

    expect(await at.open().record(at.session(at.transcript(SESSION, [assistantLine()])))).toEqual({
      status: 'stopped',
      why: 'unreadable',
      file: join(at.folder, 'teams.json'),
    })
    expect(await at.open().newer()).toBeUndefined()
  })
})

test('an unreadable file isn’t newer, but still stops the sweep and the count of past sessions', async () => {
  const project = join(at.repo, '..', 'projects', 'shop')
  mkdirSync(project)
  writeFileSync(join(project, `${SESSION}.jsonl`), `${assistantLine()}\n`)
  at.write('teams.json', '{"version":1}')
  const stopped = { status: 'stopped', why: 'unreadable', file: join(at.folder, 'teams.json') }

  expect(await at.open().sweep({ projects: join(at.repo, '..', 'projects') })).toEqual(stopped)
  expect(await at.open().pastSessions({ projects: join(at.repo, '..', 'projects') })).toEqual(stopped)
})

test('a queued comment that can’t be read isn’t newer', async () => {
  at.write('queue/00000000-0000-4000-8000-00000000000f.json', '{"version":1}')

  expect(await at.open().newer()).toBeUndefined()
})

describe('an older version', () => {
  test('problems.json of version 1 is read, and migrated to version 2 with every list', async () => {
    const note = { team: GITHUB_TEAM.id, poster: 'hook', at: '2026-12-19T09:00:00.000Z', why: 'locked' }
    at.write('problems.json', JSON.stringify({ version: 1, tokenUnread: [note] }))

    expect(await at.open().migrate()).toEqual({ status: 'migrated', files: [join(at.folder, 'problems.json')] })

    expect(JSON.parse(at.read('problems.json'))).toEqual({ version: 2, tokenUnread: [note], tries: [], refused: [] })
    expect(await at.open().migrate()).toEqual({ status: 'migrated', files: [] })
  })

  test('problems.json of version 2 missing a list is unreadable', async () => {
    at.write('problems.json', JSON.stringify({ version: 2, tokenUnread: [] }))

    expect(await at.open().migrate()).toEqual({ status: 'migrated', files: [] })
    expect(at.read('problems.json')).toBe(JSON.stringify({ version: 2, tokenUnread: [] }))
  })
})
