import { describe, expect, test } from 'vitest'
import type { RecordingTeam } from '../../src/recording/recording.js'
import { memoryKeychain } from '../../src/secrets/memorySecrets.js'
import { answering, commentOf, GITHUB_TEAM, line, PAT, recordingForTest } from './recordingForTest.ts'

// Posting where more than one team is connected, or more than one usage comment waits (spec #489, ADR 0013): each
// comment goes to its own ticket with its own team's recording token, and what is noted, posted or removed for one
// leaves the others as they were.
const at = recordingForTest()

const CLOUD = 'a1b2c3d4-0000-4000-8000-000000000001'
const JIRA = { id: 'team-jira', tracker: 'jira', site: 'acme.atlassian.net', cloudId: CLOUD, projects: ['SHOP'] } satisfies RecordingTeam
const JIRA_TOKEN = { team: JIRA.id, token: 'ATATT3x', email: 'dev@acme.com' }
const ON_GITHUB = 'https://api.github.com/repos/acme/shop/issues/214/comments'
const ON_JIRA = `https://api.atlassian.com/ex/jira/${CLOUD}/rest/api/2/issue/SHOP-123/comment`
const OTHER_SESSION = '00000000-0000-4000-8000-000000000002'

/** The Jira team, then the GitHub team, connected, each with its token, and the session's checkout of acme/shop. */
async function bothConnected() {
  at.remote('https://github.com/acme/shop.git')
  await at.open().setTeams([JIRA, GITHUB_TEAM])
  await at.open().saveToken(JIRA_TOKEN)
  await at.open().saveToken({ team: GITHUB_TEAM.id, token: PAT })
}

/** Ends a session with one response on each of `branches`. */
const endOn = (branches: readonly string[], session?: string) =>
  at.open().record(
    at.session(
      at.transcript(
        session ?? 'one',
        branches.map((branch) => line(branch, { branch })),
      ),
      session,
    ),
  )

/** Answers each post with the status `statuses` gives its URL. */
const answerBy = (statuses: Record<string, number>) => at.answer(async (url) => new Response('{}', { status: statuses[url] ?? 201 }))

const urls = () => at.posts.map(({ url }) => url)

describe('with a Jira team and a GitHub team connected', () => {
  test('each team’s usage comment posts to its own ticket, with its own team’s token', async () => {
    await bothConnected()

    await endOn(['214-checkout', 'SHOP-123-pay'])

    expect(new Map(at.posts.map(({ url, authorization }) => [url, authorization]))).toEqual(
      new Map([
        [ON_GITHUB, `Bearer ${PAT}`],
        [ON_JIRA, `Basic ${btoa('dev@acme.com:ATATT3x')}`],
      ]),
    )
    expect(at.posts).toHaveLength(2)
  })

  test('a new token for one team posts that team’s usage comments alone, the other’s refused token still stopped', async () => {
    await bothConnected()
    at.answer(answering(401, 401))
    await endOn(['214-checkout', 'SHOP-123-pay'])

    await at.open().saveToken({ team: GITHUB_TEAM.id, token: `${PAT}2` })

    expect(await at.open().post()).toEqual({ posted: 1, waiting: 1 })
    expect(urls().slice(2)).toEqual([ON_GITHUB])
  })

  test('one team’s post going through leaves the other’s refused token stopped', async () => {
    await bothConnected()
    at.answer(answering(503, 503))
    await endOn(['214-checkout', 'SHOP-123-pay'])
    answerBy({ [ON_GITHUB]: 401, [ON_JIRA]: 503 })
    await at.open().post()
    answerBy({})

    expect(await at.open().post()).toEqual({ posted: 1, waiting: 1 })
    expect(await at.open().post()).toEqual({ posted: 0, waiting: 1 })
    expect(urls().slice(4)).toEqual([ON_JIRA])
  })
})

test('a refused token stays stopped after a try that couldn’t read it from the keychain', async () => {
  const keychain = memoryKeychain()
  at.useKeychain(keychain)
  await bothConnected()
  at.answer(answering(401))
  await endOn(['214-checkout'])
  at.useKeychain((service, account) => ({ ...keychain(service, account), getPassword: () => Promise.reject(new Error('locked')) }))
  await at.open().postAgain(commentOf(at.posts[0]).runId)
  at.useKeychain(keychain)

  expect(await at.open().post()).toEqual({ posted: 0, waiting: 1 })
  expect(at.posts).toHaveLength(1)
})

describe('with two usage comments waiting', () => {
  test('Post again posts the one chosen alone', async () => {
    await bothConnected()
    at.answer(answering(404, 404))
    await endOn(['214-checkout', '215-cart'])
    const { runId } = commentOf(at.posts[1])

    expect(await at.open().postAgain(runId)).toEqual({ posted: 1, waiting: 1 })
    expect(at.posts.slice(2).map((post) => commentOf(post).runId)).toEqual([runId])
  })

  test('Remove takes out the one chosen, and the one before it still posts', async () => {
    await bothConnected()
    at.answer(answering(503))
    await endOn(['214-checkout'])
    at.setNow('2026-12-20T09:01:00.000Z')
    at.answer(answering(503, 503))
    await endOn(['215-cart'], OTHER_SESSION)
    const chosen = at.posts.find(({ url }) => url.includes('/215/'))

    expect(await at.open().remove(commentOf(chosen).runId)).toBe(true)

    expect(await at.open().post()).toEqual({ posted: 1, waiting: 0 })
    expect(urls().at(-1)).toBe(ON_GITHUB)
  })

  test('one ticket’s refusal leaves the other’s noted, so neither is posted again unasked', async () => {
    await bothConnected()
    at.answer(async () => new Response('{}', { status: 404 }))
    await endOn(['214-checkout'])
    await endOn(['215-cart'], OTHER_SESSION)

    expect(await at.open().post()).toEqual({ posted: 0, waiting: 2 })

    expect(at.posts).toHaveLength(2)
    const github = (await at.open().posting()).find(({ team }) => team.id === GITHUB_TEAM.id)
    expect(github?.refused.map(({ ticket }) => ticket).sort()).toEqual(['acme/shop#214', 'acme/shop#215'])
  })
})

test.each([
  ['another site with a project of that key', { site: 'other.atlassian.net' }],
  ['other projects of its site alone', { projects: ['PAY'] }],
])('a Jira team that now connects %s posts none of its old usage comments there', async (_, change) => {
  await at.open().setTeams([JIRA])
  await at.open().saveToken(JIRA_TOKEN)
  at.answer(answering(503))
  await endOn(['SHOP-123-pay'])
  await at.open().setTeams([{ ...JIRA, ...change }])
  await at.open().saveToken(JIRA_TOKEN)

  expect(await at.open().post()).toEqual({ posted: 0, waiting: 1 })
  expect(at.posts).toHaveLength(1)
})
