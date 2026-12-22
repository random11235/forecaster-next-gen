import type { RecordingTokens } from '../../secrets/recordingToken.js'
import { isTeams, type Queued } from './exportQueue.js'
import { inTurn } from './folder.js'
import { noteTokenReads, readProblems, type PostTry, type TicketRefusal, type TokenUnread } from './problems.js'
import { removedIn, writeRemoved } from './removedTokens.js'
import { readTeams, type RecordingTeam } from './teams.js'

// The recording token, as recording/ keeps and reads it (spec #489, ADR 0014): saved from the page, for a team
// teams.json names, only where it is the kind of token the team's tracker takes and not the connection's own; read by
// the hook when its team has usage comments waiting, each failure noted in problems.json for the page.

/** A recording token as the page's form gives it: the team, the token, and, for Jira, its account's email. */
export interface TokenGiven {
  team: string
  token: string
  email?: string
  /** The team's connection's own token, which is refused as a recording token; none where there is none. */
  connectionToken?: string
}

/** What saving came to: saved; refused, and why; or the keychain failed. */
export type TokenSaved = { status: 'saved' } | { status: 'refused' | 'failed'; why: string }

/**
 * A team's posting, as the page shows it: whether its token is saved, and the hook's last failed read of it; how many
 * of its usage comments wait to post, each a ticket refused with the tracker's answer, and the last try at posting by
 * either poster.
 */
export interface TeamPosting {
  team: RecordingTeam
  token: 'saved' | 'none' | { failed: string }
  hookUnread?: Pick<TokenUnread, 'at' | 'why'>
  /** Comments waiting that no ticket refused. */
  waiting: number
  refused: Omit<TicketRefusal, 'team'>[]
  lastTry?: Omit<PostTry, 'team'>
}

type Clocked = { folder: string; now: () => string; tokens: RecordingTokens }

/**
 * Saves a team's recording token, or refuses it, saying why. The token is never quoted back. Where the token of the repo
 * the team was on before is still to be deleted, that is called off before the new one is written in its place, so no
 * deletion takes the new one, and put back where the write fails.
 */
export async function saveToken({ folder, now, tokens }: Clocked, given: TokenGiven): Promise<TokenSaved> {
  const teams = await readTeams(folder)
  const team = teams.status === 'read' ? teams.value.find(({ id }) => id === given.team) : undefined
  if (!team) return { status: 'refused', why: 'That team isn’t connected to a tracker, so it has no tickets to post to.' }
  const token = given.token.trim()
  const email = given.email?.trim() ?? ''
  const why = refusal(team, token, email, given.connectionToken)
  if (why) return { status: 'refused', why }
  const old = (await removedIn(folder)).includes(team.id)
  try {
    if (old) {
      // deleted now if the keychain lets it, so a stop before the new one is written leaves none
      await tokens.delete(team.id).catch(() => undefined)
      if (!(await noteRemoved({ folder, now }, team.id, false))) return { status: 'failed', why: 'Recording is busy on this computer. Try again in a moment.' }
    }
    await tokens.save(team.id, { token, ...(team.tracker === 'jira' && { email }) })
  } catch (error) {
    if (old) await noteRemoved({ folder, now }, team.id, true)
    return { status: 'failed', why: (error as Error).message }
  }
  // saved anew, the hook's last failed read is the old token's: its next read says how this one goes
  await inTurn(folder, now, () => noteTokenReads(folder, [{ team: team.id }]))
  return { status: 'saved' }
}

/** Notes that `team`'s token is still to be deleted, or is no longer; none where another reader holds the folder throughout. */
const noteRemoved = ({ folder, now }: Omit<Clocked, 'tokens'>, team: string, still: boolean) =>
  inTurn(folder, now, async () => {
    const before = await removedIn(folder)
    const others = before.filter((id) => id !== team)
    await writeRemoved(folder, before, still ? [...others, team] : others)
  })

/** Why a token isn't kept as `team`'s recording token; none where it is. */
function refusal(team: RecordingTeam, token: string, email: string, connectionToken: string | undefined): string | undefined {
  if (token === '') return 'Paste the token first.'
  if (connectionToken !== undefined && token === connectionToken.trim()) {
    return 'It’s the token your connection uses, which stays read-only and never posts. Make a separate token for recording.'
  }
  if (team.tracker === 'github' && !/^github_pat_\w+$/.test(token)) {
    return 'It isn’t a fine-grained token. Those start with github_pat_. A classic token (ghp_) or gh’s sign-in token (gho_) reaches every repo you can, so Forecaster won’t keep one.'
  }
  if (team.tracker === 'jira' && !/^[^\s@]+@[^\s@]+$/.test(email))
    return 'Give the email of the Atlassian account the token is for: Jira takes the two together.'
  return undefined
}

/** Each team teams.json names, with its recording token's state and the hook's last failed read of it, and its comments `queue` holds. */
export async function teamPostings({ folder, tokens }: Omit<Clocked, 'now'>, queue: readonly Queued[]): Promise<TeamPosting[]> {
  const teams = await readTeams(folder)
  if (teams.status !== 'read') return []
  const [problems, removed] = [await readProblems(folder), await removedIn(folder)]
  const { tokenUnread, tries, refused } = problems.status === 'read' ? problems.value : { tokenUnread: [], tries: [], refused: [] }
  return Promise.all(
    teams.value.map(async (team): Promise<TeamPosting> => {
      // a token still to be deleted is for the repo the team was on before, so the team has none
      const old = removed.includes(team.id)
      const read = old ? { status: 'none' as const } : await tokens.read(team.id)
      const last = old ? undefined : tokenUnread.find((one) => one.team === team.id && one.poster === 'hook')
      const ours = queue.filter((one) => isTeams(one, team))
      const refusals = refused.filter((one) => one.team === team.id && ours.some(({ runId }) => runId === one.runId))
      const lastTry = tries.filter((one) => one.team === team.id).sort((a, b) => b.at.localeCompare(a.at))[0]
      return {
        team,
        token: read.status === 'read' ? 'saved' : read.status === 'none' ? 'none' : { failed: read.why },
        ...(last && { hookUnread: { at: last.at, why: last.why } }),
        waiting: ours.length - refusals.length,
        refused: refusals.map(({ team: _, ...refusal }) => refusal),
        ...(lastTry && { lastTry: (({ team: _, ...rest }) => rest)(lastTry) }),
      }
    }),
  )
}
