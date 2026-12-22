import { join } from 'node:path'
import type { RecordingTokens } from '../../secrets/recordingToken.js'
import { isTeams, type Queued } from './exportQueue.js'
import { inTurn, readWhole, writeWhole, type FileRead } from './folder.js'
import { noteProblems, noteTokenReads } from './problems.js'
import { shownTicket } from './posting.js'
import { readTeams, writeTeams, type RecordingTeam } from './teams.js'

// What a team, or a team's repo, no longer connected leaves behind (spec #489, the outbox; ADR 0014). Its recording
// token is deleted from the keychain; one the keychain won't delete is tried again until it does, its team's id kept
// in `removedTokens.json` meanwhile: `{ "version": 1, "teams": [ids] }`, a file of its own, as teams.json and
// problems.json are read strictly and take no more fields. Its usage comments wait in the queue, posting nowhere, until
// the repo is connected again or the page removes them.

type Clocked = { folder: string; now: () => string; tokens: RecordingTokens }

/** What is left behind: how many recording tokens the keychain still holds, or may, and each comment no connected team posts. */
export interface Disconnected {
  tokens: number
  /** Each comment's run id, and its ticket as shown: `acme/shop#214`. */
  comments: { runId: string; ticket: string }[]
}

const removedFile = (folder: string) => join(folder, 'removedTokens.json')

/** The ids of the teams whose recording tokens are still to be deleted. */
export function readRemovedTokens(folder: string): Promise<FileRead<string[]>> {
  return readWhole(removedFile(folder), ({ teams }) => (Array.isArray(teams) && teams.every((id) => typeof id === 'string') ? teams : undefined))
}

/** The ids still to delete; none where the file can't be read. */
async function removedIn(folder: string): Promise<string[]> {
  const read = await readRemovedTokens(folder)
  return read.status === 'read' ? read.value : []
}

async function writeRemoved(folder: string, before: readonly string[], ids: readonly string[]): Promise<void> {
  if (JSON.stringify(ids) !== JSON.stringify(before)) await writeWhole(removedFile(folder), { teams: ids })
}

/**
 * Writes the teams connected now, in one of the folder's turns, after noting each no longer connected, whose recording
 * token is to go, so a stop between the two loses none. A team connected again keeps its token. The last try at posting
 * to a repo its team no longer connects is forgotten. A file a newer app wrote leaves all as it is.
 */
export async function setTeams(folder: string, teams: readonly RecordingTeam[]): Promise<void> {
  const [last, removed] = [await readTeams(folder), await readRemovedTokens(folder)]
  if (last.status === 'newer' || removed.status === 'newer') return
  const before = last.status === 'read' ? last.value : []
  const pending = removed.status === 'read' ? removed.value : []
  const connected = new Set(teams.map(({ id }) => id))
  const ids = new Set([...pending, ...before.map(({ id }) => id)].filter((id) => !connected.has(id)))
  await writeRemoved(folder, pending, [...ids])
  await writeTeams(folder, teams)
  const moved = before.filter((one) => !teams.some((team) => sameTracker(team, one))).map(({ id }) => id)
  if (moved.length > 0) await noteProblems(folder, { moved })
}

/** Whether two are one team on one repo, or one Jira site: its Jira projects may differ. */
const sameTracker = (a: RecordingTeam, b: RecordingTeam): boolean =>
  JSON.stringify({ ...a, projects: undefined }) === JSON.stringify({ ...b, projects: undefined })

/**
 * Deletes the recording token of each team no longer connected, with what was noted of it: why each the keychain
 * wouldn't delete wasn't, which the next call tries again.
 */
export async function deleteRemovedTokens({ folder, now, tokens }: Clocked): Promise<string[]> {
  const failed: string[] = []
  for (const team of await removedIn(folder)) {
    try {
      await tokens.delete(team)
    } catch (error) {
      failed.push((error as Error).message)
      continue
    }
    await inTurn(folder, now, async () => {
      const pending = await removedIn(folder)
      await writeRemoved(
        folder,
        pending,
        pending.filter((id) => id !== team),
      )
      await noteTokenReads(folder, [{ team }])
    })
  }
  return failed
}

/** What is left behind, of the comments `queue` holds; a token the keychain says it doesn't hold isn't. */
export async function disconnected({ folder, tokens }: Omit<Clocked, 'now'>, queue: readonly Queued[]): Promise<Disconnected> {
  const held = await Promise.all((await removedIn(folder)).map(async (id) => (await tokens.read(id)).status !== 'none'))
  const teams = await readTeams(folder)
  // where teams.json can't be read, nothing says which repos are connected
  const known = teams.status === 'read' ? teams.value : undefined
  const orphans = known ? queue.filter((one) => !known.some((team) => isTeams(one, team))) : []
  return { tokens: held.filter(Boolean).length, comments: orphans.map(({ runId, ticket }) => ({ runId, ticket: shownTicket(ticket) })) }
}
