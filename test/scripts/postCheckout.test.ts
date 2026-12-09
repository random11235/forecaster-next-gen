import { afterEach, beforeEach, expect, test } from 'vitest'
import { execFileSync, spawnSync } from 'node:child_process'
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

// Runs the post-checkout hook (.husky/post-checkout) as git runs it: from a branch checkout, in a fresh repo whose
// skills-lock.json names one skill, `demo`, that .claude/skills lacks. A stand-in `npx` plays the skills installer:
// like the real one, it rewrites skills-lock.json whether or not it succeeds, and it refuses to clone, so fails, while
// git's GIT_EXEC_PATH is in its environment, as the real one does (simple-git's allowUnsafeExec).
const root = fileURLToPath(new URL('../..', import.meta.url))
const LOCK = `${JSON.stringify({ version: 1, skills: { demo: { source: 'mattpocock/skills', computedHash: 'abc' } } }, null, 2)}\n`

/** This test's directory: the repo, and the stand-in `npx` in bin/. */
let dir: string
/** The repo the hook runs in. */
let repo: string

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

function git(...args: string[]): string {
  return execFileSync('git', args, { cwd: repo, env: env(), encoding: 'utf8' })
}

/** A stand-in installer that rewrites the lockfile, then installs `demo` into .agents/skills, unless it fails. */
function installer({ fails }: { fails: boolean }): void {
  writeFileSync(
    join(dir, 'bin', 'npx'),
    [
      '#!/bin/sh',
      `echo '{"skills":{"demo":{"computedHash":""}}}' > skills-lock.json`,
      fails ? 'exit 1' : '[ -n "$GIT_EXEC_PATH" ] && { echo "Use of GIT_EXEC_PATH is not permitted" >&2; exit 1; }',
      'mkdir -p .agents/skills/demo && echo demo > .agents/skills/demo/SKILL.md',
      '',
    ].join('\n'),
  )
  chmodSync(join(dir, 'bin', 'npx'), 0o755)
}

/** Checks out a new branch, which runs the hook, returning everything it printed. */
function checkout(): string {
  const run = spawnSync('git', ['switch', '-c', 'work'], { cwd: repo, env: env(), encoding: 'utf8' })
  return run.stdout + run.stderr
}

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'forecaster-post-checkout-'))
  repo = join(dir, 'repo')
  mkdirSync(join(dir, 'bin'))
  mkdirSync(repo)
  git('init', '-q', '-b', 'main')
  writeFileSync(join(repo, 'skills-lock.json'), LOCK)
  git('add', '.')
  git('commit', '-qm', 'lock')
  // As husky's runner (.husky/_/h) does: `sh -e`, so a failing command the hook doesn't catch ends it there.
  mkdirSync(join(dir, 'hooks'))
  writeFileSync(join(dir, 'hooks', 'post-checkout'), `#!/bin/sh\nexec sh -e "${join(root, '.husky/post-checkout')}" "$@"\n`)
  chmodSync(join(dir, 'hooks', 'post-checkout'), 0o755)
  git('config', 'core.hooksPath', join(dir, 'hooks'))
})

afterEach(() => {
  rmSync(dir, { recursive: true, force: true })
})

test('a branch checkout restores a missing skill and keeps the committed lockfile', () => {
  installer({ fails: false })

  const output = checkout()

  expect(output).toContain('post-checkout: restored 1 skills')
  expect(existsSync(join(repo, '.claude/skills/demo/SKILL.md'))).toBe(true)
  expect(readFileSync(join(repo, 'skills-lock.json'), 'utf8')).toBe(LOCK)
})

test('a failed restore still keeps the committed lockfile, and says what to run', () => {
  installer({ fails: true })

  const output = checkout()

  expect(output).toContain('post-checkout: skills restore failed; run `npx skills experimental_install`')
  expect(readFileSync(join(repo, 'skills-lock.json'), 'utf8')).toBe(LOCK)
  expect(git('status', '--porcelain')).toBe('')
})
