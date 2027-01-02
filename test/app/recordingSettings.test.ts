import { mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { route } from '../../src/app/routes.js'
import { launchRecording } from '../../src/app/recordingSwitch.js'
import { memoryKeychain } from '../../src/secrets/memorySecrets.js'
import { forecastingForTest } from '../forecast/forecastingForTest.js'
import { ON_WINDOWS, PLATFORM } from './recordingPlatform.js'

// What turning recording on and off leaves of the user's own Claude Code settings (spec #489, #603): who can read the
// file, what they changed in it since, and a hook of theirs in the app's own group. Through the routes, on a switch
// launched on a real temp folder, Claude Code's by `CLAUDE_CONFIG_DIR`.

const PAGE = '/agent-setups/recording-usage'
const NODE = process.execPath

let dir = ''
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'forecaster-settings-'))
  mkdirSync(join(dir, 'claude'))
  mkdirSync(join(dir, 'app'))
  writeFileSync(join(dir, 'app', 'sessionEndHook.js'), '// the hook')
  writeFileSync(join(dir, 'app', 'keyring.linux-x64-gnu.node'), 'the addon')
})
afterEach(() => rmSync(dir, { recursive: true, force: true }))

const settingsPath = () => join(dir, 'claude', 'settings.json')
const settings = () => JSON.parse(readFileSync(settingsPath(), 'utf8')) as { hooks: { SessionEnd: [{ hooks: object[] }] } }
const write = (settings: object, mode = 0o600) => writeFileSync(settingsPath(), `${JSON.stringify(settings, null, 2)}\n`, { mode })
const modeOf = (path: string) => statSync(path).mode & 0o777

/** The app's entry, and a hook of the user's own. */
const ours = (timeout = 10) => ({
  type: 'command',
  command: NODE,
  args: [join(dir, 'data', 'recording', 'hook', 'sessionEndHook.mjs'), join(dir, 'data', 'recording', 'ledger')],
  timeout,
})
const THEIRS = { type: 'command', command: 'echo bye' }

/** Posts to the page's `form`, on a switch launched at `dir`. */
async function launched() {
  const recording = await launchRecording({
    dataFolder: join(dir, 'data'),
    env: { CLAUDE_CONFIG_DIR: join(dir, 'claude') },
    home: join(dir, 'home'),
    platform: PLATFORM,
    node: NODE,
    sources: { script: join(dir, 'app', 'sessionEndHook.js'), addon: join(dir, 'app', 'keyring.linux-x64-gnu.node') },
    teams: () => [],
    keychain: memoryKeychain(),
    connectionToken: async () => undefined,
    clock: { now: () => '2026-12-20T09:00:00.000Z' },
  })
  const team = await forecastingForTest({ costing: true })
  return (form: string) => route({ method: 'POST', path: `${PAGE}/${form}`, form: new URLSearchParams() }, team, undefined, recording)
}

// settings.json can hold keys, in its `env`; Windows keeps no modes, so a file's reads as 0666 whatever was set
describe.skipIf(ON_WINDOWS)('who can read settings.json', () => {
  test.each([
    ['the user alone', 0o600],
    ['the user and their group', 0o640],
  ])('%s: the same once recording is turned on, and once it is stopped', async (_, mode) => {
    write({ theme: 'dark' }, mode)
    const post = await launched()

    await post('turn-on')
    expect(modeOf(settingsPath())).toBe(mode)
    await post('stop')
    expect(modeOf(settingsPath())).toBe(mode)
  })

  test('the user alone, where turning recording on makes the file', async () => {
    const post = await launched()

    await post('turn-on')

    expect(modeOf(settingsPath())).toBe(0o600)
  })
})

describe('Stop recording, where the settings changed since it was turned on', () => {
  test('keeps a setting changed since, rather than putting the backup back', async () => {
    write({ theme: 'dark' })
    const post = await launched()
    await post('turn-on')
    write({ ...settings(), theme: 'light' })

    await post('stop')

    expect(settings()).toEqual({ theme: 'light' })
  })

  test('keeps a hook of the user’s own added since to the app’s group', async () => {
    write({ theme: 'dark' })
    const post = await launched()
    await post('turn-on')
    write({ ...settings(), hooks: { SessionEnd: [{ hooks: [ours(), THEIRS] }] } })

    await post('stop')

    expect(settings()).toEqual({ theme: 'dark', hooks: { SessionEnd: [{ hooks: [THEIRS] }] } })
  })
})

describe('a hook of the user’s own in one group with the app’s broken one', () => {
  test.each([
    ['Put the hook back keeps it in its group, and adds the app’s entry after', 'turn-on', () => [{ hooks: [ours()] }]],
    ['Stop recording keeps it in its group', 'stop', () => []],
  ])('%s', async (_, form, added) => {
    write({ hooks: { SessionEnd: [{ matcher: 'logout', hooks: [ours(5), THEIRS] }] } })
    const post = await launched()

    await post(form)

    expect(settings()).toEqual({ hooks: { SessionEnd: [{ matcher: 'logout', hooks: [THEIRS] }, ...added()] } })
  })
})

test('a form the page doesn’t have is not found, and turns nothing on', async () => {
  write({ theme: 'dark' })
  const post = await launched()

  expect(await post('unknown')).toEqual({ kind: 'notFound' })
  expect(settings()).toEqual({ theme: 'dark' })
})
