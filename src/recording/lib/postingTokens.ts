import type { RecordingTokens } from '../../secrets/recordingToken.js'
import type { Queued } from './exportQueue.js'
import { inTurn } from './folder.js'
import { noteTokenReads, readProblems, type PostTry, type TicketRefusal, type TokenUnread } from './problems.js'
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

/** What deleting came to: deleted, or there was none; or the keychain failed. */
export type TokenDeleted = { status: 'deleted' } | { status: 'failed'; why: string }

type Clocked = { folder: string; now: () => string; tokens: RecordingTokens }

/** Saves a team's recording token, or refuses it, saying why. The token is never quoted back. */
export async function saveToken({ folder, now, tokens }: Clocked, given: TokenGiven): Promise<TokenSaved> {
  const teams = await readTeams(folder)
  const team = teams.status === 'read' ? teams.value.find(({ id }) => id === given.team) : undefined
  if (!team) return { status: 'refused', why: 'That team isn’t connected to a tracker, so it has no tickets to post to.' }
  const token = given.token.trim()
  const email = given.email?.trim() ?? ''
  const why = refusal(team, token, email, given.connectionToken)
  if (why) return { status: 'refused', why }
  try {
    await tokens.save(team.id, { token, ...(team.tracker === 'jira' && { email }) })
  } catch (error) {
    return { status: 'failed', why: (error as Error).message }
  }
  // saved anew, the hook's last failed read is the old token's: its next read says how this one goes
  await inTurn(folder, now, () => noteTokenReads(folder, [{ team: team.id }]))
  return { status: 'saved' }
}

/**
 * Deletes a team's recording token, whether or not teams.json still names the team, and what was noted of it. The
 * team's usage comments stay in the queue, posting nothing until a token is saved again.
 */
export async function deleteToken({ folder, now, tokens }: Clocked, team: string): Promise<TokenDeleted> {
  try {
    await tokens.delete(team)
  } catch (error) {
    return { status: 'failed', why: (error as Error).message }
  }
  await inTurn(folder, now, () => noteTokenReads(folder, [{ team }]))
  return { status: 'deleted' }
}

/** Why a token isn't kept as `team`'s recording token; none where it is. */
function refusal(team: RecordingTeam, token: string, email: string, connectionToken: string | undefined): string | undefined {
  if (token === '') return 'Paste the token first.'
  if (connectionToken !== undefined && token === connectionToken.trim()) {
    return 'That’s your connection’s own token, which stays read-only and never posts. Make a token of its own for recording.'
  }
  if (team.tracker === 'github' && !/^github_pat_\w+$/.test(token)) {
    return 'That isn’t a fine-grained token: those start github_pat_. A classic token (ghp_) or gh’s sign-in (gho_) reaches every repo you can, so Forecaster won’t keep one.'
  }
  if (team.tracker === 'jira' && !/^[^\s@]+@[^\s@]+$/.test(email))
    return 'Give the email of the Atlassian account the token is for: Jira takes the two together.'
  return undefined
}

/** Each team teams.json names, with its recording token's state and the hook's last failed read of it, and its comments `queue` holds. */
export async function teamPostings({ folder, tokens }: Omit<Clocked, 'now'>, queue: readonly Queued[]): Promise<TeamPosting[]> {
  const teams = await readTeams(folder)
  if (teams.status !== 'read') return []
  const problems = await readProblems(folder)
  const { tokenUnread, tries, refused } = problems.status === 'read' ? problems.value : { tokenUnread: [], tries: [], refused: [] }
  return Promise.all(
    teams.value.map(async (team): Promise<TeamPosting> => {
      const read = await tokens.read(team.id)
      const last = tokenUnread.find((one) => one.team === team.id && one.poster === 'hook')
      const ours = queue.filter((one) => one.team === team.id)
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
