import type { Transport } from '../../connectors/postComment.js'
import type { RecordingTokens } from '../../secrets/recordingToken.js'
import { inTurn } from './folder.js'
import { readLedger } from './ledgerFiles.js'
import { sweepPastSessions } from './pastSessions.js'
import { postQueue, type PostLimits } from './posting.js'
import type { Recorded } from './recordSession.js'
import { writeTeams, type RecordingTeam } from './teams.js'
import { ticketRule } from './tickets.js'
import type { UsageTicket } from '../../cost/usageRecord.js'

// The CI step (spec #489, "The CI step"; #609): a GitHub Actions job's Claude Code sessions, recorded on its runner
// into a temporary folder, through the same code as the hook and the sweep, as `forecaster.recorder: ci`; then each
// ticket's lines exported as one version 2 usage comment, stamped `ci`, and posted with the job's token. A turn whose
// branches name no ticket takes the issue of the job's repo the step's `issue` input names, else `GITHUB_HEAD_REF`'s
// (ADR 0010): a runner's checkout is usually a detached `HEAD`. A line naming none is never posted, and goes with the runner: only its count is given.

/** The team the job posts as: the repo it runs in, with the job's token. */
const CI_TEAM = 'ci'

/**
 * The CI step's limits: wider than the hook's, as nothing waits on the end of a CI job but the job, and a comment not
 * posted goes with the runner.
 */
export const CI_POST_LIMITS: PostLimits = { startWithinMs: 60_000, waitMs: 15_000 }

/** A CI job to record: Claude Code's `projects` folder on the runner, the repo the job runs in, its token, and what names a ticket where a turn's branches don't. */
export interface CiJob {
  projects: string
  /** `owner/repo`, as `GITHUB_REPOSITORY` gives it. */
  repo: string
  /** The job's token, which needs `issues: write`. */
  token: string
  /** The step's `issue` input: an issue number, with or without its `#`. */
  issue?: string
  /** `GITHUB_HEAD_REF`: the pull request's branch, on a pull request's run. */
  headRef?: string
}

/**
 * What recording a CI job came to: the lines written, the comments posted and those that didn't post, and the lines
 * naming no ticket, which are never posted; and where there were any, the transcripts and folders of them it couldn't
 * read; or what stopped it.
 */
export type CiRecorded =
  | { status: 'recorded'; written: number; posted: number; unposted: number; noTicket: number; unread?: number }
  | Extract<Recorded, { status: 'stopped' }>
  | { status: 'busy' }

/** Records `job`'s sessions into `folder`, a fresh one of its own, then exports and posts each ticket's lines with the job's token. */
export async function recordCiJob({ folder, now, transport }: { folder: string; now: () => string; transport: Transport }, job: CiJob): Promise<CiRecorded> {
  const team: RecordingTeam = { id: CI_TEAM, tracker: 'github', repo: job.repo }
  const teams = await inTurn(folder, now, () => writeTeams(folder, [team]))
  if (!teams) return { status: 'busy' }
  // the input and the pull request's branch name the job's repo's issues, whatever checkout a session ran in, as its token posts to no other repo
  const jobTicket = ticketRule([team], `https://github.com/${job.repo}`)
  const fallback = [job.issue?.trim().replace(/^#/, ''), job.headRef].reduce<UsageTicket | undefined>(
    (found, one) => found ?? (one ? jobTicket(one) : undefined),
    undefined,
  )
  const swept = await sweepPastSessions({ folder, now }, job.projects, { recorder: 'ci', ...(fallback && { fallback }) })
  if (swept.status === 'stopped') return swept
  const posted = await postQueue({ folder, now, tokens: jobToken(job.token), transport }, 'hook', { limits: CI_POST_LIMITS })
  const noTicket = (await readLedger(folder)).records.filter((line) => line['forecaster.ticket'] === undefined).length
  return {
    status: 'recorded',
    written: swept.written,
    posted: posted.posted,
    unposted: posted.waiting,
    noTicket,
    ...(swept.unread !== undefined && { unread: swept.unread }),
  }
}

/** The job's token, as the CI team's recording token: held in memory for the job alone, never in a keychain. */
const jobToken = (token: string): RecordingTokens => ({
  read: async (teamId) => (teamId === CI_TEAM && token !== '' ? { status: 'read', token: { token } } : { status: 'none' }),
  save: () => Promise.reject(new Error('The CI step keeps no recording token')),
  delete: async () => {},
})
