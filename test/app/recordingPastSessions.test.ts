import { execFileSync } from 'node:child_process'
import { chmodSync, readdirSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { route } from '../../src/app/routes.js'
import { launchRecording, type RecordingTeam } from '../../src/app/recordingSwitch.js'
import { memoryKeychain } from '../../src/secrets/memorySecrets.js'
import { forecastingForTest } from '../forecast/forecastingForTest.js'
import { assistantLine } from '../recording/recordingForTest.js'
import { byRole, render, text } from './dom.js'
import { ON_WINDOWS, PLATFORM } from './recordingPlatform.js'

// The app's wiring of past sessions (spec #489, "Past sessions" and "The app"; #604): the Turn on recording dialog shows
// recording/'s count of the sessions Claude Code still keeps, confirming records them and cancelling nothing, and each
// launch with recording on, or the hook's Node gone, sweeps the sessions the hook missed. Claude Code's folder is `CLAUDE_CONFIG_DIR`'s where set,
// else `~/.claude`, for `settings.json` and `projects/` both. How the count is made is test/recording/'s.

const PAGE = '/agent-setups/recording-usage'
const NOW = '2026-12-20T09:00:00.000Z'

let dir = ''
let teams: RecordingTeam[] = []
beforeEach(() => {
  teams = [{ id: 'team-1', tracker: 'github', repo: 'acme/shop' }]
  dir = mkdtempSync(join(tmpdir(), 'forecaster-past-'))
  mkdirSync(join(dir, 'app'))
  writeFileSync(join(dir, 'app', 'sessionEndHook.js'), '// the hook')
  writeFileSync(join(dir, 'app', 'keyring.node'), 'the addon')
  mkdirSync(join(dir, 'repo'))
  execFileSync('git', ['init', '-q'], { cwd: join(dir, 'repo') })
  execFileSync('git', ['config', 'remote.origin.url', 'https://github.com/acme/shop.git'], { cwd: join(dir, 'repo') })
})
afterEach(() => rmSync(dir, { recursive: true, force: true }))

/** Claude Code's folder: `CLAUDE_CONFIG_DIR`'s, unless `moved` is false, then `~/.claude`. */
const claude = (moved = true) => (moved ? join(dir, 'claude') : join(dir, 'home', '.claude'))

/** A session in Claude Code's `projects/`, of one response on `branch` at `time`. */
function session(id: string, branch: string, time: string, moved = true): void {
  const folder = join(claude(moved), 'projects', '-home-dev-shop')
  mkdirSync(folder, { recursive: true })
  const line = assistantLine({ sessionId: id, cwd: join(dir, 'repo'), gitBranch: branch, timestamp: time, requestId: `req_${id}`, message: message(id) })
  writeFileSync(join(folder, `${id}.jsonl`), `${line}\n`)
}

const message = (id: string) => ({
  id: `msg_${id}`,
  type: 'message',
  role: 'assistant',
  model: 'claude-opus-5-5',
  usage: { input_tokens: 1, cache_creation_input_tokens: 0, cache_read_input_tokens: 0, output_tokens: 10 },
})

const S1 = '00000000-0000-4000-8000-000000000021'
const S2 = '00000000-0000-4000-8000-000000000022'
const S3 = '00000000-0000-4000-8000-000000000023'

/** The switch launched, with Claude Code's folder moved by `CLAUDE_CONFIG_DIR` unless `moved` is false; and the page's requests. */
async function launched(moved = true) {
  const recording = await launchRecording({
    dataFolder: join(dir, 'data'),
    env: moved ? { CLAUDE_CONFIG_DIR: claude() } : {},
    home: join(dir, 'home'),
    platform: PLATFORM,
    node: '/opt/node/bin/node',
    sources: { script: join(dir, 'app', 'sessionEndHook.js'), addon: join(dir, 'app', 'keyring.node') },
    teams: () => teams,
    keychain: memoryKeychain(),
    connectionToken: async () => undefined,
    clock: { now: () => NOW },
  })
  const team = await forecastingForTest({ costing: true })
  return {
    recording,
    get: async (path = PAGE) => {
      const reply = await route({ method: 'GET', path }, team, undefined, recording)
      if (reply.kind !== 'html') throw new Error(`no page: ${reply.kind}`)
      return render(reply.html)
    },
    post: (path: string) => route({ method: 'POST', path, form: new URLSearchParams() }, team, undefined, recording),
  }
}

function threeSessions(moved = true) {
  session(S1, '214-checkout', '2026-12-10T09:00:00.000Z', moved)
  session(S2, 'main', '2026-12-02T09:00:00.000Z', moved)
  session(S3, '215-cart', '2026-12-05T09:00:00.000Z', moved)
}

describe('the Turn on recording dialog', () => {
  test('counts the past sessions it will record: sessions and tickets, those with no ticket, back to the oldest', async () => {
    threeSessions()
    const { get } = await launched()

    const dialog = byRole(await get(`${PAGE}?dialog=turn-on`), 'dialog', { name: 'Turn on recording' })

    expect(text(dialog)).toContain(
      'Forecaster also records the past sessions Claude Code still keeps: 3 sessions: 2 on 2 tickets, 1 on no ticket, back to 2 Dec 2026.',
    )
  })

  test('counts tickets on the teams connected now, not only at launch', async () => {
    threeSessions()
    teams = []
    const { get, post } = await launched()
    teams = [{ id: 'team-1', tracker: 'github', repo: 'acme/shop' }]
    await post('/inputs/milestone')

    expect(text(byRole(await get(`${PAGE}?dialog=turn-on`), 'dialog'))).toContain('3 sessions: 2 on 2 tickets')
  })

  test('with no past sessions, it says there are none to record', async () => {
    const { get } = await launched()

    expect(text(byRole(await get(`${PAGE}?dialog=turn-on`), 'dialog'))).toContain('Claude Code has no past sessions to record.')
  })

  test('a ledger file newer than this app reads: the count says to update the app', async () => {
    threeSessions()
    const { get } = await launched()
    mkdirSync(join(dir, 'data', 'recording', 'ledger', 'usage'), { recursive: true })
    writeFileSync(join(dir, 'data', 'recording', 'ledger', 'usage', '2026-12.jsonl'), `${JSON.stringify({ 'forecaster.record.version': 2 })}\n`)

    expect(text(byRole(await get(`${PAGE}?dialog=turn-on`), 'dialog'))).toContain('was written by a newer version. Update Forecaster.')
  })

  test('a session’s cursor that can’t be read: the count says so', async () => {
    threeSessions()
    const { get } = await launched()
    mkdirSync(join(dir, 'data', 'recording', 'ledger', 'sessions'), { recursive: true })
    writeFileSync(join(dir, 'data', 'recording', 'ledger', 'sessions', `${S2}.json`), 'not JSON')

    expect(text(byRole(await get(`${PAGE}?dialog=turn-on`), 'dialog'))).toContain(`${S2}.json can’t be read.`)
  })

  test('one past session, on one ticket, is said in the singular', async () => {
    session(S1, '214-checkout', '2026-12-10T09:00:00.000Z')
    const { get } = await launched()

    expect(text(byRole(await get(`${PAGE}?dialog=turn-on`), 'dialog'))).toContain('1 session on 1 ticket, back to 10 Dec 2026.')
  })

  test('confirming records them; cancelling records nothing', async () => {
    threeSessions()
    const { get, post, recording } = await launched()
    const cancel = byRole(byRole(await get(`${PAGE}?dialog=turn-on`), 'dialog'), 'link', { name: 'Cancel' })
    await get(cancel.getAttribute('href') ?? '')

    expect(await recording.lines()).toEqual([])

    await post(`${PAGE}/turn-on`)

    expect((await recording.lines()).map((line) => line['forecaster.ticket']?.ref)).toEqual([undefined, '215', '214'])
  })
})

describe('the sweep at launch', () => {
  test('with recording on, records the sessions the hook missed, past their cursors', async () => {
    session(S1, '214-checkout', '2026-12-10T09:00:00.000Z')
    const first = await launched()
    await first.post(`${PAGE}/turn-on`)
    session(S2, 'main', '2026-12-02T09:00:00.000Z')

    const { recording } = await launched()

    expect(await recording.swept).toEqual({ status: 'swept', sessions: 1, written: 1 })
    expect((await recording.lines()).map((line) => line['gen_ai.conversation.id'])).toEqual([S1, S2])
  })

  /** Recording turned on with one session recorded, then one missed, with the entry changed in `settings.json` by `change`. */
  async function missed(change: (settings: string) => string) {
    session(S1, '214-checkout', '2026-12-10T09:00:00.000Z')
    const first = await launched()
    await first.post(`${PAGE}/turn-on`)
    session(S2, '215-cart', '2026-12-12T09:00:00.000Z')
    const file = join(claude(), 'settings.json')
    writeFileSync(file, change(readFileSync(file, 'utf8')))
  }
  /** A path as JSON text holds it: on Windows, each `\\` doubled. */
  const inJson = (path: string) => JSON.stringify(path).slice(1, -1)
  const nodeGone = (settings: string) => settings.replace('/opt/node/bin/node', inJson(join(dir, 'gone', 'node')))
  const ledger = () => join(dir, 'data', 'recording', 'ledger')

  test('with the hook’s Node gone, records and exports the missed sessions, once, and still says the hook is broken', async () => {
    await missed(nodeGone)

    const { recording, post } = await launched()

    expect(await recording.swept).toEqual({ status: 'swept', sessions: 1, written: 1 })
    await recording.posted
    expect(await recording.exported()).toHaveLength(2)
    expect(await recording.state()).toMatchObject({ kind: 'broken', why: 'nodeGone' })

    await post(`${PAGE}/turn-on`)
    expect(await recording.state()).toMatchObject({ kind: 'on' })
    expect((await recording.lines()).map((line) => line['gen_ai.conversation.id'])).toEqual([S1, S2])
  })

  test.each([
    ['its entry records into another folder', (settings: string) => nodeGone(settings).replace(inJson(ledger()), inJson(join(dir, 'another-ledger')))],
    ['its entry was removed', () => '{}'],
    ['the settings can’t be read', (settings: string) => `${nodeGone(settings)}{`],
  ])('with the hook’s Node gone, sweeps nothing where %s', async (_, change) => {
    await missed(change)

    const { recording } = await launched()

    expect(await recording.swept).toBeUndefined()
    expect((await recording.lines()).map((line) => line['gen_ai.conversation.id'])).toEqual([S1])
  })

  // chmod takes no read permission away on Windows, so the sweep there doesn't fail
  test.skipIf(ON_WINDOWS)('a sweep that fails leaves the sessions to the next launch, and the app starts', async () => {
    const first = await launched()
    await first.post(`${PAGE}/turn-on`)
    session(S1, '214-checkout', '2026-12-10T09:00:00.000Z')
    chmodSync(join(claude(), 'projects'), 0o000)

    try {
      const { recording } = await launched()
      expect(await recording.swept).toBeUndefined()
    } finally {
      chmodSync(join(claude(), 'projects'), 0o755)
    }
  })

  test('a ledger file newer than this app reads stops the launch’s sweep before it starts, recording nothing', async () => {
    const first = await launched()
    await first.post(`${PAGE}/turn-on`)
    session(S1, '214-checkout', '2026-12-10T09:00:00.000Z')
    const newer = join(dir, 'data', 'recording', 'ledger', 'usage', '2026-12.jsonl')
    mkdirSync(join(newer, '..'), { recursive: true })
    writeFileSync(newer, `${JSON.stringify({ 'forecaster.record.version': 2 })}\n`)

    const { recording } = await launched()

    expect(await recording.swept).toBeUndefined()
    expect(readdirSync(join(newer, '..'))).toEqual(['2026-12.jsonl'])
    expect(await recording.state()).toMatchObject({ newer })
  })

  test('with recording off, sweeps nothing', async () => {
    threeSessions()
    const { recording } = await launched()

    expect(await recording.swept).toBeUndefined()
    expect(existsSync(join(dir, 'data', 'recording', 'ledger', 'usage'))).toBe(false)
  })
})

test('without CLAUDE_CONFIG_DIR, settings.json and projects/ are both in ~/.claude', async () => {
  threeSessions(false)
  const { get, post, recording } = await launched(false)

  expect(text(byRole(await get(`${PAGE}?dialog=turn-on`), 'dialog'))).toContain('3 sessions: 2 on 2 tickets')
  await post(`${PAGE}/turn-on`)

  expect(existsSync(join(claude(false), 'settings.json'))).toBe(true)
  expect(await recording.lines()).toHaveLength(3)
})
