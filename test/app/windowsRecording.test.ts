import { createHash, randomUUID } from 'node:crypto'
import { execFileSync, spawn, spawnSync } from 'node:child_process'
import { copyFileSync, appendFileSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { keyringAddon, launchRecording } from '../../src/app/recordingSwitch.js'
import { osKeychain } from '../../src/secrets/keychainSecrets.js'

// Recording on Windows itself (#624), so run only there, by CI's `windows` job: the app writes the built hook and the
// real keychain addon into `%LOCALAPPDATA%`, saves a made-up recording token in Windows Credential Manager and adds the
// hook's entry to a Claude Code `settings.json`; the entry is then run as Claude Code runs it, a program and its
// arguments with `SessionEnd`'s JSON on stdin, with its `fetch` replaced by a fake tracker. Nothing here reaches GitHub,
// and the token is deleted after each test.

const built = fileURLToPath(new URL('../../dist/sessionEndHook.js', import.meta.url))
const transcript = fileURLToPath(new URL('../recording/fixtures/transcripts/fork-session/00000000-0000-4000-8000-000000000001.jsonl', import.meta.url))
/** The keychain service recording tokens are kept under. */
const RECORDING_TOKEN_SERVICE = 'forecaster-recording-token'
/** Made up, in a fine-grained token's form: no tracker ever sees it. */
const PAT = 'github_pat_11AAAAAAA0abcdefghijklmnopqrstuvwxyz'

let dir = ''
let team = ''
beforeEach(() => {
  // the long path, where the runner's temp folder is given in its 8.3 form
  dir = realpathSync.native(mkdtempSync(join(tmpdir(), 'forecaster-windows-')))
  team = `windows-check-${randomUUID()}`
  for (const folder of ['claude', 'repo']) mkdirSync(join(dir, folder))
})
afterEach(async () => {
  await osKeychain(RECORDING_TOKEN_SERVICE, team)
    .deletePassword()
    .catch(() => false)
  rmSync(dir, { recursive: true, force: true, maxRetries: 5 })
})

const settingsFile = () => join(dir, 'claude', 'settings.json')
const settings = () => JSON.parse(readFileSync(settingsFile(), 'utf8')) as Settings
const hookFolder = () => join(dir, 'local', 'Forecaster', 'recording', 'hook')
const ledger = () => join(dir, 'local', 'Forecaster', 'recording', 'ledger')
const sha256 = (file: string) => createHash('sha256').update(readFileSync(file)).digest('hex')

type Entry = { hooks: { type: string; command: string; args?: string[] }[] }
type Settings = { theme?: string; hooks: { SessionEnd: Entry[]; Stop?: unknown } }

/** The developer's own settings: another `SessionEnd` hook of theirs, another event's, and a setting. */
const THEIRS: Settings = {
  theme: 'dark',
  hooks: {
    SessionEnd: [{ hooks: [{ type: 'command', command: 'echo bye' }] }],
    Stop: [{ hooks: [{ type: 'command', command: 'echo stop' }] }],
  },
}

/** The app's recording, started on this computer's keychain, with the hook's files from `addon`, the real one unless given. */
const launched = (addon = keyringAddon()) =>
  launchRecording({
    dataFolder: join(dir, 'data'),
    env: { CLAUDE_CONFIG_DIR: join(dir, 'claude'), LOCALAPPDATA: join(dir, 'local') },
    home: join(dir, 'home'),
    platform: 'win32',
    node: process.execPath,
    sources: { script: built, addon },
    teams: () => [{ id: team, tracker: 'github', repo: 'acme/shop' }],
    keychain: osKeychain,
    connectionToken: async () => undefined,
    clock: { now: () => new Date().toISOString() },
  })

describe.skipIf(process.platform !== 'win32')('on Windows', () => {
  test('a session’s end runs the installed entry, which reads the token from Credential Manager and posts to the tracker', async () => {
    writeFileSync(settingsFile(), JSON.stringify(THEIRS, null, 2))
    const recording = await launched()
    expect(await recording.saveToken({ team, token: PAT })).toEqual({ status: 'saved' })
    expect((await recording.turnOn()).kind).toBe('on')
    execFileSync('git', ['init', '-q'], { cwd: join(dir, 'repo') })
    execFileSync('git', ['config', 'remote.origin.url', 'https://github.com/acme/shop.git'], { cwd: join(dir, 'repo') })
    // a fake tracker in place of the hook's `fetch`: it keeps each post's address and token, and accepts it
    const posts = join(dir, 'posts.jsonl')
    const preload = join(dir, 'fakeTracker.mjs')
    writeFileSync(
      preload,
      `import { appendFileSync } from 'node:fs'
globalThis.fetch = async (to, init) => {
  const authorization = new Headers(init?.headers).get('authorization')
  appendFileSync(${JSON.stringify(posts)}, JSON.stringify({ url: String(to?.url ?? to), method: init?.method, authorization }) + '\\n')
  return new Response('{}', { status: 201 })
}
`,
    )
    const [entry] = settings()
      .hooks.SessionEnd.flatMap((group) => group.hooks)
      .filter((hook) => hook.command !== 'echo bye')
    const stdin = JSON.stringify({
      session_id: '00000000-0000-4000-8000-000000000001',
      transcript_path: transcript,
      cwd: join(dir, 'repo'),
      hook_event_name: 'SessionEnd',
      reason: 'prompt_input_exit',
    })

    const started = Date.now()
    const run = spawnSync(entry?.command ?? '', entry?.args ?? [], {
      input: stdin,
      encoding: 'utf8',
      env: { ...process.env, NODE_OPTIONS: `--import ${pathToFileURL(preload).href}` },
    })

    expect({ status: run.status, printed: run.stdout + run.stderr }).toEqual({ status: 0, printed: '' })
    expect(readFileSync(join(ledger(), 'usage/2026-12.jsonl'), 'utf8').trimEnd().split('\n')).toHaveLength(3)
    expect(
      readFileSync(posts, 'utf8')
        .trimEnd()
        .split('\n')
        .map((line) => JSON.parse(line) as unknown),
    ).toEqual([{ url: 'https://api.github.com/repos/acme/shop/issues/596/comments', method: 'POST', authorization: `Bearer ${PAT}` }])
    // the hook's own limits: a keychain read within 1 s, and no post started after 5 s
    expect(Date.now() - started).toBeLessThan(10_000)
  })

  test('recording turned on, off and on again leaves the rest of the Claude Code settings as they were', async () => {
    writeFileSync(settingsFile(), JSON.stringify(THEIRS, null, 2))
    const recording = await launched()

    await recording.turnOn()
    await recording.stop()
    expect(settings()).toEqual(THEIRS)

    await recording.turnOn()
    const { hooks, ...rest } = settings()
    expect(rest).toEqual({ theme: 'dark' })
    expect(hooks.Stop).toEqual(THEIRS.hooks.Stop)
    expect(hooks.SessionEnd).toHaveLength(2)
    expect(hooks.SessionEnd[0]).toEqual(THEIRS.hooks.SessionEnd[0])
  })

  test('an upgraded addon, while a running hook has the old one loaded: the app starts, the old one stays, and it is replaced once let go', async () => {
    await launched()
    const [name] = readdirSync(hookFolder()).filter((file) => file.endsWith('.node'))
    const addon = join(hookFolder(), name ?? '')
    const before = sha256(addon)
    // a process with the addon loaded, as a hook reading a token has, until its stdin ends
    const holder = spawn(process.execPath, ['-e', `require(${JSON.stringify(addon)}); console.log('loaded'); process.stdin.resume()`])
    await new Promise((resolve) => holder.stdout.once('data', resolve))
    // the next version's addon: other bytes, under the same name
    mkdirSync(join(dir, 'upgraded'))
    const upgraded = join(dir, 'upgraded', name ?? '')
    copyFileSync(keyringAddon(), upgraded)
    appendFileSync(upgraded, 'upgraded')

    const held = await (await launched(upgraded)).state()

    expect(held.kind).toBe('off')
    expect(held.kind !== 'unusable' && held.found).toEqual([{ kind: 'notReplaced', file: addon, foundAt: expect.any(String) }])
    expect(sha256(addon)).toBe(before)
    expect(readdirSync(hookFolder()).sort()).toEqual([name, 'sessionEndHook.mjs'])

    const ended = new Promise((resolve) => holder.once('close', resolve))
    holder.stdin.end()
    await ended
    const free = await (await launched(upgraded)).state()

    expect(free.kind !== 'unusable' && free.found).toEqual([])
    expect(sha256(addon)).toBe(sha256(upgraded))
  })
})
