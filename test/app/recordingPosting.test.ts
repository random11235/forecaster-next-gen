import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { route } from '../../src/app/routes.js'
import { launchRecording, type RecordingTeam } from '../../src/app/recordingSwitch.js'
import { openRecording } from '../../src/recording/recording.js'
import { memoryKeychain } from '../../src/secrets/memorySecrets.js'
import { forecastingForTest } from '../forecast/forecastingForTest.js'
import { assistantLine } from '../recording/recordingForTest.js'
import { allByRole, byRole, hasRole, render, text } from './dom.js'

// The Recording usage page's posting line, and a refused usage comment's Post again and Remove (spec #489, ADR 0013,
// #606), through the routes, on a switch launched on a real temp folder, with a keychain in memory and a fake tracker:
// a session's line on acme/shop#214 in the ledger, its usage comment posted on the page's forms.

const PAGE = '/agent-setups/recording-usage'
const NOW = '2026-12-20T09:00:00.000Z'
const PAT = 'github_pat_11AAAAAAA0abcdefghijklmnopqrstuvwxyz'
const TEAM: RecordingTeam = { id: 'team-1', tracker: 'github', repo: 'acme/shop' }

let dir = ''
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'forecaster-posting-'))
  mkdirSync(join(dir, 'app'))
  writeFileSync(join(dir, 'app', 'sessionEndHook.js'), '// the hook')
  writeFileSync(join(dir, 'app', 'keyring.linux-x64-gnu.node'), 'the addon')
})
afterEach(() => rmSync(dir, { recursive: true, force: true }))

/** The page's requests, on a switch whose tracker answers each post with `answer`'s status, and what it was sent. */
async function launched({ tokenSaved = true, team = TEAM } = {}) {
  const keychain = memoryKeychain()
  const sent: { url: string; body: string }[] = []
  const tracker = { status: 201, message: '{}' }
  const recording = await launchRecording({
    dataFolder: join(dir, 'data'),
    env: { CLAUDE_CONFIG_DIR: join(dir, 'claude') },
    home: join(dir, 'home'),
    platform: 'linux',
    node: '/opt/node/bin/node',
    sources: { script: join(dir, 'app', 'sessionEndHook.js'), addon: join(dir, 'app', 'keyring.linux-x64-gnu.node') },
    teams: () => [team],
    keychain,
    connectionToken: async () => undefined,
    clock: { now: () => NOW },
    transport: async (url, init) => {
      sent.push({ url, body: (JSON.parse(String(init?.body)) as { body: string }).body })
      return new Response(tracker.message, { status: tracker.status })
    },
  })
  await recording.posted
  const forecasting = await forecastingForTest({ costing: true })
  const post = (path: string, form: Record<string, string> = {}) =>
    route({ method: 'POST', path: `${PAGE}/${path}`, form: new URLSearchParams(form) }, forecasting, undefined, recording)
  if (tokenSaved) await post('token', { team: team.id, token: team.tracker === 'github' ? PAT : 'ATATT3x', email: 'dev@acme.com' })
  return {
    recording,
    sent,
    tracker,
    post,
    get: (query = '') => route({ method: 'GET', path: `${PAGE}${query}` }, forecasting, undefined, recording),
    /** The run id a post carried. */
    runIdOf: (index: number) => /"runId": "([^"]+)"/.exec(sent[index]?.body ?? '')?.[1] ?? '',
  }
}

/** Records one response on acme/shop#214 into the switch's ledger, as the hook writes it, posting nothing. */
async function recordOn214(branch = '214-checkout', id = 'msg_1'): Promise<void> {
  const repo = join(dir, 'repo')
  mkdirSync(repo, { recursive: true })
  execFileSync('git', ['init', '-q'], { cwd: repo })
  execFileSync('git', ['config', 'remote.origin.url', 'https://github.com/acme/shop.git'], { cwd: repo })
  const transcript = join(dir, `${id}.jsonl`)
  const line = JSON.parse(assistantLine({ gitBranch: branch, requestId: `req_${id}` })) as { message: { id: string } }
  line.message.id = id
  writeFileSync(transcript, `${JSON.stringify(line)}\n`)
  await openRecording({ folder: join(dir, 'data', 'recording', 'ledger'), clock: { now: () => NOW }, keychain: memoryKeychain() }).record({
    transcript: { sessionId: '00000000-0000-4000-8000-000000000001', path: transcript, cwd: repo },
  })
}

/** A reply's Post to your tickets step. */
function postStep(reply: Awaited<ReturnType<typeof route>>) {
  if (reply.kind !== 'html') throw new Error(`no page: ${reply.kind}`)
  return byRole(render(reply.html), 'region', { name: 'Post to your tickets' })
}

describe('the posting line', () => {
  test.each([
    [201, 'Every ticket’s lines are posted. Last posted 2026-12-20 09:00 UTC.', false],
    [
      503,
      '1 usage comment is on this computer only: GitHub couldn’t be reached on 2026-12-20 09:00 UTC. They post when a session ends or this app starts.',
      true,
    ],
    [401, '1 usage comment is on this computer only: GitHub refused the recording token on 2026-12-20 09:00 UTC. Save a new token below to post them.', false],
    [429, '1 usage comment is on this computer only: GitHub was limiting requests on 2026-12-20 09:00 UTC.', true],
  ])('after Post now answered %s, says “%s”', async (status, said, postNow) => {
    const page = await launched()
    await recordOn214()
    page.tracker.status = status

    expect(await page.post('post-now')).toEqual({ kind: 'redirect', location: PAGE })

    const step = postStep(await page.get())
    expect(text(step)).toContain(said)
    expect(hasRole(step, 'button', { name: 'Post now' })).toBe(postNow)
    expect(hasRole(step, 'button', { name: 'Save' })).toBe(true)
  })

  test('usage comments waiting with no token saved say so; lines with no ticket never wait', async () => {
    const page = await launched({ tokenSaved: false })
    await recordOn214()
    await recordOn214('main', 'msg_2')

    await page.post('post-now')

    expect(text(postStep(await page.get()))).toContain('1 usage comment is waiting to post. Save a recording token below to post them.')
    expect(page.sent).toEqual([])
  })

  test('with a token saved and nothing yet to post, every ticket’s lines are posted', async () => {
    const page = await launched()

    expect(text(postStep(await page.get()))).toContain('Every ticket’s lines are posted.')
  })

  test('where the hook couldn’t read the token, the usage comments waiting offer Post now, for this app to post them', async () => {
    const page = await launched()
    await recordOn214()
    const note = { team: TEAM.id, poster: 'hook', at: NOW, why: 'locked' }
    writeFileSync(join(dir, 'data', 'recording', 'ledger', 'problems.json'), JSON.stringify({ version: 1, tokenUnread: [note], tries: [], refused: [] }))
    const step = postStep(await page.get())
    expect(text(step)).toContain('1 usage comment is waiting to post.')

    expect(hasRole(step, 'button', { name: 'Post now' })).toBe(true)
    await page.post('post-now')
    expect(text(postStep(await page.get()))).toContain('Every ticket’s lines are posted. Last posted 2026-12-20 09:00 UTC.')
  })
})

test('a Jira team’s usage comments name Jira when it can’t be reached', async () => {
  const jira: RecordingTeam = { id: 'team-jira', tracker: 'jira', site: 'acme.atlassian.net', cloudId: 'a1b2c3d4', projects: ['SHOP'] }
  const page = await launched({ team: jira })
  await recordOn214('SHOP-12-checkout')
  page.tracker.status = 503

  await page.post('post-now')

  expect(page.sent.map(({ url }) => url)).toEqual(['https://api.atlassian.com/ex/jira/a1b2c3d4/rest/api/2/issue/SHOP-12/comment'])
  expect(text(postStep(await page.get()))).toContain('1 usage comment is on this computer only: Jira couldn’t be reached on 2026-12-20 09:00 UTC.')
})

describe('a ticket refusing its usage comment', () => {
  async function refused() {
    const page = await launched()
    await recordOn214()
    page.tracker.status = 404
    page.tracker.message = '{"message":"Not Found"}'
    await page.post('post-now')
    return page
  }

  test('is named with the tracker’s answer, and Post again retries the same usage comment', async () => {
    const page = await refused()
    const alert = byRole(postStep(await page.get()), 'alert', { name: 'Usage comments refused' })
    expect(text(alert)).toContain('1 usage comment can’t be posted: acme/shop#214 answered 404: Not Found')
    expect(hasRole(alert, 'link', { name: 'Remove' })).toBe(true)
    expect(text(postStep(await page.get()))).not.toContain('Every ticket’s lines are posted')
    page.tracker.status = 201

    await page.post('post-again', { runId: page.runIdOf(0) })

    expect(page.sent.map(({ url }) => url)).toEqual(Array(2).fill('https://api.github.com/repos/acme/shop/issues/214/comments'))
    expect(page.runIdOf(1)).toBe(page.runIdOf(0))
    expect(text(postStep(await page.get()))).toContain('Every ticket’s lines are posted.')
  })

  test('a refusal with no message from the tracker gives its status alone', async () => {
    const page = await launched()
    await recordOn214()
    page.tracker.status = 410
    page.tracker.message = ''

    await page.post('post-now')

    const alert = byRole(postStep(await page.get()), 'alert', { name: 'Usage comments refused' })
    expect(text(alert)).toContain('acme/shop#214 answered 410 Post again')
  })

  test('two refused are listed together, each with its own Post again and Remove', async () => {
    const page = await refused()
    await recordOn214('215-cart', 'msg_2')

    await page.post('post-now')

    const alert = byRole(postStep(await page.get()), 'alert', { name: 'Usage comments refused' })
    expect(text(alert)).toContain('2 usage comments can’t be posted:')
    expect(text(alert)).toContain('acme/shop#215 answered 404: Not Found')
    expect(allByRole(alert, 'button', { name: 'Post again' })).toHaveLength(2)
  })

  test('Remove asks first, changing nothing; then removes it from the queue, and its lines still count', async () => {
    const page = await refused()
    const runId = page.runIdOf(0)

    const asked = await page.get(`?remove=${encodeURIComponent(runId)}`)
    if (asked.kind !== 'html') throw new Error('no page')
    const dialog = byRole(render(asked.html), 'dialog', { name: 'Remove the usage comment for acme/shop#214?' })
    expect(text(dialog)).toContain('Its lines stay in this computer’s ledger, and still count on this computer.')
    expect(hasRole(dialog, 'button', { name: 'Remove' })).toBe(true)
    expect(hasRole(postStep(await page.get()), 'alert', { name: 'Usage comments refused' })).toBe(true)

    const unknown = await page.get('?remove=unknown')
    expect(unknown.kind === 'html' && hasRole(render(unknown.html), 'dialog')).toBe(false)

    expect(await page.post('remove', { runId })).toEqual({ kind: 'redirect', location: PAGE })

    expect(hasRole(postStep(await page.get()), 'alert', { name: 'Usage comments refused' })).toBe(false)
    expect(await page.recording.lines()).toHaveLength(1)
    expect(await page.recording.exported()).toEqual([runId])
    await page.post('post-now')
    expect(page.sent).toHaveLength(1)
  })
})
