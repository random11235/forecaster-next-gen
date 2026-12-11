import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { execFileSync } from 'node:child_process'
import { chmodSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

// Runs scripts/finishWork.sh, Claude Code's Stop hook, in a clone of a throwaway bare remote. A stand-in `gh` on PATH
// says whether the session holds a GitHub token, and git reads no global config, so the user's own can't change it.
const root = fileURLToPath(new URL('../..', import.meta.url))
const script = join(root, 'scripts/finishWork.sh')

/** This test's directory: the bare remote, the clone and the stand-in `gh`. */
let dir: string
/** The clone the hook runs in. */
let clone: string

const env = (): NodeJS.ProcessEnv => ({
  ...process.env,
  PATH: `${join(dir, 'bin')}:${process.env.PATH ?? ''}`,
  GIT_CONFIG_GLOBAL: '/dev/null',
  GIT_CONFIG_NOSYSTEM: '1',
  GIT_AUTHOR_NAME: 'test',
  GIT_AUTHOR_EMAIL: 'test@example.com',
  GIT_COMMITTER_NAME: 'test',
  GIT_COMMITTER_EMAIL: 'test@example.com',
})

function git(...args: string[]): void {
  execFileSync('git', args, { cwd: clone, env: env(), stdio: 'ignore' })
}

/** A stand-in `gh` whose `auth token` succeeds when the session holds a token, and fails when it doesn't. */
function ghToken(held: boolean): void {
  writeFileSync(join(dir, 'bin', 'gh'), `#!/bin/sh\nexit ${held ? 0 : 1}\n`)
  chmodSync(join(dir, 'bin', 'gh'), 0o755)
}

/** The hook's output on stopping, given its stdin; empty when it lets the stop through. */
function stop(input: object = { stop_hook_active: false }): string {
  return execFileSync(script, { cwd: clone, env: env(), input: JSON.stringify(input), encoding: 'utf8' })
}

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'forecaster-finish-'))
  clone = join(dir, 'clone')
  mkdirSync(join(dir, 'bin'))
  ghToken(true)
  execFileSync('git', ['init', '-q', '--bare', '-b', 'main', join(dir, 'remote.git')], { env: env() })
  execFileSync('git', ['clone', '-q', join(dir, 'remote.git'), clone], { env: env(), stdio: 'ignore' })
  writeFileSync(join(clone, 'a.txt'), 'a\n')
  git('add', '.')
  git('commit', '-qm', 'first')
  git('push', '-q', 'origin', 'HEAD:main')
})

afterEach(() => {
  rmSync(dir, { recursive: true, force: true })
})

describe('on a branch other than main', () => {
  beforeEach(() => git('switch', '-qc', 'work'))

  test('blocks a stop with uncommitted work, saying to commit, push and open the PR', () => {
    writeFileSync(join(clone, 'b.txt'), 'b\n')
    const out = JSON.parse(stop()) as { decision: string; reason: string }
    expect(out.decision).toBe('block')
    expect(out.reason).toMatch(/uncommitted changes/)
    expect(out.reason).toMatch(/commit.*push.*PR/s)
  })

  test('blocks a stop with commits no remote branch holds', () => {
    writeFileSync(join(clone, 'b.txt'), 'b\n')
    git('add', '.')
    git('commit', '-qm', 'second')
    const out = JSON.parse(stop()) as { decision: string; reason: string }
    expect(out.decision).toBe('block')
    expect(out.reason).toMatch(/1 commit no remote branch holds/)
  })

  test('lets the stop through once the work is pushed', () => {
    writeFileSync(join(clone, 'b.txt'), 'b\n')
    git('add', '.')
    git('commit', '-qm', 'second')
    git('push', '-q', '-u', 'origin', 'work')
    expect(stop()).toBe('')
  })

  test('lets a fresh branch with nothing new stop', () => {
    expect(stop()).toBe('')
  })

  test('lets the second stop in a row through, so a turn that asks the user something can end', () => {
    writeFileSync(join(clone, 'b.txt'), 'b\n')
    expect(stop({ stop_hook_active: true })).toBe('')
  })

  test('blocks a session once for work it has been told of, so work it did not make nags it once, not every turn', () => {
    const session = { stop_hook_active: false, session_id: 'session-1' }
    writeFileSync(join(clone, 'b.txt'), 'b\n')
    git('add', '.')
    git('commit', '-qm', 'second')
    expect(JSON.parse(stop(session))).toMatchObject({ decision: 'block' })

    expect(stop(session)).toBe('')
    expect(JSON.parse(stop({ ...session, session_id: 'session-2' }))).toMatchObject({ decision: 'block' })
  })

  test('blocks the same session again once its work changes', () => {
    const session = { stop_hook_active: false, session_id: 'session-1' }
    writeFileSync(join(clone, 'b.txt'), 'b\n')
    expect(JSON.parse(stop(session))).toMatchObject({ decision: 'block' })

    writeFileSync(join(clone, 'b.txt'), 'b, edited\n')
    expect(JSON.parse(stop(session))).toMatchObject({ decision: 'block' })
    git('add', '.')
    git('commit', '-qm', 'second')
    expect(JSON.parse(stop(session))).toMatchObject({ decision: 'block' })
  })

  test('lets a session with no GitHub token stop, as the factory pushes for its agent', () => {
    ghToken(false)
    writeFileSync(join(clone, 'b.txt'), 'b\n')
    expect(stop()).toBe('')
  })
})

test('lets a stop on main through, whatever is uncommitted', () => {
  writeFileSync(join(clone, 'b.txt'), 'b\n')
  expect(stop()).toBe('')
})
