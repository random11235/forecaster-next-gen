import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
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
import { PLATFORM } from './recordingPlatform.js'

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
async function launched({ tokenSaved = true } = {}) {
  const keychain = memoryKeychain()
  const sent: { url: string; body: string }[] = []
  const tracker = { status: 201, message: '{}' }
  let teams: RecordingTeam[] = [TEAM]
  const recording = await launchRecording({
    dataFolder: join(dir, 'data'),
    env: { CLAUDE_CONFIG_DIR: join(dir, 'claude') },
    home: join(dir, 'home'),
    platform: PLATFORM,
    node: process.execPath,
    sources: { script: join(dir, 'app', 'sessionEndHook.js'), addon: join(dir, 'app', 'keyring.linux-x64-gnu.node') },
    teams: () => teams,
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
  await post('turn-on')
  if (tokenSaved) await post('token', { team: TEAM.id, token: PAT })
  return {
    recording,
    sent,
    tracker,
    post,
    get: (query = '') => route({ method: 'GET', path: `${PAGE}${query}` }, forecasting, undefined, recording),
    /** Connects the team to `repo` in its place. */
    async connect(repo: string) {
      teams = [{ id: TEAM.id, tracker: 'github', repo }]
      await recording.teamsChanged()
    },
    /** The run id a post carried. */
    runIdOf: (index: number) => /"runId": "([^"]+)"/.exec(sent[index]?.body ?? '')?.[1] ?? '',
  }
}

type Launched = Awaited<ReturnType<typeof launched>>

/** Claude Code's settings turning every hook off, the rest as they were. */
function hooksOff(): void {
  const settings = join(dir, 'claude', 'settings.json')
  writeFileSync(settings, JSON.stringify({ ...(JSON.parse(readFileSync(settings, 'utf8')) as object), disableAllHooks: true }))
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

/** The name of the box listing what waits for a repo no longer connected. */
const LEFT = 'Usage comments for repos no longer connected'

/** A reply's Post to your tickets step. */
function postStep(reply: Awaited<ReturnType<typeof route>>) {
  if (reply.kind !== 'html') throw new Error(`no page: ${reply.kind}`)
  return byRole(render(reply.html), 'region', { name: 'Post to your tickets' })
}

describe('the posting line', () => {
  test.each([
    [201, 'Every ticket’s usage is posted. Last posted 20 Dec 2026, 09:00 UTC.', false],
    [
      503,
      '1 usage comment is on this computer only, because GitHub couldn’t be reached on 20 Dec 2026, 09:00 UTC. Forecaster tries again when a session ends or when it starts.',
      true,
    ],
    [
      401,
      '1 usage comment is on this computer only, because GitHub refused the recording token on 20 Dec 2026, 09:00 UTC. Save a new token below to start posting again.',
      false,
    ],
    [429, '1 usage comment is on this computer only, because GitHub was limiting requests on 20 Dec 2026, 09:00 UTC.', true],
  ])('after Post now answered %s, says “%s”', async (status, said, postNow) => {
    const page = await launched()
    await recordOn214()
    page.tracker.status = status

    expect(await page.post('post-now')).toEqual({ kind: 'redirect', location: `${PAGE}?focus=posting` })

    const step = postStep(await page.get())
    expect(text(step)).toContain(said)
    expect(hasRole(step, 'button', { name: 'Post now' })).toBe(postNow)
    // the field for a new token: at hand where GitHub refused this one, else closed
    expect(hasRole(step, 'button', { name: 'Save' })).toBe(status === 401)
  })

  test.each([
    ['recording is off', (page: Launched) => page.post('stop')],
    ['every hook is off', async () => hooksOff()],
  ])('once %s, posting is tried again only when Forecaster starts', async (_, off) => {
    const page = await launched()
    await recordOn214()
    page.tracker.status = 503
    await page.post('post-now')

    await off(page)

    expect(text(postStep(await page.get()))).toContain('on 20 Dec 2026, 09:00 UTC. Forecaster tries again each time it starts.')
  })

  test('usage comments waiting beside a saved token offer Post now, though nothing went wrong', async () => {
    const page = await launched()
    await recordOn214()

    const step = postStep(await page.get())

    expect(text(step)).toContain('1 usage comment is waiting to post.')
    expect(hasRole(step, 'button', { name: 'Post now' })).toBe(true)
  })

  test('usage comments waiting with no token saved say so; lines with no ticket never wait', async () => {
    const page = await launched({ tokenSaved: false })
    await recordOn214()
    await recordOn214('main', 'msg_2')

    await page.post('post-now')

    expect(text(postStep(await page.get()))).toContain('1 usage comment is waiting to post. Save a recording token below to start posting.')
    expect(page.sent).toEqual([])
  })

  test('with a token saved and nothing posted yet, never says every ticket’s usage is posted', async () => {
    const page = await launched()

    expect(text(postStep(await page.get()))).toContain('A recording token for acme/shop is saved.')
    expect(text(postStep(await page.get()))).not.toContain('Every ticket’s usage is posted')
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
    expect(text(postStep(await page.get()))).toContain('Every ticket’s usage is posted. Last posted 20 Dec 2026, 09:00 UTC.')
  })
})

test.each([
  ['', undefined, ' The usage waiting to post is kept on this computer. Forecaster tries to post it each time it starts.'],
  [', but not once GitHub has refused the token, as then it isn’t', { outcome: 'tokenRefused', status: 401 }, ''],
])('usage waiting since the hook couldn’t read the token is said to be tried at each start%s', async (_, tried, ending) => {
  const { get } = await launched()
  await recordOn214()
  const at = { team: TEAM.id, poster: 'hook', at: NOW }
  const problems = { version: 1, tokenUnread: [{ ...at, why: 'The keychain is locked.' }], tries: tried ? [{ ...at, ...tried }] : [], refused: [] }
  writeFileSync(join(dir, 'data', 'recording', 'ledger', 'problems.json'), JSON.stringify(problems))

  const alerts = allByRole(postStep(await get()), 'alert').map(text)
  expect(alerts.at(-1)).toBe(
    `The hook couldn’t read the recording token from this computer’s keychain on 20 Dec 2026, 09:00 UTC. The keychain is locked.${ending}`,
  )
})

test('usage comments for a repo no longer connected are listed apart, each with a Remove that asks first', async () => {
  const page = await launched()
  await recordOn214()
  page.tracker.status = 401
  await page.post('post-now')
  const runId = page.runIdOf(0)
  expect(hasRole(postStep(await page.get()), 'alert', { name: LEFT })).toBe(false)

  await page.connect('acme/other')

  const step = postStep(await page.get())
  expect(text(step)).not.toContain('on this computer only')
  expect(text(byRole(step, 'alert', { name: LEFT }))).toContain('acme/shop#214')
  const asks = byRole(byRole(step, 'alert', { name: LEFT }), 'link', { name: 'Remove' }).getAttribute('href') ?? ''
  const asked = await page.get(asks.slice(PAGE.length))
  expect(asked.kind === 'html' && hasRole(render(asked.html), 'dialog', { name: 'Remove the usage comment for acme/shop#214?' })).toBe(true)

  await page.post('remove', { runId })
  expect(hasRole(postStep(await page.get()), 'alert', { name: LEFT })).toBe(false)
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
    expect(text(alert)).toContain('1 usage comment can’t be posted: acme/shop#214 answered 404 on 20 Dec 2026, 09:00 UTC: Not Found')
    expect(hasRole(alert, 'link', { name: 'Remove' })).toBe(true)
    expect(text(postStep(await page.get()))).not.toContain('Every ticket’s usage is posted')
    page.tracker.status = 201

    await page.post('post-again', { runId: page.runIdOf(0) })

    expect(page.sent.map(({ url }) => url)).toEqual(Array(2).fill('https://api.github.com/repos/acme/shop/issues/214/comments'))
    expect(page.runIdOf(1)).toBe(page.runIdOf(0))
    expect(text(postStep(await page.get()))).toContain('Every ticket’s usage is posted.')
  })

  test.each([
    [401, 'GitHub refused the recording token on 20 Dec 2026, 09:00 UTC. Save a new token below to start posting again.', true],
    [503, 'GitHub couldn’t be reached on 20 Dec 2026, 09:00 UTC. Try again later.', false],
    [429, 'GitHub was limiting requests on 20 Dec 2026, 09:00 UTC. Try again later.', false],
  ])('Post again answered %s says so: “%s”', async (status, said, asksForToken) => {
    const page = await refused()
    page.tracker.status = status

    await page.post('post-again', { runId: page.runIdOf(0) })

    const step = postStep(await page.get())
    expect(allByRole(step, 'alert').map(text)).toContain(said)
    expect(hasRole(step, 'button', { name: 'Save' })).toBe(asksForToken)
    expect(hasRole(step, 'alert', { name: 'Usage comments refused' })).toBe(true)
  })

  test('a refusal with no message from the tracker gives its status alone', async () => {
    const page = await launched()
    await recordOn214()
    page.tracker.status = 410
    page.tracker.message = ''

    await page.post('post-now')

    const alert = byRole(postStep(await page.get()), 'alert', { name: 'Usage comments refused' })
    expect(text(alert)).toContain('acme/shop#214 answered 410 on 20 Dec 2026, 09:00 UTC Post again')
  })

  test('two refused are listed together, each with its own Post again and Remove', async () => {
    const page = await refused()
    await recordOn214('215-cart', 'msg_2')

    await page.post('post-now')

    const alert = byRole(postStep(await page.get()), 'alert', { name: 'Usage comments refused' })
    expect(text(alert)).toContain('2 usage comments can’t be posted:')
    expect(text(alert)).toContain('acme/shop#215 answered 404 on 20 Dec 2026, 09:00 UTC: Not Found')
    expect(allByRole(alert, 'button', { name: 'Post again' })).toHaveLength(2)
  })

  test('Remove asks first, changing nothing; then removes it from the queue, and its lines still count', async () => {
    const page = await refused()
    const runId = page.runIdOf(0)

    const asked = await page.get(`?remove=${encodeURIComponent(runId)}`)
    if (asked.kind !== 'html') throw new Error('no page')
    const dialog = byRole(render(asked.html), 'dialog', { name: 'Remove the usage comment for acme/shop#214?' })
    expect(text(dialog)).toContain('The usage stays in this computer’s ledger and still counts here.')
    expect(hasRole(dialog, 'button', { name: 'Remove' })).toBe(true)
    expect(hasRole(postStep(await page.get()), 'alert', { name: 'Usage comments refused' })).toBe(true)

    const unknown = await page.get('?remove=unknown')
    expect(unknown.kind === 'html' && hasRole(render(unknown.html), 'dialog')).toBe(false)

    expect(await page.post('remove', { runId })).toEqual({ kind: 'redirect', location: `${PAGE}?focus=posting` })

    expect(hasRole(postStep(await page.get()), 'alert', { name: 'Usage comments refused' })).toBe(false)
    expect(await page.recording.lines()).toHaveLength(1)
    expect(await page.recording.exported()).toEqual([runId])
    await page.post('post-now')
    expect(page.sent).toHaveLength(1)
  })
})
