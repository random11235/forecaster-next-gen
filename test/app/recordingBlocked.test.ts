import { chmodSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readlinkSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { launchRecording } from '../../src/app/recordingSwitch.js'
import { route } from '../../src/app/routes.js'
import { memoryKeychain } from '../../src/secrets/memorySecrets.js'
import { forecastingForTest } from '../forecast/forecastingForTest.js'
import { allByRole, hasRole, render, text } from './dom.js'
import { ON_WINDOWS, PLATFORM } from './recordingPlatform.js'

// Turning recording on and off where the files aren't plain ones the app can write (spec #489), through the routes, on a
// switch launched on a real temp folder: a settings.json that is a link, and settings or a recording folder the app
// can't write.

const PAGE = '/agent-setups/recording-usage'
const THEIRS = '{ "theme": "dark" }\n'

let dir = ''
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'forecaster-blocked-'))
  for (const folder of ['claude', 'app', 'dotfiles', 'data']) mkdirSync(join(dir, folder))
  writeFileSync(join(dir, 'app', 'sessionEndHook.js'), '// the hook')
  writeFileSync(join(dir, 'app', 'keyring.linux-x64-gnu.node'), 'the addon')
})
afterEach(() => {
  for (const folder of [claude(), join(dir, 'data'), base(), ledger()]) if (existsSync(folder)) chmodSync(folder, 0o700)
  rmSync(dir, { recursive: true, force: true })
})

const claude = () => join(dir, 'claude')
const settings = () => join(claude(), 'settings.json')
const base = () => join(dir, 'data', 'recording')
const ledger = () => join(base(), 'ledger')

/** The page's requests, on a switch launched at `dir`: each reply's status and page. */
async function launched() {
  const recording = await launchRecording({
    dataFolder: join(dir, 'data'),
    env: { CLAUDE_CONFIG_DIR: claude() },
    home: join(dir, 'home'),
    platform: PLATFORM,
    node: process.execPath,
    sources: { script: join(dir, 'app', 'sessionEndHook.js'), addon: join(dir, 'app', 'keyring.linux-x64-gnu.node') },
    teams: () => [],
    keychain: memoryKeychain(),
    connectionToken: async () => undefined,
    clock: { now: () => '2026-12-20T09:00:00.000Z' },
  })
  const team = await forecastingForTest({ costing: true })
  const send = async (method: string, path: string) => {
    const reply = await route({ method, path, form: new URLSearchParams() }, team, undefined, recording)
    if (reply.kind !== 'html') return { kind: reply.kind, page: render(''), alerts: '' }
    const page = render(reply.html)
    return { kind: reply.kind, status: reply.status, page, alerts: allByRole(page, 'alert').map(text).join(' ') }
  }
  return { recording, get: (path = PAGE) => send('GET', path), post: (path: string) => send('POST', `${PAGE}/${path}`) }
}

describe('a settings.json that is a link', () => {
  test('turning on and stopping write its target, and the link stays', async () => {
    const target = join(dir, 'dotfiles', 'settings.json')
    writeFileSync(target, THEIRS)
    symlinkSync('../dotfiles/settings.json', settings())
    const { post } = await launched()

    await post('turn-on')
    expect(JSON.parse(readFileSync(target, 'utf8')).hooks.SessionEnd).toHaveLength(1)
    await post('stop')

    expect(readFileSync(target, 'utf8')).toBe(THEIRS)
    // Windows keeps a link's target with its own separators
    expect(readlinkSync(settings()).replaceAll('\\', '/')).toBe('../dotfiles/settings.json')
  })

  test('to a file not there yet: turning on makes the file, and stopping takes it away, not the link', async () => {
    const target = join(dir, 'dotfiles', 'claude', 'settings.json')
    symlinkSync(target, settings())
    const { post } = await launched()

    await post('turn-on')
    expect(existsSync(target)).toBe(true)
    await post('stop')

    expect(existsSync(target)).toBe(false)
    expect(lstatSync(settings()).isSymbolicLink()).toBe(true)
  })
})

// a root user can write anything, so nothing here is refused
describe.skipIf(process.getuid?.() === 0)('what the app can’t write', () => {
  /** A test whose write must be refused: chmod takes no write permission away on Windows, so there it is skipped. */
  const refused = test.skipIf(ON_WINDOWS)

  refused('settings, turning on: left alone, the dialog saying why', async () => {
    writeFileSync(settings(), THEIRS)
    const { post } = await launched()
    chmodSync(claude(), 0o500)

    const reply = await post('turn-on')

    expect(reply.status).toBe(400)
    expect(reply.alerts).toContain('The file couldn’t be written: EACCES')
    expect(readFileSync(settings(), 'utf8')).toBe(THEIRS)
  })

  refused('settings, stopping: still on, the page saying it wasn’t stopped', async () => {
    const { post, get } = await launched()
    await post('turn-on')
    chmodSync(claude(), 0o500)

    const reply = await post('stop')

    expect(reply.status).toBe(400)
    expect(reply.alerts).toContain('Recording wasn’t stopped')
    expect(hasRole(reply.page, 'button', { name: 'Stop recording' })).toBe(true)
    expect((await get()).alerts).toBe('')
  })

  refused.each([
    ['the ledger’s folder', ledger],
    ['the recording folder', base],
  ])('%s, as the app runs: the page says so, and turning on adds nothing', async (_, folder) => {
    const { get, post } = await launched()
    chmodSync(folder(), 0o500)

    expect((await get()).alerts).toContain(`can’t write to its folder, ${base()}`)
    expect((await post('turn-on')).alerts).toContain('can’t write to its folder')
    expect(existsSync(settings())).toBe(false)
    chmodSync(folder(), 0o700)
    expect((await get()).alerts).toBe('')
  })

  refused('the ledger’s folder, unreadable too, with recording on: the page still opens, and Stop recording works', async () => {
    const { get, post } = await launched()
    await post('turn-on')
    chmodSync(ledger(), 0o000)

    const { status, page } = await get()
    expect(status).toBe(200)
    expect(hasRole(page, 'button', { name: 'Stop recording' })).toBe(true)
    await post('stop')

    expect(existsSync(settings())).toBe(false)
  })

  test('the recording folder, as recording is stopped: once it can be written again, the page says recording is off', async () => {
    const { get, post } = await launched()
    await post('turn-on')
    chmodSync(base(), 0o500)
    await post('stop')
    chmodSync(base(), 0o700)

    const { alerts, page } = await get()
    expect(alerts).toBe('')
    expect(hasRole(page, 'link', { name: 'Turn on recording' })).toBe(true)
  })

  refused('the data folder, as the app starts: it starts, and the page says so', async () => {
    chmodSync(join(dir, 'data'), 0o500)
    const { recording, get } = await launched()

    expect((await get()).alerts).toContain('can’t write to its folder')
    expect(await recording.lines()).toEqual([])
    expect(statSync(join(dir, 'data')).mode & 0o777).toBe(0o500)
  })
})
