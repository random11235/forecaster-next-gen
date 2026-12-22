import { join } from 'node:path'
import { readWhole, writeWhole, type FileRead } from './folder.js'
import { readTeams } from './teams.js'

// `removedTokens.json` (ADR 0014): the ids of teams whose recording token is still to be deleted from the keychain, being
// for a repo or Jira site they no longer connect: `{ "version": 1, "teams": [ids] }`. A file of its own, as teams.json
// and problems.json are read strictly and take no more fields. The app alone uses the ids: the hook reads only the version.

const removedFile = (folder: string) => join(folder, 'removedTokens.json')

/** The ids of the teams whose recording tokens are still to be deleted. */
export function readRemovedTokens(folder: string): Promise<FileRead<string[]>> {
  return readWhole(removedFile(folder), ({ teams }) => (Array.isArray(teams) && teams.every((id) => typeof id === 'string') ? teams : undefined))
}

/**
 * The ids still to delete. Where the file is damaged, that is every connected team's: any of their tokens may be an old
 * repo's, and one deleted for nothing is only asked for again.
 */
export async function removedIn(folder: string): Promise<string[]> {
  const read = await readRemovedTokens(folder)
  if (read.status !== 'unreadable') return read.status === 'read' ? read.value : []
  const teams = await readTeams(folder)
  return teams.status === 'read' ? teams.value.map(({ id }) => id) : []
}

/** Writes `ids` over those `before`, where they differ, or over a damaged file, given no `before`. */
export async function writeRemoved(folder: string, before: readonly string[] | undefined, ids: readonly string[]): Promise<void> {
  if (JSON.stringify(ids) !== JSON.stringify(before)) await writeWhole(removedFile(folder), { teams: ids })
}
