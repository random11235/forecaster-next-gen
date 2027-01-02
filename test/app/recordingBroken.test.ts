import { createHash } from 'node:crypto'
import { chmodSync, existsSync, symlinkSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { Element } from 'happy-dom'
import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { route } from '../../src/app/routes.js'
import { launchRecording } from '../../src/app/recordingSwitch.js'
import { memoryKeychain } from '../../src/secrets/memorySecrets.js'
import { forecastingForTest } from '../forecast/forecastingForTest.js'
import { allByRole, byRole, hasRole, render, text } from './dom.js'
import { ON_WINDOWS, PLATFORM } from './recordingPlatform.js'

// Recording that broke (spec #489, "The Recording usage page"; #607), through the routes, on a switch launched on a
// real temp folder: Claude Code's folder, holding a `settings.json` each case writes; the app's data folder, whose
// hook folder a case changes between launches; and the app's copies of the hook's script and addon.

const PAGE = '/agent-setups/recording-usage'
const NODE = process.execPath
const NOW = '2026-12-20T09:00:00.000Z'

let dir = ''
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'forecaster-broken-'))
  mkdirSync(join(dir, 'claude'))
  mkdirSync(join(dir, 'app'))
  writeFileSync(join(dir, 'app', 'sessionEndHook.js'), '// the hook')
  writeFileSync(join(dir, 'app', 'keyring.linux-x64-gnu.node'), 'the addon')
})
afterEach(() => rmSync(dir, { recursive: true, force: true }))

const settingsPath = () => join(dir, 'claude', 'settings.json')
const settings = () => JSON.parse(readFileSync(settingsPath(), 'utf8')) as { theme?: string; hooks: { SessionEnd: unknown[]; Stop?: unknown } }
const base = () => join(dir, 'data', 'recording')
const hookFolder = () => join(base(), 'hook')
const script = () => join(hookFolder(), 'sessionEndHook.mjs')
const addon = () => join(hookFolder(), 'keyring.linux-x64-gnu.node')
const ledger = () => join(base(), 'ledger')
const ours = (fields: Record<string, unknown> = { timeout: 10 }, node = NODE) => ({
  hooks: [{ type: 'command', command: node, args: [script(), ledger()], ...fields }],
})
/** The entry as the app first wrote it: one quoted command, which PowerShell reads as text and runs nothing. */
const quoted = () => ({ hooks: [{ type: 'command', command: `"${NODE}" "${script()}" "${ledger()}"`, timeout: 10 }] })

/** Settings of the developer's own, with `entry` as the hook's entry beside another hook of theirs, unless none. */
const theirs = (entry?: object) => ({
  theme: 'dark',
  hooks: {
    SessionEnd: [{ hooks: [{ type: 'command', command: 'echo bye' }] }, ...(entry ? [entry] : [])],
    Stop: [{ hooks: [{ type: 'command', command: 'echo stop' }] }],
  },
})

/** The switch, launched at `dir` at `now`; and the page's requests, answered with it. */
async function launched(now = NOW, platform: NodeJS.Platform = PLATFORM) {
  const recording = await launchRecording({
    dataFolder: join(dir, 'data'),
    env: { CLAUDE_CONFIG_DIR: join(dir, 'claude') },
    home: join(dir, 'home'),
    platform,
    node: NODE,
    sources: { script: join(dir, 'app', 'sessionEndHook.js'), addon: join(dir, 'app', 'keyring.linux-x64-gnu.node') },
    teams: () => [],
    keychain: memoryKeychain(),
    connectionToken: async () => undefined,
    clock: { now: () => now },
  })
  const team = await forecastingForTest({ costing: true })
  const page = async () => {
    const reply = await route({ method: 'GET', path: PAGE }, team, undefined, recording)
    if (reply.kind !== 'html') throw new Error(`no page: ${reply.kind}`)
    return render(reply.html)
  }
  const get = async () => byRole(await page(), 'region', { name: 'Record on this computer' })
  const post = (path: string) => route({ method: 'POST', path, form: new URLSearchParams() }, team, undefined, recording)
  return { recording, page, get, post }
}

/** Another Node on this computer, as nvm keeps one per version. */
function otherNode() {
  const node = join(dir, 'other-node')
  if (!existsSync(node)) symlinkSync(NODE, node)
  return node
}

const write = (settings: object) => writeFileSync(settingsPath(), `${JSON.stringify(settings, null, 2)}\n`)
const alerts = (step: Element) => allByRole(step, 'alert').map(text)

describe('the hook’s entry', () => {
  test.each([
    ['without its timeout', () => ours({}), 'has lost its "timeout"'],
    ['with a lower timeout', () => ours({ timeout: 5 }), 'only gives it "timeout": 5.'],
    [
      'naming a Node that’s gone',
      () => ours({ timeout: 10 }, join(dir, 'gone', 'node')),
      'so the hook can’t run. Until you put the hook back, sessions are only recorded when Forecaster starts, if Claude Code still keeps them.',
    ],
  ])('%s: broken, the install step open again with the corrected lines', async (_, entry, said) => {
    write(theirs(entry()))
    const { get } = await launched()
    const step = await get()

    expect(alerts(step).join(' ')).toContain(said)
    expect(JSON.parse(byRole(step, 'figure', { name: 'The corrected lines' }).textContent)).toEqual(ours())
    expect(hasRole(step, 'button', { name: 'Put the hook back' })).toBe(true)
  })

  test.each([
    ['its Node there', () => NODE],
    ['its Node gone', () => join(dir, 'gone', 'node')],
  ])('recording into another folder, %s: off, with Turn on recording', async (_, node) => {
    const [hook] = ours({ timeout: 10 }, node()).hooks
    write(theirs({ hooks: [{ ...hook, args: [script(), join(dir, 'another-ledger')] }] }))
    const step = await (await launched()).get()

    expect(alerts(step)).toEqual([])
    expect(hasRole(step, 'link', { name: 'Turn on recording' })).toBe(true)
  })

  test('taken out of settings.json after the app added it: broken, saying so', async () => {
    write(theirs())
    const { post, get } = await launched()
    await post(`${PAGE}/turn-on`)
    write(theirs())

    const step = await get()

    expect(alerts(step).join(' ')).toContain('Recording has stopped. The hook’s entry was removed from')
    expect(text(step)).not.toContain('in place of')
    expect(hasRole(step, 'button', { name: 'Put the hook back' })).toBe(true)
  })

  test.each<[string, () => object]>([
    ['with a longer timeout', () => ours({ timeout: 30 })],
    ['naming another Node that’s there', () => ours({ timeout: 10 }, otherNode())],
    // launched as Windows, one quoted command is broken, as its own test below says: this case is for macOS and Linux
    ...(ON_WINDOWS ? [] : [['as the one quoted command the app first wrote', quoted] as [string, () => object]]),
  ])('%s: on, swept at launch, and left as it is until the page posts', async (_, entry) => {
    write(theirs(entry()))
    const { recording, get, post } = await launched()

    expect(text(await get())).toContain('Recording is on.')
    expect(alerts(await get())).toEqual([])
    expect(await recording.swept).toMatchObject({ status: 'swept' })
    expect(settings()).toEqual(theirs(entry()))

    await post(`${PAGE}/turn-on`)
    expect(settings()).toEqual(theirs(ours()))
  })

  test.each([
    ['without its timeout', {}],
    ['with a lower timeout', { timeout: 5 }],
  ])('%s: past sessions aren’t swept at launch, before the page puts it back', async (_, fields) => {
    write(theirs(ours(fields)))
    const { recording } = await launched()

    expect(await recording.swept).toBeUndefined()
  })

  test('as one quoted command on Windows, which PowerShell wouldn’t run: broken, and put back as a program and its arguments', async () => {
    write(theirs(quoted()))
    const { get, post } = await launched(NOW, 'win32')
    expect(alerts(await get()).join(' ')).toContain('may not run')

    await post(`${PAGE}/turn-on`)

    expect(settings()).toEqual(theirs(ours()))
  })

  test('as one quoted command: Stop recording takes it out', async () => {
    write(theirs(quoted()))
    const { post } = await launched()

    await post(`${PAGE}/stop`)

    expect(settings()).toEqual(theirs())
  })

  test('there, but with every hook turned off in Claude Code: the page says sessions aren’t recorded', async () => {
    write({ ...theirs(ours()), disableAllHooks: true })
    const { get } = await launched()

    expect(alerts(await get()).join(' ')).toContain('Claude Code has all hooks turned off')
    expect(text(await get())).not.toContain('Recording is on.')
    expect(hasRole(await get(), 'button', { name: 'Stop recording' })).toBe(true)
  })

  test('never added, or stopped: off, not broken', async () => {
    write(theirs())
    const { post, get } = await launched()
    expect(hasRole(await get(), 'link', { name: 'Turn on recording' })).toBe(true)

    await post(`${PAGE}/turn-on`)
    await post(`${PAGE}/stop`)

    expect(hasRole(await get(), 'link', { name: 'Turn on recording' })).toBe(true)
    expect(alerts(await get())).toEqual([])
  })

  test('putting it back writes the corrected lines in place of the broken entry, keeping the rest of the file', async () => {
    write(theirs(ours({ timeout: 5 })))
    const { post, get } = await launched()

    await post(`${PAGE}/turn-on`)

    expect(settings()).toEqual(theirs(ours()))
    expect(text(await get())).toContain('Recording is on.')
  })
})

describe('the hook’s files', () => {
  test.each([
    ['script', script, 'The hook’s script was changed on disk'],
    ['keychain addon', addon, 'The hook’s keychain addon was changed on disk'],
  ])('a %s changed on disk: the next launch warns, with when, its path and sha256, and rewrites it', async (_, file, said) => {
    await launched()
    writeFileSync(file(), 'tampered')

    const { get, post } = await launched('2026-12-21T10:30:00.000Z')
    const warning = byRole(await get(), 'alert')

    expect(text(warning)).toContain(said)
    expect(text(warning)).toContain('found this when it started on 21 Dec 2026, 10:30 UTC')
    // the path and sha256 are in its details, closed until opened
    expect(warning.textContent).toContain(file())
    expect(warning.textContent).toContain(createHash('sha256').update('tampered').digest('hex'))
    expect(readFileSync(file(), 'utf8')).not.toBe('tampered')

    await launched()
    expect(alerts(await get())).toHaveLength(1)
    await post(`${PAGE}/dismiss`)
    expect(alerts(await get())).toEqual([])
  })

  test('unchanged since the app wrote them: no warning', async () => {
    await launched()
    const { get } = await launched()

    expect(alerts(await get())).toEqual([])
  })

  // Windows keeps no modes: a folder's reads as 0666 whatever the app sets
  test.skipIf(ON_WINDOWS)('made where new folders are open to other users: the user’s alone from the start, so no warning', async () => {
    const umask = process.umask(0)
    try {
      const { get } = await launched()

      expect(text(await get())).not.toContain('Other users of this computer')
      expect([base(), hookFolder()].map((folder) => statSync(folder).mode & 0o777)).toEqual([0o700, 0o700])
    } finally {
      process.umask(umask)
    }
  })

  // Windows keeps no modes to loosen or tighten, and the app reads none there
  test.skipIf(ON_WINDOWS)('a folder, script or addon others can write is tightened, and the page says so', async () => {
    write(theirs())
    const first = await launched()
    await first.post(`${PAGE}/turn-on`)
    chmodSync(hookFolder(), 0o777)
    chmodSync(script(), 0o666)

    const { get } = await launched()

    expect(statSync(hookFolder()).mode & 0o777).toBe(0o700)
    expect(statSync(script()).mode & 0o777).toBe(0o600)
    expect(text(await get())).toContain(`Other users of this computer could write to ${hookFolder()}. Forecaster changed it on `)
    expect(text(await get())).toContain('Recording is on.')
  })

  // the hook's addon made a link to a shared folder, which others can write and only its owner can change: the first of
  // /tmp and /var/tmp whose owner isn't this user, so tightening fails, and the folder itself is never touched. In the
  // factory's sandbox /tmp is a tmpfs of its own user's, and /var/tmp is the host's (#661)
  const shared = ['/tmp', '/var/tmp'].find((folder) => {
    const found = statSync(folder, { throwIfNoEntry: false })
    return found !== undefined && found.uid !== process.getuid?.() && (found.mode & 0o002) !== 0
  })
  test.skipIf(shared === undefined)('one that can’t be tightened: the page says so, and opens the install step again', async () => {
    write(theirs())
    const { post, get } = await launched()
    await post(`${PAGE}/turn-on`)
    rmSync(addon())
    symlinkSync(shared ?? '', addon())

    const step = await get()

    expect(alerts(step).join(' ')).toContain(
      `Other users of this computer can write to ${addon()}, so they could change what runs when your sessions end. Forecaster couldn’t fix this.`,
    )
    expect(hasRole(step, 'button', { name: 'Put the hook back' })).toBe(true)
  })

  test.each([
    ['isn’t JSON', '{'],
    ['isn’t a record', '{"version":1,"written":[],"found":[]}'],
  ])('a record of them that %s: kept aside and said, and a new one started', async (_, damaged) => {
    await launched()
    writeFileSync(join(base(), 'hook.json'), damaged)
    writeFileSync(script(), 'tampered')

    const { get, post } = await launched()
    const [aside = ''] = readdirSync(base()).filter((name) => name.startsWith('hook.json.damaged'))

    expect(readFileSync(join(base(), aside), 'utf8')).toBe(damaged)
    expect(alerts(await get())).toHaveLength(1)
    expect(alerts(await get()).join()).toContain(join(base(), aside))
    expect(readFileSync(script(), 'utf8')).toBe('// the hook')
    await post(`${PAGE}/dismiss`)
    expect(alerts(await get())).toEqual([])
  })

  test('the script gone while the app runs: broken, and putting the hook back writes it again', async () => {
    write(theirs())
    const { post, get } = await launched()
    await post(`${PAGE}/turn-on`)
    rmSync(hookFolder(), { recursive: true })

    expect(alerts(await get()).join(' ')).toContain(`${script()}, isn’t there any more`)
    // its entry is as it was, so putting it back changes no settings
    expect(hasRole(await get(), 'figure', { name: 'The corrected lines' })).toBe(false)
    await post(`${PAGE}/turn-on`)

    expect(readFileSync(script(), 'utf8')).toBe('// the hook')
    expect(existsSync(addon())).toBe(true)
    expect(text(await get())).toContain('Recording is on.')
  })

  test('its record damaged while the app runs: written whole again, so the entry taken out later is still said', async () => {
    write(theirs())
    const { post, get } = await launched()
    await post(`${PAGE}/turn-on`)
    writeFileSync(join(base(), 'hook.json'), 'not json')

    await get()

    const record = JSON.parse(readFileSync(join(base(), 'hook.json'), 'utf8'))
    expect(Object.keys(record.written)).toEqual([script(), addon()])
    write(theirs())
    expect(alerts(await get()).join(' ')).toContain('entry was removed from')
  })

  // Windows keeps no modes to loosen or tighten, and the app reads none there
  test.skipIf(ON_WINDOWS)('loosened while the app runs: tightened as the page looks', async () => {
    write(theirs())
    const { post, get } = await launched()
    await post(`${PAGE}/turn-on`)
    chmodSync(base(), 0o775)
    chmodSync(hookFolder(), 0o777)

    expect(text(await get())).toContain(`Other users of this computer could write to ${base()}.`)
    expect([base(), hookFolder()].map((folder) => statSync(folder).mode & 0o777)).toEqual([0o700, 0o700])
  })
})

describe('the folder’s versions', () => {
  test('a file newer than this app reads: the page says to update the app, and the hook’s files are left as they are', async () => {
    write(theirs())
    const first = await launched()
    await first.post(`${PAGE}/turn-on`)
    writeFileSync(script(), '// a newer hook')
    writeFileSync(join(ledger(), 'teams.json'), '{"version":2}')

    const { get } = await launched()

    expect(alerts(await get()).join(' ')).toContain(`Update Forecaster. ${join(ledger(), 'teams.json')} was written by a newer version`)
    expect(readFileSync(script(), 'utf8')).toBe('// a newer hook')
    expect(readFileSync(join(ledger(), 'teams.json'), 'utf8')).toBe('{"version":2}')
  })

  test('a record of the hook’s files a newer app wrote is never written over', async () => {
    mkdirSync(base(), { recursive: true })
    writeFileSync(join(base(), 'hook.json'), '{"version":2}')
    write(theirs())

    const { post } = await launched()
    await post(`${PAGE}/turn-on`)

    expect(readFileSync(join(base(), 'hook.json'), 'utf8')).toBe('{"version":2}')
  })
})

describe('retention', () => {
  test('the page says how long the ledger is kept, and how long Claude Code keeps its transcripts', async () => {
    write(theirs())
    const { post, page } = await launched()
    expect((await page()).body.textContent).toContain('The ledger keeps 12 months of usage')

    await post(`${PAGE}/turn-on`)

    expect((await page()).body.textContent).toContain(
      'The ledger keeps 12 months of usage, in whole months. A month with usage still to post is kept until that usage is posted. Claude Code keeps its transcripts for 30 days by default',
    )
  })

  test('the app prunes the ledger as it starts', async () => {
    mkdirSync(join(ledger(), 'usage'), { recursive: true })
    writeFileSync(join(ledger(), 'usage', '2025-11.jsonl'), '')
    writeFileSync(join(ledger(), 'usage', '2025-12.jsonl'), '')

    await launched()

    expect(existsSync(join(ledger(), 'usage', '2025-11.jsonl'))).toBe(false)
    expect(existsSync(join(ledger(), 'usage', '2025-12.jsonl'))).toBe(true)
  })
})
