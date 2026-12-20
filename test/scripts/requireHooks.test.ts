import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, realpathSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

// Runs scripts/requireHooks.ts, Claude Code's PreToolUse hook on Bash (.claude/settings.json), on the input Claude Code
// gives it, in a throwaway repo whose core.hooksPath is husky's `.husky/_`, with a worktree beside it.
const root = fileURLToPath(new URL('../..', import.meta.url))
const script = join(root, 'scripts/requireHooks.ts')

/** This test's directory, holding the repo. */
let dir: string
/** The main checkout, with `.husky/_`. */
let repo: string
/** A worktree of it, with no `.husky/_`. */
let bare: string

const env = { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' }
const git = (cwd: string, ...args: string[]): void => void execFileSync('git', args, { cwd, env, stdio: 'ignore' })

/** Where Claude Code's current directory is: the main checkout, the worktree with no `.husky/_`, or outside any repo. */
type Where = 'repo' | 'bare' | 'outside'

/**
 * The hook's exit code and stderr for a Bash call of `command`, with `BARE` and `REPO` in it standing for the worktree
 * and the main checkout, run with Claude Code's current directory `where`.
 */
function call(command: string, where: Where, hookEnv: NodeJS.ProcessEnv = env): { code: number | null; stderr: string } {
  const cwd = { repo, bare, outside: dir }[where]
  const input = JSON.stringify({
    hook_event_name: 'PreToolUse',
    tool_name: 'Bash',
    tool_input: { command: command.replaceAll('BARE', bare).replaceAll('REPO', repo) },
    cwd,
  })
  const run = spawnSync(process.execPath, [script], { cwd: repo, env: hookEnv, input, encoding: 'utf8' })
  return { code: run.status, stderr: run.stderr }
}

beforeEach(() => {
  dir = realpathSync(mkdtempSync(join(tmpdir(), 'forecaster-require-hooks-')))
  repo = join(dir, 'repo')
  bare = join(repo, '.claude/worktrees/bare')
  git(dir, 'init', '-q', '-b', 'main', 'repo')
  git(repo, '-c', 'user.name=t', '-c', 'user.email=t@e', 'commit', '-q', '--allow-empty', '-m', 'first')
  git(repo, 'config', 'core.hooksPath', '.husky/_')
  mkdirSync(join(repo, '.husky/_'), { recursive: true })
  git(repo, 'worktree', 'add', '-q', '-b', 'work', bare)
})

afterEach(() => {
  rmSync(dir, { recursive: true, force: true })
})

describe('blocks, saying to run npm ci or use npm run worktree, a git command in a worktree with no .husky/_', () => {
  test.each([
    ['commit run there', 'git commit -m x', 'bare'],
    ['push run there', 'git push -u origin work', 'bare'],
    ['merge run there', 'git merge main', 'bare'],
    ['cd into it first', 'cd BARE && git push', 'repo'],
    ['cd into a folder of it', 'cd BARE/src 2>/dev/null; git commit -qm x', 'repo'],
    ['git -C it', 'git -C "BARE" commit -m x', 'repo'],
    ['a git option before the subcommand', 'git -c core.editor=true merge main', 'bare'],
  ] as const)('%s', (_, command, cwd) => {
    mkdirSync(join(bare, 'src'), { recursive: true })
    const { code, stderr } = call(command, cwd)
    expect(code).toBe(2)
    expect(stderr).toContain(bare)
    expect(stderr).toMatch(/npm ci.*npm run worktree/s)
  })
})

describe('lets through', () => {
  test.each([
    ['a push from a checkout with .husky/_', 'git push', 'repo'],
    ['git status in a worktree with no .husky/_', 'git status', 'bare'],
    ['a commit after leaving it', 'cd BARE && git status && cd REPO && git commit -m x', 'bare'],
    ['a command that only mentions git push', 'echo "git push"', 'bare'],
    ['a commit outside any repo', 'git commit -m x', 'outside'],
  ] as const)('%s', (_, command, cwd) => {
    expect(call(command, cwd).code).toBe(0)
  })

  test('a commit in a repo whose hooks are not husky’s, as in the factory’s tree', () => {
    git(repo, 'config', '--unset', 'core.hooksPath')
    expect(call('git commit -m x', 'bare').code).toBe(0)
  })

  test('a commit with HUSKY=0, which turns husky’s hooks off', () => {
    expect(call('git commit -m x', 'bare', { ...env, HUSKY: '0' }).code).toBe(0)
  })

  test('input it cannot read', () => {
    const run = spawnSync(process.execPath, [script], { cwd: repo, env, input: 'not json', encoding: 'utf8' })
    expect(run.status).toBe(0)
  })
})
