import { afterEach, beforeEach, expect, test } from 'vitest'
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

// Runs the pre-push hook (.husky/pre-push) in a fresh directory whose package.json gives `npm run check` a stand-in
// that passes or fails, as a push would run it at the root of a clone.
const root = fileURLToPath(new URL('../..', import.meta.url))
const hook = join(root, '.husky/pre-push')

/** This test's stand-in clone. */
let dir: string

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'forecaster-pre-push-'))
})

afterEach(() => {
  rmSync(dir, { recursive: true, force: true })
})

/**
 * Runs the hook with `npm run check` running `check`, returning its exit code and everything it printed. `refs` is its
 * stdin, as git gives it: a line for each ref pushed, `<local ref> <local sha> <remote ref> <remote sha>`.
 */
function push(check: string, refs = ''): { code: number | null; output: string } {
  writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: 'clone', private: true, scripts: { check } }))
  const run = spawnSync('sh', ['-e', hook], { cwd: dir, env: gitEnv, input: refs, encoding: 'utf8' })
  return { code: run.status, output: run.stdout + run.stderr }
}

/** git reading no global config, so the user's own can't change it, and committing as a test author. */
const gitEnv = {
  ...process.env,
  GIT_CONFIG_GLOBAL: '/dev/null',
  GIT_CONFIG_NOSYSTEM: '1',
  GIT_AUTHOR_NAME: 'test',
  GIT_AUTHOR_EMAIL: 'test@example.com',
  GIT_COMMITTER_NAME: 'test',
  GIT_COMMITTER_EMAIL: 'test@example.com',
}

const git = (...args: string[]): string => execFileSync('git', args, { cwd: dir, env: gitEnv, encoding: 'utf8' }).trim()

/** Makes the stand-in clone a git repo with a commit its remote holds, and returns that commit. */
function cloneWithPushedCommit(): string {
  git('init', '-q', '--bare', '-b', 'main', join(dir, 'remote.git'))
  git('init', '-q', '-b', 'main')
  git('remote', 'add', 'origin', join(dir, 'remote.git'))
  git('commit', '-q', '--allow-empty', '-m', 'first')
  git('push', '-q', '--no-verify', 'origin', 'main')
  return git('rev-parse', 'HEAD')
}

test('a push whose checks fail is refused, showing what failed', () => {
  const { code, output } = push('echo "FAIL test/forecast/pace.test.ts" && exit 1')

  expect(code).not.toBe(0)
  expect(output).toContain('FAIL test/forecast/pace.test.ts')
})

test('a push whose checks pass goes ahead', () => {
  const { code } = push('echo all green')

  expect(code).toBe(0)
})

test('a push of commits a remote already holds, like restoring main, goes ahead without running the checks', () => {
  const restored = cloneWithPushedCommit()
  git('commit', '-q', '--allow-empty', '-m', 'second')
  git('push', '-q', '--no-verify', 'origin', 'main')

  const { code, output } = push('exit 1', `refs/heads/main ${restored} refs/heads/main ${git('rev-parse', 'HEAD')}\n`)

  expect(code).toBe(0)
  expect(output).toMatch(/already holds/)
})

test('a push of a commit no remote holds runs the checks, even when it is not the commit checked out', () => {
  cloneWithPushedCommit()
  git('commit', '-q', '--allow-empty', '-m', 'second')
  const unpushed = git('rev-parse', 'HEAD')
  git('reset', '-q', '--hard', 'HEAD~1')

  const { code } = push('exit 1', `refs/heads/work ${unpushed} refs/heads/work ${'0'.repeat(40)}\n`)

  expect(code).not.toBe(0)
})
