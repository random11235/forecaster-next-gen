import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { route } from '../../src/app/routes.js'
import { githubTeams, keyringAddon, launchRecording, type RecordingSwitch } from '../../src/app/recordingSwitch.js'
import { openSqliteStorage } from '../../src/storage/sqliteStorage.js'
import { openRecording } from '../../src/recording/recording.js'
import { memoryKeychain } from '../../src/secrets/memorySecrets.js'
import { forecastingForTest } from '../forecast/forecastingForTest.js'
import { assistantLine } from '../recording/recordingForTest.js'
import { byRole, hasRole, render, text } from './dom.js'

// Turning recording on and off from the Recording usage page (spec #489, #603), through the routes, on a switch
// launched on a real temp folder: Claude Code's folder, by `CLAUDE_CONFIG_DIR`, holding a `settings.json` each case
// writes; the app's data folder; and its copies of the hook's script and addon.

const PAGE = '/agent-setups/recording-usage'
const NODE = '/opt/node/bin/node'
const NOW = '2026-12-20T09:00:00.000Z'

let dir = ''
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'forecaster-switch-'))
  mkdirSync(join(dir, 'claude'))
  mkdirSync(join(dir, 'app'))
  writeFileSync(join(dir, 'app', 'sessionEndHook.js'), '// the hook')
  writeFileSync(join(dir, 'app', 'keyring.linux-x64-gnu.node'), 'the addon')
})
afterEach(() => rmSync(dir, { recursive: true, force: true }))

const settingsPath = () => join(dir, 'claude', 'settings.json')
const settings = () => readFileSync(settingsPath(), 'utf8')
const script = () => join(dir, 'data', 'recording', 'hook', 'sessionEndHook.mjs')
const folder = () => join(dir, 'data', 'recording', 'ledger')

/** The switch, launched at `dir`; and the page's requests, answered with it. */
async function launched(written?: string) {
  if (written !== undefined) writeFileSync(settingsPath(), written)
  const recording = await launch()
  const team = await forecastingForTest({ costing: true })
  return {
    recording,
    get: (path = PAGE) => route({ method: 'GET', path }, team, undefined, recording),
    post: (path: string) => route({ method: 'POST', path, form: new URLSearchParams() }, team, undefined, recording),
  }
}

function launch(platform: NodeJS.Platform = 'linux'): Promise<RecordingSwitch> {
  return launchRecording({
    dataFolder: join(dir, 'data'),
    env: { CLAUDE_CONFIG_DIR: join(dir, 'claude') },
    home: join(dir, 'home'),
    platform,
    node: NODE,
    sources: { script: join(dir, 'app', 'sessionEndHook.js'), addon: join(dir, 'app', 'keyring.linux-x64-gnu.node') },
    teams: () => [{ id: 'team-1', tracker: 'github', repo: 'acme/shop' }],
    keychain: memoryKeychain(),
    connectionToken: async () => undefined,
    clock: { now: () => NOW },
  })
}

/** A reply's page. */
function shown(reply: Awaited<ReturnType<typeof route>>) {
  if (reply.kind !== 'html') throw new Error(`no page: ${reply.kind}`)
  return render(reply.html)
}

/** Settings with a theme and another team's `SessionEnd` and `Stop` hooks, as a developer's might be. */
const THEIRS = `${JSON.stringify(
  {
    theme: 'dark',
    hooks: {
      SessionEnd: [{ hooks: [{ type: 'command', command: 'echo bye' }] }],
      Stop: [{ hooks: [{ type: 'command', command: 'echo stop' }] }],
    },
    model: 'opus',
  },
  null,
  2,
)}\n`

const ours = () => ({ hooks: [{ type: 'command', command: `"${NODE}" "${script()}" "${folder()}"`, timeout: 10 }] })

describe('Off', () => {
  test('Turn on recording is a link: a GET opens the dialog, and changes nothing', async () => {
    const { get } = await launched(THEIRS)
    const link = byRole(shown(await get()), 'link', { name: 'Turn on recording' })

    const dialog = byRole(shown(await get(link.getAttribute('href') ?? '')), 'dialog', { name: 'Turn on recording' })

    expect(hasRole(dialog, 'button', { name: 'Turn on recording' })).toBe(true)
    expect(byRole(dialog, 'link', { name: 'Cancel' }).getAttribute('href')).toBe(PAGE)
    expect(settings()).toBe(THEIRS)
  })

  test('the dialog previews the exact entry: absolute Node, script and folder, and "timeout": 10', async () => {
    const { get } = await launched()
    const dialog = byRole(shown(await get(`${PAGE}?dialog=turn-on`)), 'dialog')

    expect(JSON.parse(byRole(dialog, 'figure', { name: 'The lines added' }).textContent)).toEqual(ours())
    expect(text(dialog)).toContain(settingsPath())
  })

  test('the page posts to turn on; a GET there turns nothing on', async () => {
    const { get } = await launched(THEIRS)

    expect(await get(`${PAGE}/turn-on`)).toEqual({ kind: 'notFound' })
    expect(settings()).toBe(THEIRS)
  })
})

describe('turning on', () => {
  test('valid settings: backed up, then the entry added beside their hooks, the rest kept', async () => {
    const { post } = await launched(THEIRS)

    expect(await post(`${PAGE}/turn-on`)).toEqual({ kind: 'redirect', location: PAGE })
    expect(readFileSync(`${settingsPath()}.forecaster-backup`, 'utf8')).toBe(THEIRS)
    const theirs = JSON.parse(THEIRS)
    expect(JSON.parse(settings())).toEqual({ ...theirs, hooks: { ...theirs.hooks, SessionEnd: [...theirs.hooks.SessionEnd, ours()] } })
  })

  test('the entry names nothing by ~ or by node from PATH', async () => {
    const { post } = await launched()
    await post(`${PAGE}/turn-on`)
    const [command] = JSON.parse(settings()).hooks.SessionEnd[0].hooks.map((hook: { command: string }) => hook.command)

    expect(command).not.toContain('~')
    expect(command.split('" "').map((path: string) => path.replaceAll('"', ''))).toEqual([NODE, script(), folder()])
  })

  test('settings that aren’t valid JSON are left alone, and the page says why', async () => {
    const broken = '{ "theme": "dark", }\n'
    const { post } = await launched(broken)

    const reply = await post(`${PAGE}/turn-on`)

    expect(reply).toMatchObject({ kind: 'html', status: 400 })
    expect(settings()).toBe(broken)
    expect(existsSync(`${settingsPath()}.forecaster-backup`)).toBe(false)
    expect(text(byRole(byRole(shown(reply), 'dialog'), 'alert'))).toMatch(/was left alone\. It isn’t valid JSON: .*position/)
  })

  test('already on: turning on again changes nothing', async () => {
    const { post } = await launched(THEIRS)
    await post(`${PAGE}/turn-on`)
    const once = settings()
    const written = statSync(settingsPath()).mtimeMs

    await post(`${PAGE}/turn-on`)

    expect(settings()).toBe(once)
    expect(statSync(settingsPath()).mtimeMs).toBe(written)
  })

  test('no settings yet: a file with the entry alone, and no backup', async () => {
    const { post } = await launched()
    await post(`${PAGE}/turn-on`)

    expect(JSON.parse(settings())).toEqual({ hooks: { SessionEnd: [ours()] } })
    expect(existsSync(`${settingsPath()}.forecaster-backup`)).toBe(false)
  })
})

describe('On', () => {
  test('Stop recording leaves the file as it was before turning on, and the ledger as it is', async () => {
    const tabbed = JSON.stringify({ theme: 'dark' }, null, '\t')
    const { post, recording } = await launched(tabbed)
    await post(`${PAGE}/turn-on`)
    await record('214-checkout')

    expect(await post(`${PAGE}/stop`)).toEqual({ kind: 'redirect', location: PAGE })
    expect(settings()).toBe(tabbed)
    expect((await recording.state()).kind).toBe('off')
    expect(await openRecording({ folder: folder(), clock: { now: () => NOW }, keychain: memoryKeychain() }).lines()).toHaveLength(1)
  })

  test.each([
    ['laid out by hand', '{"theme":"dark",  "hooks": {"SessionEnd": [], "Stop": [ {"hooks": [{"type": "command", "command": "echo stop"}]} ]}}'],
    ['none', undefined],
  ])('settings %s: Stop recording puts them back byte for byte', async (_, written) => {
    const { post } = await launched(written)
    await post(`${PAGE}/turn-on`)
    await post(`${PAGE}/stop`)

    expect(existsSync(settingsPath()) ? settings() : undefined).toBe(written)
  })

  test('Stop recording keeps others’ hooks', async () => {
    const { post } = await launched(THEIRS)
    await post(`${PAGE}/turn-on`)
    await post(`${PAGE}/stop`)

    expect(settings()).toBe(THEIRS)
  })

  test('with nothing recorded yet, the page says so, with Stop recording', async () => {
    const { post, get } = await launched()
    await post(`${PAGE}/turn-on`)
    const step = byRole(shown(await get()), 'region', { name: 'Record on this computer' })

    expect(text(step)).toContain('No run recorded yet.')
    expect(hasRole(step, 'button', { name: 'Stop recording' })).toBe(true)
  })

  test.each([
    ['a ticket’s branch', '214-checkout', 'Last run recorded 2026-12-20 09:00 UTC, on acme/shop#214.'],
    ['main', 'main', 'Last run recorded 2026-12-20 09:00 UTC, on no ticket.'],
  ])('a run on %s: the page says when it was recorded, and on which ticket', async (_, branch, said) => {
    const { post, get } = await launched()
    await post(`${PAGE}/turn-on`)
    await record(branch)

    expect(text(byRole(shown(await get()), 'region', { name: 'Record on this computer' }))).toContain(said)
  })
})

describe('at launch', () => {
  test('the script and the addon beside it are written into a folder only the user can write', async () => {
    await launch()
    const hook = join(dir, 'data', 'recording', 'hook')

    expect(readFileSync(script(), 'utf8')).toBe('// the hook')
    expect(readFileSync(join(hook, 'keyring.linux-x64-gnu.node'), 'utf8')).toBe('the addon')
    expect(statSync(hook).mode & 0o777).toBe(0o700)
    expect(statSync(join(dir, 'data', 'recording')).mode & 0o777).toBe(0o700)
    expect(statSync(join(dir, 'data')).mode & 0o777).toBe(0o755)
  })

  test('a script changed on disk is rewritten at the next launch', async () => {
    await launch()
    writeFileSync(script(), '// tampered')

    await launch()

    expect(readFileSync(script(), 'utf8')).toBe('// the hook')
  })

  test('on Windows, the files go in the user’s %LOCALAPPDATA%', async () => {
    const local = join(dir, 'local')
    const recording = await launchRecording({
      dataFolder: join(dir, 'data'),
      env: { LOCALAPPDATA: local, CLAUDE_CONFIG_DIR: join(dir, 'claude') },
      home: join(dir, 'home'),
      platform: 'win32',
      node: NODE,
      sources: { script: join(dir, 'app', 'sessionEndHook.js'), addon: join(dir, 'app', 'keyring.linux-x64-gnu.node') },
      teams: () => [],
      keychain: memoryKeychain(),
      connectionToken: async () => undefined,
      clock: { now: () => NOW },
    })

    expect(existsSync(join(local, 'Forecaster', 'recording', 'hook', 'sessionEndHook.mjs'))).toBe(true)
    // no modes are read there, so nothing is loose, and turned on it is on
    expect((await recording.turnOn()).kind).toBe('on')
  })
})

// What main.ts launches recording with: the teams whose GitHub repos a branch can name, and the keychain's addon.
describe('what the app launches it with', () => {
  test('the teams are those connected to a GitHub repo, each with its owner/repo', () => {
    const storage = openSqliteStorage(':memory:')
    for (const id of ['shop', 'jira', 'none']) storage.saveTeam({ id, name: id, source: 'manual', sourceRef: '', installedAt: NOW })
    storage.saveConnection('shop', { tracker: 'github', owner: 'acme', repo: 'shop' })
    storage.saveConnection('jira', { tracker: 'jira', site: 'acme.atlassian.net', projectKey: 'SHOP', email: 'em@acme.test' })

    expect(githubTeams(storage)).toEqual([{ id: 'shop', tracker: 'github', repo: 'acme/shop' }])
  })

  test('the addon is the one @napi-rs/keyring installed for this platform', () => {
    const addon = keyringAddon()

    expect(addon).toMatch(/\.node$/)
    expect(existsSync(addon)).toBe(true)
  })

  test('a platform with no addon installed is refused, naming it', () => {
    const [platform, arch] = process.platform === 'darwin' ? ['linux', 'x64'] : ['darwin', 'arm64']

    expect(() => keyringAddon(platform, arch)).toThrow(`no keychain addon is installed for ${platform}-${arch}`)
  })
})

/** Records one response, as the hook would, of a session ending on `branch` in a clone of `acme/shop`. */
async function record(branch: string): Promise<void> {
  const repo = join(dir, 'repo')
  mkdirSync(repo, { recursive: true })
  execFileSync('git', ['init', '-q'], { cwd: repo })
  execFileSync('git', ['config', 'remote.origin.url', 'https://github.com/acme/shop.git'], { cwd: repo })
  const transcript = join(dir, `${branch}.jsonl`)
  writeFileSync(transcript, `${assistantLine({ gitBranch: branch })}\n`)
  await openRecording({ folder: folder(), clock: { now: () => NOW }, keychain: memoryKeychain() }).record({
    transcript: { sessionId: '00000000-0000-4000-8000-000000000001', path: transcript, cwd: repo },
  })
}
