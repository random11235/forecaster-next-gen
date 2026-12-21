import { postComment, type CommentPost, type PostAnswer, type Transport } from '../../connectors/postComment.js'
import type { UsageTicket } from '../../cost/usageRecord.js'
import type { RecordingToken, RecordingTokens } from '../../secrets/recordingToken.js'
import { exportLines, readQueue, unqueue, type Queued } from './exportQueue.js'
import { inTurn } from './folder.js'
import { noteProblems, readProblems, type Poster, type PostTry, type TicketRefusal, type TokenTry } from './problems.js'
import { readTeams, type RecordingTeam } from './teams.js'

// Posting the export queue (spec #489; ADR 0013): the ledger's lines not yet exported are queued as usage comments,
// then every comment waiting is posted, oldest first, through the connectors' comment posting, with its team's
// recording token. No post starts after 5 s from the start, and none is waited on past 3 s, both judged by the clock
// recording is opened with, and enforced by aborting the post. Exporting, listing the queue, and taking a posted
// comment out run each in one of the folder's turns; no turn is held across a post.

/** The time limits: no post started after `startWithinMs` from the start, none waited on past `waitMs`. */
export const POST_LIMITS = { startWithinMs: 5_000, waitMs: 3_000 } as const

/** How often a post's deadline is checked against the clock. */
const DEADLINE_CHECK_MS = 20

/** What posting came to: how many comments posted, and how many still wait. Lines naming no ticket are never among them. */
export interface Posted {
  posted: number
  waiting: number
}

export interface Posting {
  folder: string
  now: () => string
  tokens: RecordingTokens
  transport: Transport
}

/**
 * Exports, then posts the queue as `poster`: every comment waiting but those a ticket refused, oldest first; or, given
 * `only`, that one comment, refused or not. A team whose token can't be read posts nothing, its comments left waiting
 * and the read noted; a team whose token the tracker refuses posts nothing more this time. Each comment its ticket
 * accepts leaves the queue; whatever went wrong is noted in problems.json.
 */
export async function postQueue({ folder, now, tokens, transport }: Posting, poster: Poster, only?: string): Promise<Posted> {
  const started = Date.parse(now())
  const listed = await inTurn(folder, now, async () => {
    const exported = await exportLines(folder, now())
    if (exported.status === 'stopped') return undefined
    const [queue, problems, teams] = await Promise.all([readQueue(folder), readProblems(folder), readTeams(folder)])
    if (queue.status !== 'read' || teams.status !== 'read') return undefined
    const refused = new Set(problems.status === 'read' ? problems.value.refused.map(({ runId }) => runId) : [])
    return { queue: queue.queued, refused, teams: teams.value }
  })
  if (!listed?.done) return { posted: 0, waiting: 0 }
  const { queue, refused, teams } = listed.done
  const chosen = queue.filter(({ runId }) => (only === undefined ? !refused.has(runId) : runId === only))

  const named = teams.filter((team) => chosen.some((one) => one.team === team.id))
  const tokenTries: TokenTry[] = []
  const tokenOf = new Map<string, RecordingToken>()
  await Promise.all(
    named.map(async ({ id }) => {
      const read = await tokens.read(id)
      if (read.status === 'read') tokenOf.set(id, read.token)
      tokenTries.push(read.status === 'failed' ? { team: id, poster, unread: { team: id, poster, at: now(), why: read.why } } : { team: id, poster })
    }),
  )

  const outcomes = new Map<string, PostTry>()
  const notedRefusals: TicketRefusal[] = []
  const gone: string[] = []
  for (const one of chosen) {
    if (Date.parse(now()) - started >= POST_LIMITS.startWithinMs) break
    const team = named.find(({ id }) => id === one.team)
    const token = tokenOf.get(one.team)
    if (!team || !token || outcomes.get(team.id)?.outcome === 'tokenRefused') continue
    const answer = await postWithin(postOf(team, one.ticket, token), one.comment, transport, now)
    const at = now()
    const tried = tryOf(answer, team.id, poster, at)
    if (worse(tried, outcomes.get(team.id))) outcomes.set(team.id, tried)
    if (answer.outcome === 'accepted') {
      await inTurn(folder, now, () => unqueue(folder, one.runId))
      gone.push(one.runId)
    } else if (answer.outcome === 'ticketRefused') {
      notedRefusals.push({ runId: one.runId, team: team.id, ticket: shownTicket(one.ticket), status: answer.status, message: answer.message, at })
    }
  }
  await inTurn(folder, now, () => noteProblems(folder, { tokens: tokenTries, tries: [...outcomes.values()], refused: notedRefusals, gone }))
  return { posted: gone.length, waiting: queue.length - gone.length }
}

/** Takes `runId` out of the queue unposted, as the page's Remove does, with its refusal. Whether it was waiting. */
export async function removeQueued(folder: string, now: () => string, runId: string): Promise<boolean> {
  const done = await inTurn(folder, now, async () => {
    const was = await unqueue(folder, runId)
    await noteProblems(folder, { gone: [runId] })
    return was
  })
  return done?.done ?? false
}

/** The comments waiting, oldest first, for the page; none where the folder stops its reader, or is busy. */
export async function waitingComments(folder: string, now: () => string): Promise<Queued[]> {
  const done = await inTurn(folder, now, () => readQueue(folder))
  return done?.done.status === 'read' ? done.done.queued : []
}

/** Posts `body` and waits for its answer until `waitMs` has passed by `now`'s clock, then aborts it: no answer. */
async function postWithin(post: CommentPost, body: string, transport: Transport, now: () => string): Promise<PostAnswer> {
  const controller = new AbortController()
  const deadline = Date.parse(now()) + POST_LIMITS.waitMs
  const timer = setInterval(() => {
    if (Date.parse(now()) >= deadline) controller.abort()
  }, DEADLINE_CHECK_MS)
  // a transport that doesn't heed the signal is given up on all the same
  const heeding: Transport = (url, init) =>
    new Promise((resolve, reject) => {
      controller.signal.addEventListener('abort', () => reject(new DOMException('The post’s time ran out', 'AbortError')))
      transport(url, init).then(resolve, reject)
    })
  try {
    return await postComment(post, body, heeding, controller.signal)
  } catch {
    // whatever else the transport threw: the post may not have gone
    return { outcome: 'noAnswer' }
  } finally {
    clearInterval(timer)
  }
}

function postOf(team: RecordingTeam, ticket: UsageTicket, { token, email }: RecordingToken): CommentPost {
  if (team.tracker === 'github') return { tracker: 'github', repo: team.repo, ticket: ticket.ref, token }
  return { tracker: 'jira', cloudId: team.cloudId, projectKey: ticket.project, ticket: ticket.ref, email: email ?? '', token }
}

function tryOf(answer: PostAnswer, team: string, poster: Poster, at: string): PostTry {
  switch (answer.outcome) {
    case 'tokenRefused':
      return { team, poster, at, outcome: 'tokenRefused', status: answer.status }
    case 'rateLimited':
      return { team, poster, at, outcome: 'rateLimited' }
    case 'noAnswer':
      return { team, poster, at, outcome: 'unreachable' }
    default:
      // a ticket refusing its comment is noted apart: the post reached the tracker
      return { team, poster, at, outcome: 'posted' }
  }
}

const RANK: Record<PostTry['outcome'], number> = { posted: 0, rateLimited: 1, unreachable: 2, tokenRefused: 3 }
const worse = (tried: PostTry, last: PostTry | undefined): boolean => last === undefined || RANK[tried.outcome] >= RANK[last.outcome]

/** A ticket as the page names it: `acme/shop#214`, or a Jira issue's key. */
export const shownTicket = (ticket: UsageTicket): string => (ticket.tracker === 'github' ? `${ticket.project}#${ticket.ref}` : ticket.ref)
