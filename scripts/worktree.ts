// `npm run worktree -- <branch> [base]`: the one way to make a worktree (AGENTS.md). It makes
// `.claude/worktrees/<branch-slug>` under the main checkout, on a new branch from `base` (origin/main by default,
// fetched first), then runs `npm ci` there. git finds hooks through husky's core.hooksPath, `.husky/_`, which `npm ci`
// creates and git ignores, so a worktree made with plain `git worktree add` runs no pre-commit or pre-push hook.
import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'

function fail(message: string): never {
  console.error(`worktree: ${message}`)
  process.exit(1)
}

const git = (...args: string[]): string => execFileSync('git', args, { encoding: 'utf8' }).trim()

const [branch, base = 'origin/main'] = process.argv.slice(2)
if (!branch) fail('name the branch: npm run worktree -- <branch> [base]')

const main = dirname(git('rev-parse', '--path-format=absolute', '--git-common-dir'))
const path = join(main, '.claude/worktrees', branch.replaceAll('/', '-'))
if (existsSync(path)) fail(`${relative(main, path)} already exists: pick another branch name, or remove it with git worktree remove`)
if (git('branch', '--list', branch) !== '') fail(`branch ${branch} already exists: pick another name, or check it out in a worktree yourself`)

if (base.startsWith('origin/')) execFileSync('git', ['fetch', '-q', 'origin', base.slice('origin/'.length)], { stdio: 'inherit' })
execFileSync('git', ['worktree', 'add', '-b', branch, path, base], { stdio: 'inherit' })
execFileSync('npm', ['ci'], { cwd: path, stdio: 'inherit' })
if (!existsSync(join(path, '.husky/_'))) fail(`npm ci made no .husky/_ in ${path}, so git's hooks won't run there`)
console.log(`worktree: ${path} is on ${branch} from ${base}, with its hooks installed`)
