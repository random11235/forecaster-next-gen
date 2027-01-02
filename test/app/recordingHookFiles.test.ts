import { createHash } from 'node:crypto'
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { route } from '../../src/app/routes.js'
import { launchRecording } from '../../src/app/recordingSwitch.js'
import { memoryKeychain } from '../../src/secrets/memorySecrets.js'
import { forecastingForTest } from '../forecast/forecastingForTest.js'
import { allByRole, byRole, render, text } from './dom.js'
import { PLATFORM } from './recordingPlatform.js'

// The hook's files at launch, where one can't be replaced (#624): on Windows a running hook holds the keychain addon it
// loaded, and a rename over it fails. Held here by a `rename` that refuses as Windows does, with EPERM, for the paths a
// test holds; every other rename is the file system's own.

/** The files a running hook holds: no rename replaces them. */
const held = new Set<string>()

vi.mock('node:fs/promises', async (original) => {
  const fs = await original<typeof import('node:fs/promises')>()
  const rename: typeof fs.rename = async (from, to) => {
    if (!held.has(String(to))) return fs.rename(from, to)
    throw Object.assign(new Error(`EPERM: operation not permitted, rename '${String(from)}' -> '${String(to)}'`), {
      errno: -4048,
      code: 'EPERM',
      syscall: 'rename',
      path: String(from),
      dest: String(to),
    })
  }
  return { ...fs, rename, default: { ...fs, rename } }
})

const PAGE = '/agent-setups/recording-usage'

let dir = ''
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'forecaster-hook-files-'))
  for (const folder of ['app', 'claude']) mkdirSync(join(dir, folder))
  writeFileSync(join(dir, 'app', 'sessionEndHook.js'), '// the hook')
  writeFileSync(appAddon(), 'the addon')
})
afterEach(() => {
  held.clear()
  rmSync(dir, { recursive: true, force: true })
})

const appAddon = () => join(dir, 'app', 'keyring.win32-x64-msvc.node')
const base = () => join(dir, 'data', 'recording')
const hookFolder = () => join(base(), 'hook')
const script = () => join(hookFolder(), 'sessionEndHook.mjs')
const addon = () => join(hookFolder(), 'keyring.win32-x64-msvc.node')
const sha256 = (content: string) => createHash('sha256').update(content).digest('hex')
/** The sha256 the hook loads the addon by: the one `hook.json` holds. */
const loads = () => (JSON.parse(readFileSync(join(base(), 'hook.json'), 'utf8')) as { written: Record<string, string> }).written[addon()]

/** The app, started at `dir` at `now`: the Record on this computer step of its page. */
async function launched(now = '2026-12-20T09:00:00.000Z') {
  const recording = await launchRecording({
    dataFolder: join(dir, 'data'),
    env: { CLAUDE_CONFIG_DIR: join(dir, 'claude') },
    home: join(dir, 'home'),
    platform: PLATFORM,
    node: process.execPath,
    sources: { script: join(dir, 'app', 'sessionEndHook.js'), addon: appAddon() },
    teams: () => [],
    keychain: memoryKeychain(),
    connectionToken: async () => undefined,
    clock: { now: () => now },
  })
  const team = await forecastingForTest({ costing: true })
  const step = async () => {
    const reply = await route({ method: 'GET', path: PAGE }, team, undefined, recording)
    if (reply.kind !== 'html') throw new Error(`no page: ${reply.kind}`)
    return byRole(render(reply.html), 'region', { name: 'Record on this computer' })
  }
  return { step }
}

describe('the hook’s files at launch', () => {
  test('unchanged, and held by a running hook: neither is rewritten, and recording is as it was', async () => {
    await launched()
    held.add(script()).add(addon())

    const { step } = await launched()

    expect(text(await step())).not.toContain('Recording can’t run')
    expect(allByRole(await step(), 'alert')).toEqual([])
    expect(readdirSync(hookFolder()).sort()).toEqual(['keyring.win32-x64-msvc.node', 'sessionEndHook.mjs'])
  })

  test('the addon changed by an upgrade, while a running hook holds the old one: the app starts, and the old addon stays and still loads', async () => {
    await launched()
    writeFileSync(appAddon(), 'the upgraded addon')
    held.add(addon())

    const { step } = await launched('2026-12-21T10:30:00.000Z')

    expect(text(await step())).toContain(
      'Forecaster couldn’t replace the hook’s keychain addon with its own copy when it started on 21 Dec 2026, 10:30 UTC, because another program was using the file.',
    )
    expect(text(await step())).not.toContain('Recording can’t run')
    expect(readFileSync(addon(), 'utf8')).toBe('the addon')
    expect(loads()).toBe(sha256('the addon'))
    expect(readdirSync(hookFolder()).sort()).toEqual(['keyring.win32-x64-msvc.node', 'sessionEndHook.mjs'])
  })

  test('an addon still held at the next launch is said once; once let go, it is replaced, loads, and the page no longer says so', async () => {
    await launched()
    writeFileSync(appAddon(), 'the upgraded addon')
    held.add(addon())
    await launched()

    const still = await launched()
    expect(text(await still.step()).split('couldn’t replace the hook’s keychain addon')).toHaveLength(2)

    held.clear()
    const { step } = await launched()
    expect(readFileSync(addon(), 'utf8')).toBe('the upgraded addon')
    expect(loads()).toBe(sha256('the upgraded addon'))
    expect(text(await step())).not.toContain('couldn’t replace')
  })
})
