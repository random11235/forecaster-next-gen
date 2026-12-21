import type { UsageRecord, UsageTicket } from '../../cost/usageRecord.js'
import type { RecordingTokens } from '../../secrets/recordingToken.js'
import { inTurn } from './folder.js'
import { noteTokenReads, readProblems, type TokenUnread } from './problems.js'
import { readTeams, type RecordingTeam } from './teams.js'

// The recording token, as recording/ keeps and reads it (spec #489, ADR 0014): saved from the page, for a team
// teams.json names, only where it is the kind of token the team's tracker takes and not the connection's own; read by
// the hook when a session's lines name the team's tickets, each failure noted in problems.json for the page.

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

/** A team's posting, as the page shows it: whether its token is saved, and the hook's last failed read of it. */
export interface TeamPosting {
  team: RecordingTeam
  token: 'saved' | 'none' | { failed: string }
  hookUnread?: Pick<TokenUnread, 'at' | 'why'>
}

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

/** Each team teams.json names, with its recording token's state and the hook's last failed read of it. */
export async function teamPostings({ folder, tokens }: Omit<Clocked, 'now'>): Promise<TeamPosting[]> {
  const teams = await readTeams(folder)
  if (teams.status !== 'read') return []
  const problems = await readProblems(folder)
  const unread = problems.status === 'read' ? problems.value.tokenUnread : []
  return Promise.all(
    teams.value.map(async (team): Promise<TeamPosting> => {
      const read = await tokens.read(team.id)
      const last = unread.find((one) => one.team === team.id && one.poster === 'hook')
      return {
        team,
        token: read.status === 'read' ? 'saved' : read.status === 'none' ? 'none' : { failed: read.why },
        ...(last && { hookUnread: { at: last.at, why: last.why } }),
      }
    }),
  )
}

/**
 * Reads the recording token of each team whose tickets `lines` name, as the hook does once a session's lines are in the
 * ledger, noting in problems.json each it couldn't read, and clearing each it could. The reads run outside the
 * folder's turns, each within the keychain's limit; the notes, in one.
 */
export async function readTokensFor({ folder, now, tokens }: Clocked, lines: readonly UsageRecord[]): Promise<void> {
  const teams = await readTeams(folder)
  if (teams.status !== 'read') return
  const named = teams.value.filter((team) => lines.some((line) => names(team, line['forecaster.ticket'])))
  if (named.length === 0) return
  const tries = await Promise.all(
    named.map(async ({ id }) => {
      const read = await tokens.read(id)
      const poster = 'hook' as const
      return read.status === 'failed' ? { team: id, poster, unread: { team: id, poster, at: now(), why: read.why } } : { team: id, poster }
    }),
  )
  await inTurn(folder, now, () => noteTokenReads(folder, tries))
}

/** Whether `ticket` is one of `team`'s: its connected repo's, or one of its Jira projects'. */
function names(team: RecordingTeam, ticket: UsageTicket | undefined): boolean {
  if (ticket?.tracker === 'github') return team.tracker === 'github' && ticket.project === team.repo
  return ticket?.tracker === 'jira' && team.tracker === 'jira' && ticket.site === team.site && team.projects.includes(ticket.project)
}
