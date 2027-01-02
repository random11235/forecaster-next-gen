import { createHash } from 'node:crypto'
import { execFileSync, spawn, spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { memoryKeychain } from '../../src/secrets/memorySecrets.js'
import { sessionEndHook } from '../../scripts/sessionEndHook.ts'

// The recording hook as built (dist/sessionEndHook.js, built by the global setup), run with Node as Claude Code runs it
// when a session ends: `SessionEnd`'s JSON on stdin, the recording folder its one argument. What it records, and how,
// is recording/'s, tested at test/recording/; here, that the built copy records, and exits 0 whatever goes wrong.

// as paths of this computer's: on Windows a URL's own pathname, `/D:/…`, names no file
const built = fileURLToPath(new URL('../../dist/sessionEndHook.js', import.meta.url))
const transcript = fileURLToPath(new URL('../recording/fixtures/transcripts/fork-session/00000000-0000-4000-8000-000000000001.jsonl', import.meta.url))

let dir = ''
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'forecaster-hook-'))
})
afterEach(() => rmSync(dir, { recursive: true, force: true }))

/** Runs the built hook on `stdin` with `args`: its exit status and all it printed. */
function hook(args: readonly string[], stdin: string) {
  const run = spawnSync(process.execPath, [built, ...args], { input: stdin, encoding: 'utf8' })
  return { status: run.status, printed: run.stdout + run.stderr }
}

const sessionEnd = (fields: Record<string, unknown> = {}) =>
  JSON.stringify({
    session_id: '00000000-0000-4000-8000-000000000001',
    transcript_path: transcript,
    cwd: dir,
    hook_event_name: 'SessionEnd',
    reason: 'prompt_input_exit',
    ...fields,
  })

test('given SessionEnd’s stdin, it writes the session’s 3 responses into the folder’s ledger, printing nothing', () => {
  const folder = join(dir, 'recording')

  expect(hook([folder], sessionEnd())).toEqual({ status: 0, printed: '' })
  expect(readFileSync(join(folder, 'usage/2026-12.jsonl'), 'utf8').trimEnd().split('\n')).toHaveLength(3)
})

test('two hooks ending at once on one folder, a session and its fork’s copy, write its 3 responses once', async () => {
  const folder = join(dir, 'recording')
  const copy = transcript.replace(/0001\.jsonl$/, '0002.jsonl')
  const run = (stdin: string) =>
    new Promise<number | null>((resolve) => {
      const child = spawn(process.execPath, [built, folder])
      child.on('close', resolve)
      child.stdin.end(stdin)
    })

  const statuses = await Promise.all([run(sessionEnd()), run(sessionEnd({ session_id: '00000000-0000-4000-8000-000000000002', transcript_path: copy }))])

  expect(statuses).toEqual([0, 0])
  expect(readFileSync(join(folder, 'usage/2026-12.jsonl'), 'utf8').trimEnd().split('\n')).toHaveLength(3)
})

test('with no keychain addon beside it, a session on a team’s ticket notes the token unread for the page, and exits 0', () => {
  const folder = join(dir, 'recording')
  mkdirSync(folder)
  writeFileSync(join(folder, 'teams.json'), JSON.stringify({ version: 1, teams: [{ id: 'team-1', tracker: 'github', repo: 'acme/shop' }] }))
  execFileSync('git', ['init', '-q'], { cwd: dir })
  execFileSync('git', ['config', 'remote.origin.url', 'https://github.com/acme/shop.git'], { cwd: dir })

  expect(hook([folder], sessionEnd())).toEqual({ status: 0, printed: '' })
  expect(JSON.parse(readFileSync(join(folder, 'problems.json'), 'utf8')).tokenUnread).toEqual([
    { team: 'team-1', poster: 'hook', at: expect.any(String), why: expect.stringContaining('The hook’s keychain addon is missing') },
  ])
})

describe('the keychain addon', () => {
  /** What the hook, run in the app's data folder with the addon the app wrote beside it, notes of a token it couldn't read; `disturb` changes the folder first. */
  function noted(disturb: (hookFolder: string) => void = () => {}): string {
    const [base, hookFolder, ledger] = [join(dir, 'recording'), join(dir, 'recording', 'hook'), join(dir, 'recording', 'ledger')]
    for (const folder of [hookFolder, ledger]) mkdirSync(folder, { recursive: true })
    writeFileSync(join(hookFolder, 'sessionEndHook.mjs'), readFileSync(built))
    // no addon loads from this, so the hook's note names the file it tried
    writeFileSync(join(hookFolder, 'keyring.ours.node'), 'ours')
    const written = { [join(hookFolder, 'keyring.ours.node')]: createHash('sha256').update('ours').digest('hex') }
    writeFileSync(join(base, 'hook.json'), JSON.stringify({ version: 1, written, installed: true, found: [] }))
    writeFileSync(join(ledger, 'teams.json'), JSON.stringify({ version: 1, teams: [{ id: 'team-1', tracker: 'github', repo: 'acme/shop' }] }))
    execFileSync('git', ['init', '-q'], { cwd: dir })
    execFileSync('git', ['config', 'remote.origin.url', 'https://github.com/acme/shop.git'], { cwd: dir })
    disturb(hookFolder)
    spawnSync(process.execPath, [join(hookFolder, 'sessionEndHook.mjs'), ledger], { input: sessionEnd() })
    return JSON.parse(readFileSync(join(ledger, 'problems.json'), 'utf8')).tokenUnread[0].why
  }

  test('is the file the app wrote, never another put beside it', () => {
    expect(noted((folder) => writeFileSync(join(folder, 'keyring.another.node'), 'theirs'))).toContain('keyring.ours.node')
  })

  test('changed since the app wrote it: not loaded, and said', () => {
    expect(noted((folder) => writeFileSync(join(folder, 'keyring.ours.node'), 'theirs'))).toContain('isn’t the one Forecaster wrote')
  })

  test('that the app has no record of writing: not loaded', () => {
    expect(noted((folder) => rmSync(join(folder, '..', 'hook.json')))).toContain('The hook’s keychain addon is missing')
  })
})

describe('it exits 0, printing nothing', () => {
  test.each([
    ['a ledger it can’t write, its folder a file', 'a-file', sessionEnd()],
    ['stdin that isn’t JSON', 'recording', '{"session_id'],
    ['stdin naming no transcript', 'recording', sessionEnd({ transcript_path: undefined })],
    ['no folder', undefined, sessionEnd()],
  ])('on %s', (_, folder, stdin) => {
    writeFileSync(join(dir, 'a-file'), '')

    expect(hook(folder === undefined ? [] : [join(dir, folder)], stdin)).toEqual({ status: 0, printed: '' })
  })
})

describe('posting, whatever the tracker answers, the hook ends', () => {
  const PAT = 'github_pat_11AAAAAAA0abcdefghijklmnopqrstuvwxyz'
  const answers: [string, () => Promise<Response>][] = [
    ['accepted', async () => new Response('{}', { status: 201 })],
    ['a 401', async () => new Response('{}', { status: 401 })],
    ['a 403', async () => new Response('{}', { status: 403 })],
    ['a rate limit', async () => new Response('{}', { status: 429 })],
    ['a 404', async () => new Response('{"message":"Not Found"}', { status: 404 })],
    ['a 500', async () => new Response('{}', { status: 500 })],
    ['a network failure', () => Promise.reject(new TypeError('fetch failed'))],
    ['a transport that throws', () => Promise.reject(new Error('boom'))],
  ]

  test.each(answers)('on %s, it resolves having posted the session’s one usage comment once', async (_, answer) => {
    const folder = join(dir, 'recording')
    mkdirSync(folder)
    writeFileSync(join(folder, 'teams.json'), JSON.stringify({ version: 1, teams: [{ id: 'team-1', tracker: 'github', repo: 'acme/shop' }] }))
    execFileSync('git', ['init', '-q'], { cwd: dir })
    execFileSync('git', ['config', 'remote.origin.url', 'https://github.com/acme/shop.git'], { cwd: dir })
    const keychain = memoryKeychain()
    await keychain('forecaster-recording-token', 'team-1').setPassword(JSON.stringify({ version: 1, token: PAT }))
    const posted: string[] = []

    await expect(
      sessionEndHook(
        [folder],
        sessionEnd(),
        () => '2026-12-20T09:00:00.000Z',
        keychain,
        (url) => {
          posted.push(url)
          return answer()
        },
      ),
    ).resolves.toBeUndefined()

    expect(posted).toHaveLength(1)
  })
})

test('a ledger line newer than it reads: it writes nothing, printing nothing, and exits 0', () => {
  const folder = join(dir, 'recording')
  mkdirSync(join(folder, 'usage'), { recursive: true })
  writeFileSync(join(folder, 'usage/2026-11.jsonl'), '{"forecaster.record.version":2}\n')

  expect(hook([folder], sessionEnd())).toEqual({ status: 0, printed: '' })
  expect(readFileSync(join(folder, 'usage/2026-11.jsonl'), 'utf8')).toBe('{"forecaster.record.version":2}\n')
  expect(() => readFileSync(join(folder, 'usage/2026-12.jsonl'))).toThrow()
})
