import { execFile } from 'node:child_process'
import { stat } from 'node:fs/promises'
import { isAbsolute, join } from 'node:path'
import type { UsageTicket } from '../../cost/usageRecord.js'
import type { RecordingTeam } from './teams.js'

// Which ticket a turn is on (ADR 0010, as #596 proposes to amend it), from its branch by the branch rule of spec #489.
// The branch is read, never kept: only the ticket it names goes on a line.

/** The teams' tickets a session's branches name, given the session's `remote.origin.url`, if it has one. */
export type TicketOf = (branch: string) => UsageTicket | undefined

/**
 * The branch rule for a session whose `origin` is `remote`. On GitHub, where `origin` is a team's connected repo: the
 * branch's first number at its start or after a `/`. Otherwise on Jira, whatever the repo: its first `KEY-123` whose
 * key is a connected project's. A branch naming neither, such as `main` or a detached `HEAD`, names no ticket.
 */
export function ticketRule(teams: readonly RecordingTeam[], remote: string | undefined): TicketOf {
  const repo = remote === undefined ? undefined : githubRepoOf(remote)
  const github = teams.find((team) => team.tracker === 'github' && repo !== undefined && team.repo.toLowerCase() === repo.toLowerCase())
  const jira = teams.flatMap((team) => (team.tracker === 'jira' ? team.projects.map((project) => ({ site: team.site, project })) : []))
  return (branch) => {
    const number = /(?:^|\/)(\d+)/.exec(branch)?.[1]
    if (github?.tracker === 'github' && number !== undefined && /^[1-9]/.test(number)) return { tracker: 'github', project: github.repo, ref: number }
    for (const [, key, issue] of branch.matchAll(/(?<![A-Za-z0-9])([A-Z][A-Z0-9_]+)-([1-9]\d*)/g)) {
      const project = jira.find((one) => one.project === key)
      if (project) return { tracker: 'jira', site: project.site, project: project.project, ref: `${key}-${issue}` }
    }
    return undefined
  }
}

/** Whether `remote` is a GitHub team's connected repo: no other repo's sessions name a GitHub ticket. */
export function connectsRepo(teams: readonly RecordingTeam[], remote: string | undefined): boolean {
  const repo = remote === undefined ? undefined : githubRepoOf(remote)
  return repo !== undefined && teams.some((team) => team.tracker === 'github' && team.repo.toLowerCase() === repo.toLowerCase())
}

/** `owner/repo` of a GitHub remote URL, over HTTPS or SSH; or none, for any other remote. */
function githubRepoOf(remote: string): string | undefined {
  const match = /^(?:https:\/\/(?:[^@/]+@)?|ssh:\/\/git@|git@)github\.com[:/]([\w.-]+)\/([\w.-]+?)(?:\.git)?\/?$/i.exec(remote.trim())
  return match ? `${match[1]}/${match[2]}` : undefined
}

/**
 * The checkout a session that ran in `cwd` was in: `cwd`, while it is there. A worktree Claude Code made and has since
 * removed, `<repo>/.claude/worktrees/<name>`, is read as its repo, which shares its `origin`. Any other folder that is
 * gone, one inside such a worktree too, may have been a clone of another repo, so it gives none, never a guess.
 */
export async function checkoutOf(cwd: string): Promise<string | undefined> {
  if (!isAbsolute(cwd)) return undefined
  if (await isThere(cwd)) return cwd
  const repo = /^(.+)[/\\]\.claude[/\\]worktrees[/\\][^/\\]+[/\\]?$/.exec(cwd)?.[1]
  return repo !== undefined && (await isThere(join(repo, '.git'))) ? repo : undefined
}

/**
 * The `remote.origin.url` of the checkout a session ran in, read with `git config --get` alone, which runs nothing the
 * repo's config names; none where there is no checkout or git gives none. git itself starts in `folder`, the recording
 * folder, as a program is looked for where it starts too (on Windows, always): never in the repo, which may hold a `git` of its own.
 */
export async function originOf(folder: string, cwd: string): Promise<string | undefined> {
  const checkout = await checkoutOf(cwd)
  if (checkout === undefined) return undefined
  return new Promise((resolve) => {
    execFile('git', ['-C', checkout, 'config', '--get', 'remote.origin.url'], { cwd: folder, timeout: 2000 }, (error, stdout) => {
      resolve(error || stdout.trim() === '' ? undefined : stdout.trim())
    })
  })
}

const isThere = (path: string): Promise<boolean> =>
  stat(path).then(
    () => true,
    () => false,
  )
