import type { RecordingTokens } from '../../secrets/recordingToken.js'
import { isTeams, type Queued } from './exportQueue.js'
import { inTurn } from './folder.js'
import { noteProblems, noteTokenReads } from './problems.js'
import { shownTicket } from './posting.js'
import { readRemovedTokens, removedIn, writeRemoved } from './removedTokens.js'
import { readTeams, writeTeams, type RecordingTeam } from './teams.js'

// What a team, or a team's repo, no longer connected leaves behind (spec #489, the outbox; ADR 0014). Its recording
// token is deleted from the keychain, as is that of a team connected to another repo since, the token being for the old
// one; a token the keychain won't delete is tried again until it does (`removedTokens.ts`). Its usage comments wait in
// the queue, posting nowhere, until the repo is connected again or the page removes them.

type Clocked = { folder: string; now: () => string; tokens: RecordingTokens }

/** What is left behind: how many recording tokens the keychain still holds, or may, and each comment no connected team posts. */
export interface Disconnected {
  tokens: number
  /** Each comment's run id, and its ticket as shown: `acme/shop#214`. */
  comments: { runId: string; ticket: string }[]
}

/**
 * Writes the teams connected now, in one of the folder's turns, after noting each whose recording token is to go, being
 * no longer connected, or connected to another repo or site: a stop between the two loses none. The last try at posting
 * there is forgotten. One noted stays noted, so a team keeps its token only if connected again to the repo it had while
 * `left` still holds it: the teams disconnected since recording was opened, as the file doesn't say which repo a token
 * is for. Where either file is damaged, nothing says which repo any team's token is for, so all are noted: a good one
 * is asked for again, and none posts to another repo. A file a newer app wrote leaves all as it is.
 */
export async function setTeams(folder: string, teams: readonly RecordingTeam[], left: Map<string, RecordingTeam>): Promise<void> {
  const [last, removed] = [await readTeams(folder), await readRemovedTokens(folder)]
  if (last.status === 'newer' || removed.status === 'newer') return
  const before = last.status === 'read' ? last.value : []
  const pending = removed.status === 'read' ? removed.value : []
  const damaged = last.status === 'unreadable' || removed.status === 'unreadable'
  const gone = before.filter((one) => !teams.some((team) => sameTracker(team, one)))
  const back = teams.filter((team) => {
    const was = left.get(team.id)
    return !damaged && was !== undefined && sameTracker(team, was)
  })
  const ids = new Set([...pending, ...[...gone, ...(damaged ? teams : [])].map(({ id }) => id)])
  for (const { id } of back) ids.delete(id)
  await writeRemoved(folder, removed.status === 'unreadable' ? undefined : pending, [...ids])
  await writeTeams(folder, teams)
  // a token already to go isn't the repo's the team was on last
  for (const one of gone) if (!damaged && !pending.includes(one.id)) left.set(one.id, one)
  for (const { id } of teams) left.delete(id)
  if (gone.length > 0) await noteProblems(folder, { moved: gone.map(({ id }) => id) })
}

/** Whether two are one team on one repo, whatever its letters' case, as GitHub's are; or on one Jira site: its projects may differ. */
function sameTracker(a: RecordingTeam, b: RecordingTeam): boolean {
  if (a.id !== b.id) return false
  if (a.tracker === 'github') return b.tracker === 'github' && a.repo.toLowerCase() === b.repo.toLowerCase()
  return b.tracker === 'jira' && a.site === b.site && a.cloudId === b.cloudId
}

/**
 * Deletes each recording token noted to go, with what was noted of its reads and tries: why each the keychain wouldn't
 * delete wasn't, which the next call tries again. All are asked for at once, so a keychain that answers none costs one wait.
 */
export async function deleteRemovedTokens({ folder, now, tokens }: Clocked): Promise<string[]> {
  const pending = await removedIn(folder)
  const failed: string[] = []
  const kept = new Set<string>()
  const asked = pending.map((team) =>
    tokens.delete(team).catch((error: Error) => {
      failed.push(error.message)
      kept.add(team)
    }),
  )
  await Promise.all(asked)
  const deleted = pending.filter((team) => !kept.has(team))
  if (deleted.length === 0) return failed
  await inTurn(folder, now, async () => {
    const before = await removedIn(folder)
    await writeRemoved(
      folder,
      before,
      before.filter((id) => !deleted.includes(id)),
    )
    await noteTokenReads(
      folder,
      deleted.map((team) => ({ team })),
    )
  })
  return failed
}

/** What is left behind, of the comments `queue` holds; a token the keychain says it doesn't hold isn't. */
export async function disconnected({ folder, tokens }: Omit<Clocked, 'now'>, queue: readonly Queued[]): Promise<Disconnected> {
  // a damaged file names no token the keychain wouldn't delete
  const removed = await readRemovedTokens(folder)
  const held = await Promise.all((removed.status === 'read' ? removed.value : []).map(async (id) => (await tokens.read(id)).status !== 'none'))
  const teams = await readTeams(folder)
  // where teams.json can't be read, nothing says which repos are connected
  const known = teams.status === 'read' ? teams.value : undefined
  const orphans = known ? queue.filter((one) => !known.some((team) => isTeams(one, team))) : []
  return { tokens: held.filter(Boolean).length, comments: orphans.map(({ runId, ticket }) => ({ runId, ticket: shownTicket(ticket) })) }
}
