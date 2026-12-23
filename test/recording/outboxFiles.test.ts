import { createHash } from 'node:crypto'
import { readdirSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, test } from 'vitest'
import { answering, commentOf, GITHUB_TEAM, line, NOW, PAT, recordingForTest } from './recordingForTest.ts'

// The files posting reads, copied, damaged or newer (spec #489, ADR 0013): a line counts once however many files hold
// it, a damaged export-log line exports nothing, a damaged comment is never posted, and a file newer than this app
// knows stops its posting, even one written while it waited for its turn at the folder.
const at = recordingForTest()

/** The ledger's id of the response `line('1')` writes. */
const LEDGER_ID = `claudeCode:${createHash('sha256').update('msg_1').digest('hex')}`

async function connected() {
  at.remote('https://github.com/acme/shop.git')
  await at.open().setTeams([GITHUB_TEAM])
  await at.open().saveToken({ team: GITHUB_TEAM.id, token: PAT })
}

const end = () => at.open().record(at.session(at.transcript('one', [line('1')])))

/** A usage comment waiting, the tracker having not answered, then answering; its run id. */
async function commentWaiting() {
  await connected()
  at.answer(answering(503))
  await end()
  return commentOf(at.posts[0]).runId
}

test('a line held twice, in a copy of its month’s file, counts once in its usage comment', async () => {
  await at.open().setTeams([GITHUB_TEAM])
  at.remote('https://github.com/acme/shop.git')
  await end()
  at.write('usage/2026-11.jsonl', at.read('usage/2026-12.jsonl'))
  // as if never exported: the comment queued goes, its lines queued afresh
  at.write('usage/2026-12.exports.jsonl', '')
  await at.open().saveToken({ team: GITHUB_TEAM.id, token: PAT })

  await at.open().post()

  expect(at.posts.map((post) => commentOf(post).models[0]?.tokens.output)).toEqual([50])
})

test.each([
  ['of version 0', { version: 0, runId: 'r', ids: [LEDGER_ID] }],
  ['with a field more', { version: 1, runId: 'r', ids: [LEDGER_ID], more: 1 }],
  ['whose run id isn’t text', { version: 1, runId: 7, ids: [LEDGER_ID] }],
  ['whose ids aren’t all text', { version: 1, runId: 'r', ids: [LEDGER_ID, 2] }],
])('an export-log line %s exports nothing: the response it names still posts', async (_, logged) => {
  await connected()
  at.write('usage/2026-12.exports.jsonl', `${JSON.stringify(logged)}\n`)

  await end()

  expect(at.posts).toHaveLength(1)
})

test.each([
  ['whose ticket isn’t one', { ticket: { tracker: 'github', project: 'acme/shop', ref: 'two' } }],
  ['queued at no time', { queuedAt: 'yesterday' }],
  ['whose text doesn’t hold its run id', { comment: 'another comment' }],
])('a queued usage comment %s is never posted', async (_, damage) => {
  await commentWaiting()
  const [name] = readdirSync(join(at.folder, 'queue'))
  const file = `queue/${name}`
  at.write(file, JSON.stringify({ ...(JSON.parse(at.read(file)) as object), ...damage }))

  expect(await at.open().post()).toEqual({ posted: 0, waiting: 0 })
  expect(at.posts).toHaveLength(1)
})

describe('a file newer than this app', () => {
  test('stops posting and Post again, whichever file it is', async () => {
    const runId = await commentWaiting()
    at.write('problems.json', '{"version":2}')

    expect(await at.open().post()).toEqual({ posted: 0, waiting: 0 })
    expect(await at.open().postAgain(runId)).toEqual({ posted: 0, waiting: 0 })
    expect(at.posts).toHaveLength(1)
  })

  test('stops posting where a newer app writes the ledger while this one waits for its turn', async () => {
    await commentWaiting()
    at.write('lock', JSON.stringify({ takenAt: NOW }))
    const posting = at.open().post()
    setTimeout(() => {
      at.write('usage/2027-01.jsonl', '{"forecaster.record.version":2}\n')
      rmSync(join(at.folder, 'lock'))
    }, 200)

    expect(await posting).toEqual({ posted: 0, waiting: 0 })
    expect(at.posts).toHaveLength(1)
  })
})
