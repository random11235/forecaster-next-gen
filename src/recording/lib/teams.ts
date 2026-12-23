import { join } from 'node:path'
import { readWhole, writeWhole, type FileRead } from './folder.js'

// `teams.json` (spec #489): each team's connected repo, or its Jira site, cloud id and project keys, which the app
// writes from its connections and the hook reads to tell a session's tickets. Written whole, `"version": 1`.

/** A team as recording knows it: what its tickets are named by, and, for Jira, the cloud id its comments post through. */
export type RecordingTeam =
  | { id: string; tracker: 'github'; /** `owner/repo` */ repo: string }
  | { id: string; tracker: 'jira'; /** `acme.atlassian.net` */ site: string; cloudId: string; /** Project keys. */ projects: string[] }

const teamsFile = (folder: string) => join(folder, 'teams.json')

export const writeTeams = (folder: string, teams: readonly RecordingTeam[]): Promise<void> => writeWhole(teamsFile(folder), { teams })

/** The teams written; none, before the app writes any. */
export function readTeams(folder: string): Promise<FileRead<RecordingTeam[]>> {
  return readWhole(teamsFile(folder), (fields) => {
    const { teams } = fields
    if (Object.keys(fields).length !== 2 || !Array.isArray(teams) || !teams.every(isTeam)) return undefined
    return teams
  })
}

function isTeam(value: unknown): value is RecordingTeam {
  if (typeof value !== 'object' || value === null) return false
  const team = value as Record<string, unknown>
  const keys = Object.keys(team).sort().join()
  const text = (key: string) => typeof team[key] === 'string' && team[key] !== ''
  if (team.tracker === 'github') return keys === 'id,repo,tracker' && text('id') && /^[\w.-]+\/[\w.-]+$/.test(String(team.repo))
  return (
    team.tracker === 'jira' &&
    keys === 'cloudId,id,projects,site,tracker' &&
    text('id') &&
    text('cloudId') &&
    /^[A-Za-z0-9.-]+$/.test(String(team.site)) &&
    Array.isArray(team.projects) &&
    team.projects.every((project) => typeof project === 'string' && /^[A-Z][A-Z0-9_]+$/.test(project))
  )
}
