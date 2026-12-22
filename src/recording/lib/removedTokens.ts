import { join } from 'node:path'
import { readWhole, writeWhole, type FileRead } from './folder.js'

// `removedTokens.json` (ADR 0014): the ids of teams whose recording token is still to be deleted from the keychain, being
// for a repo or Jira site they no longer connect: `{ "version": 1, "teams": [ids] }`. A file of its own, as teams.json
// and problems.json are read strictly and take no more fields. The app alone uses the ids: the hook reads only the version.

const removedFile = (folder: string) => join(folder, 'removedTokens.json')

/** The ids of the teams whose recording tokens are still to be deleted. */
export function readRemovedTokens(folder: string): Promise<FileRead<string[]>> {
  return readWhole(removedFile(folder), ({ teams }) => (Array.isArray(teams) && teams.every((id) => typeof id === 'string') ? teams : undefined))
}

/** The ids still to delete; none where the file can't be read. */
export async function removedIn(folder: string): Promise<string[]> {
  const read = await readRemovedTokens(folder)
  return read.status === 'read' ? read.value : []
}

/** Writes `ids` over those `before`, where they differ. */
export async function writeRemoved(folder: string, before: readonly string[], ids: readonly string[]): Promise<void> {
  if (JSON.stringify(ids) !== JSON.stringify(before)) await writeWhole(removedFile(folder), { teams: ids })
}
