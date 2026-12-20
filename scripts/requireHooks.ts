// Claude Code's PreToolUse hook on Bash (.claude/settings.json). git finds hooks through husky's core.hooksPath,
// `.husky/_`, which `npm ci` creates and git ignores, so in a worktree where no install has run, `git commit`, `git push`
// and `git merge` skip the pre-commit, pre-merge-commit and pre-push checks without a word. This blocks those commands
// there (exit 2, its stderr the reason Claude reads), and lets everything else through: a checkout with `.husky/_`, a
// repo whose hooks aren't husky's (the factory's tree), HUSKY=0, and input it can't read.
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { isAbsolute, join, resolve } from 'node:path'

/** A git command that runs a hook, and the options git may take before it, `-C <dir>` among them. */
const GIT = /^(?:\w+=\S*\s+)*git((?:\s+(?:-C|-c)\s+\S+|\s+--?[\w-]+(?:=\S+)?)*)\s+(commit|push|merge)\b/

const unquote = (word: string): string => word.replace(/^(['"])(.*)\1$/, '$2')

/** Each directory a hooked git command in `command` runs in, following `cd` and `git -C` from `cwd`. */
export function hookedDirs(command: string, cwd: string): string[] {
  const dirs: string[] = []
  let here = cwd
  for (const part of command.split(/&&|\|\||[;|\n]/).map((each) => each.trim())) {
    const cd = /^cd\s+("[^"]*"|'[^']*'|[^\s<>]+)/.exec(part)
    if (cd?.[1]) here = resolve(here, unquote(cd[1]))
    const git = GIT.exec(part)
    if (!git) continue
    const into = /-C\s+(\S+)/.exec(git[1] ?? '')?.[1]
    dirs.push(into ? resolve(here, unquote(into)) : here)
  }
  return dirs
}

/** The top of the worktree at `dir` when its core.hooksPath is a relative path missing there, else nothing. */
export function missingHooks(dir: string): string | undefined {
  const read = (...args: string[]): string | undefined => {
    try {
      return execFileSync('git', ['-C', dir, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim()
    } catch {
      return undefined
    }
  }
  const hooksPath = read('config', 'core.hooksPath')
  if (!hooksPath || isAbsolute(hooksPath)) return undefined
  const top = read('rev-parse', '--show-toplevel')
  return top && !existsSync(join(top, hooksPath)) ? top : undefined
}

function main(): void {
  if (process.env.HUSKY === '0') return
  let input: { tool_input?: { command?: unknown }; cwd?: unknown }
  try {
    input = JSON.parse(readFileSync(0, 'utf8')) as typeof input
  } catch {
    return
  }
  const command = input.tool_input?.command
  if (typeof command !== 'string') return
  const cwd = typeof input.cwd === 'string' ? input.cwd : process.cwd()
  for (const dir of hookedDirs(command, cwd)) {
    if (!existsSync(dir)) continue
    const top = missingHooks(dir)
    if (!top) continue
    console.error(
      `${top} has no .husky/_, so git would run this commit, push or merge without the repo's hooks (pre-commit, pre-push). ` +
        `Run \`npm ci\` in ${top} to install them, then try again; make new worktrees with \`npm run worktree -- <branch> [base]\`.`,
    )
    process.exit(2)
  }
}

main()
