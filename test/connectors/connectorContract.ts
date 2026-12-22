import type { Connector, MarkedLeaf, Transport, TicketByRef } from '../../src/connectors/connector.js'
import type { Wait } from '../../src/connectors/remote.js'
import type { Connection } from '../../src/model/connection.js'
import { noWait, recordingWait } from './backoff.js'
import type { Recording } from './recording.js'
import { replayTransport } from './replayTransport.js'
import type { ChoiceSearch, Queries, Scenario, TrackerCases } from './scenarios.js'

/**
 * A connector as the contract suite tests it (Seam C): built on its tracker's recorded raw responses, replayed, so the
 * suite runs offline. Each tracker's synthetic repo or space holds the same cases, seeded by `scripts/synthetic/`,
 * whose manifest maps each case's role to its ticket.
 */
export interface ContractSubject {
  /** On the synthetic repo or space, with a token the tracker accepts. */
  synthetic(): Connector
  /** On the synthetic repo or space, with a token the tracker refuses. */
  refusedToken(): Connector
  /** On a repo or project that doesn't exist. */
  unknown(): Connector
  /** With no network: its transport rejects every request, as `fetch` does offline. */
  unreachable(): Connector
  /** On the synthetic repo or space, replaying no recordings: every request it makes is unrecorded. */
  unrecorded(): Connector
  /**
   * On the synthetic repo or space, its tracker rate limiting the first `times` answers to each request with a 429,
   * asking to retry after `retryAfter` seconds when given. `waits` records each backoff, in milliseconds; none is
   * waited out.
   */
  rateLimited(times: number, retryAfter?: string): { connector: Connector; waits: number[] }
  /**
   * On the synthetic repo or space, its tracker's search finding more tickets than it pages through. Only a tracker
   * that caps its search results (GitHub's, at 1,000) has one.
   */
  capped?(): Connector
  /**
   * Its connector reading marked comments, on a tracker holding them; none on a tracker whose connector reads none.
   */
  marked?: MarkedSubject
  queries: Queries
  /** The tracker's own message refusing `queries.invalid`. */
  invalidMessage: string
  /** Queries reaching outside the connection's repo or project, by what they name. */
  outOfScope: [names: string, query: string][]
  /** A search of each kind the tracker has; the first fails on a repo or project that doesn't exist. */
  searches: ChoiceSearch[]
  /** A synthetic ticket's id, by its role in the manifest. */
  idOf(role: string): string
  /** Every synthetic ticket's id in the manifest. */
  ids: string[]
  /** The roles of the synthetic tickets the hierarchy cases read, in the manifest's words. */
  roles: {
    /** Every leaf ticket the "Checkout v2" query reads: more than one page. */
    checkout: string[]
    /** The tickets in "Checkout v2" with children of their own, which are never returned. */
    parents: string[]
    /**
     * The tickets in "Checkout v2" closed as not planned or as duplicates, which are never returned: no work finished
     * them. Only a tracker that says why a ticket closed has them; on another they are among `checkout`.
     */
    closedNotCompleted?: string[]
    /** The leaves beneath `queries.nestedEpic`'s epic, at any depth, and those beneath its sub-epic. */
    nestedEpic: { leaves: string[]; underSubEpic: string[] }
  }
  /** When the seed script's batches of finishes ran: `cut` falls between the early and later ones. */
  batches: { laterStart: string; laterEnd: string; cut: string }
}

/**
 * A connector reading marked comments, as the contract suite tests it: on a tracker whose finished tickets hold comments
 * opening with `MARKED.marker`, from more than one commenter, one past the first page of a ticket's comments; one
 * ticket mentioning the marker only inside a comment, and one with a record still open; a finished parent with a
 * sub-parent its leaves are beneath, and a parent still open with records, each with a leaf finished and one open.
 */
export interface MarkedSubject {
  synthetic(): Connector
  refusedToken(): Connector
  unknown(): Connector
  unreachable(): Connector
  /** On a tracker answering a ticket's comments with a server error: one no recording holds, so it stands in. */
  commentsUnavailable(): Connector
  /** On a tracker answering one step of reading parents with a server error: the search for open parents, for leaves, or an open parent's comments. */
  parentStepUnavailable(step: 'openParents' | 'leaves' | 'openParentComments'): Connector
  /** The ids of the finished tickets with a comment opening with the marker, newest finished first. */
  newestFirst: string[]
  /** A finished ticket mentioning the marker, in no comment's opening. */
  mentionedOnly: string
  /** An open ticket with a comment opening with the marker, and no children. */
  open: string
  /** A finished ticket among `newestFirst` with children, by its id and its ref, and its leaves beneath a sub-parent, unmarked. */
  closedParent: { id: string; ref: string; leaves: MarkedLeaf[] }
  /** An open ticket with children and a comment opening with the marker, and its leaves; its comments are in `comments`. */
  openParent: { id: string; ref: string; leaves: MarkedLeaf[] }
  /** A finished ticket among `newestFirst` with no children. */
  childless: string
  /** A finished ticket with one, deleted since the tracker's search indexed it. */
  gone: string
  /** The comments opening with the marker, by ticket id, oldest first. */
  comments: Record<string, string[]>
  /**
   * A read of tickets by ref (#604): refs naming a finished ticket with no marked comment, an open one, a finished one
   * with one, a ticket deleted, one never made and one of another tracker; and the tickets it gives, in the refs' order.
   */
  byRef: { refs: string[]; tickets: TicketByRef[] }
}

/** Recordings keep no headers, so any credential stands in for the one they were recorded with. */
export const REPLAYED_CREDENTIAL = 'replayed-token'

/** What `fetch` rejects with when the network is down. */
const offline: Transport = async () => {
  throw new TypeError('fetch failed', { cause: new Error('getaddrinfo ENOTFOUND') })
}

/** `transport`, behind a tracker that answers each request with a 429 its first `times` times. */
function rateLimiting(transport: Transport, times: number, retryAfter: string | undefined): Transport {
  const limited = new Map<string, number>()
  return async (url, init) => {
    const request = `${init?.method ?? 'GET'} ${url} ${String(init?.body ?? '')}`
    const count = limited.get(request) ?? 0
    if (count >= times) return transport(url, init)
    limited.set(request, count + 1)
    const headers: Record<string, string> = retryAfter === undefined ? {} : { 'retry-after': retryAfter }
    return new Response('{"message":"rate limited"}', { status: 429, headers: { 'content-type': 'application/json', ...headers } })
  }
}

/** A tracker's connector, as the contract suite tests it, on what `scripts/record.ts` recorded for its cases. */
export function replayedSubject<C extends Connection>(tracker: {
  connect: (connection: C, credential: string, transport: Transport, wait: Wait) => Connector
  cases: TrackerCases<C>
  recordings: Record<Scenario, Recording[]>
  /** A synthetic ticket's id by its role, from the tracker's manifest. */
  idOf: (role: string) => string | undefined
  /** Every synthetic ticket's id in the manifest. */
  ids: string[]
  /** The manifest's batches. */
  batches: { later_start: string; later_end: string; cut: string }
  roles: ContractSubject['roles']
  capped?: ContractSubject['capped']
  marked?: MarkedSubject
}): ContractSubject {
  const { connect, cases, recordings, batches } = tracker
  const synthetic = cases.scenarios.synthetic.connection
  const replaying = (scenario: Scenario) => connect(cases.scenarios[scenario].connection, REPLAYED_CREDENTIAL, replayTransport(recordings[scenario]), noWait)
  return {
    synthetic: () => replaying('synthetic'),
    refusedToken: () => replaying('refusedToken'),
    unknown: () => replaying('unknown'),
    unreachable: () => connect(synthetic, REPLAYED_CREDENTIAL, offline, noWait),
    unrecorded: () => connect(synthetic, REPLAYED_CREDENTIAL, replayTransport([]), noWait),
    rateLimited: (times, retryAfter) => {
      const { wait, waits } = recordingWait()
      const transport = rateLimiting(replayTransport(recordings.synthetic), times, retryAfter)
      return { connector: connect(synthetic, REPLAYED_CREDENTIAL, transport, wait), waits }
    },
    ...(tracker.capped ? { capped: tracker.capped } : {}),
    ...(tracker.marked ? { marked: tracker.marked } : {}),
    queries: cases.queries,
    invalidMessage: cases.invalidMessage,
    outOfScope: cases.outOfScope,
    searches: cases.searches,
    roles: tracker.roles,
    ids: tracker.ids,
    idOf: (role) => {
      const id = tracker.idOf(role)
      if (id === undefined) throw new Error(`No synthetic ticket has the role ${role}`)
      return id
    },
    batches: { laterStart: batches.later_start, laterEnd: batches.later_end, cut: batches.cut },
  }
}
