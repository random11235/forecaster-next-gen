import { afterEach, beforeEach, expect, test } from 'vitest'
import { execFileSync, spawnSync } from 'node:child_process'
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

// Runs scripts/worktree.ts, `npm run worktree`, in a clone of a throwaway bare remote. A stand-in `npm` on PATH records
// where it ran and makes `.husky/_` there, as husky's install does, and git reads no global config.
const root = fileURLToPath(new URL('../..', import.meta.url))
const script = join(root, 'scripts/worktree.ts')

/** This test's directory: the bare remote, the clone and the stand-in `npm`. */
let dir: string
/** The clone the script runs in. */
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

const git = (cwd: string, ...args: string[]): string =>
  execFileSync('git', args, { cwd, env: env(), encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim()

/** Runs the script with `args`, returning its exit code and everything it printed. */
function worktree(...args: string[]): { code: number | null; output: string } {
  const run = spawnSync(process.execPath, [script, ...args], { cwd: clone, env: env(), encoding: 'utf8' })
  return { code: run.status, output: run.stdout + run.stderr }
}

beforeEach(() => {
  dir = realpathSync(mkdtempSync(join(tmpdir(), 'forecaster-worktree-')))
  clone = join(dir, 'clone')
  mkdirSync(join(dir, 'bin'))
  writeFileSync(join(dir, 'bin', 'npm'), `#!/bin/sh\necho "$PWD $*" >> "${dir}/npm.log"\nmkdir -p .husky/_\n`)
  chmodSync(join(dir, 'bin', 'npm'), 0o755)
  git(dir, 'init', '-q', '--bare', '-b', 'main', 'remote.git')
  git(dir, 'clone', '-q', 'remote.git', 'clone')
  writeFileSync(join(clone, 'a.txt'), 'a\n')
  git(clone, 'add', '.')
  git(clone, 'commit', '-qm', 'first')
  git(clone, 'push', '-q', 'origin', 'HEAD:main')
})

afterEach(() => {
  rmSync(dir, { recursive: true, force: true })
})

test('makes .claude/worktrees/<branch-slug> on a new branch from the fetched origin/main, and runs npm ci there', () => {
  const other = join(dir, 'other')
  git(dir, 'clone', '-q', 'remote.git', 'other')
  git(other, 'commit', '-q', '--allow-empty', '-m', 'pushed elsewhere')
  git(other, 'push', '-q', 'origin', 'HEAD:main')

  const { code } = worktree('fix/some-thing')

  const made = join(clone, '.claude/worktrees/fix-some-thing')
  expect(code).toBe(0)
  expect(git(made, 'branch', '--show-current')).toBe('fix/some-thing')
  expect(git(made, 'rev-parse', 'HEAD')).toBe(git(other, 'rev-parse', 'HEAD'))
  expect(readFileSync(join(dir, 'npm.log'), 'utf8')).toBe(`${made} ci\n`)
  expect(existsSync(join(made, '.husky/_'))).toBe(true)
})

test('branches from the base given', () => {
  git(clone, 'switch', '-qc', 'spec/9')
  git(clone, 'commit', '-q', '--allow-empty', '-m', 'spec work')

  expect(worktree('ticket/10', 'spec/9').code).toBe(0)

  expect(git(join(clone, '.claude/worktrees/ticket-10'), 'rev-parse', 'HEAD')).toBe(git(clone, 'rev-parse', 'spec/9'))
})

test('made from inside a worktree, puts the new one under the main checkout', () => {
  worktree('first')

  const run = spawnSync(process.execPath, [script, 'second'], { cwd: join(clone, '.claude/worktrees/first'), env: env(), encoding: 'utf8' })

  expect(run.status).toBe(0)
  expect(existsSync(join(clone, '.claude/worktrees/second'))).toBe(true)
})

test('refuses a branch that already exists, saying so', () => {
  git(clone, 'branch', 'taken')

  const { code, output } = worktree('taken')

  expect(code).not.toBe(0)
  expect(output).toMatch(/branch taken already exists/)
  expect(existsSync(join(clone, '.claude/worktrees/taken'))).toBe(false)
})

test('refuses a path that already exists, saying so', () => {
  mkdirSync(join(clone, '.claude/worktrees/taken'), { recursive: true })

  const { code, output } = worktree('taken')

  expect(code).not.toBe(0)
  expect(output).toMatch(/\.claude\/worktrees\/taken already exists/)
})

test('with no branch, says how to call it', () => {
  const { code, output } = worktree()

  expect(code).not.toBe(0)
  expect(output).toMatch(/npm run worktree -- <branch> \[base\]/)
})
