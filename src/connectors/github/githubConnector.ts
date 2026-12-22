import type { Connection } from '../../model/connection.js'
import {
  CHOICES_LIMIT,
  type Choice,
  type ChoiceKind,
  type ChoicesOfKind,
  type Connector,
  type FailedCall,
  type ReadResult,
  type SearchedChoices,
  type Ticket,
  type Transport,
} from '../connector.js'
import {
  answered,
  failureOf as statusFailure,
  finishedSince,
  got,
  milestoneChoicesOf,
  pickedEpicsIn,
  pickedEpicsPattern,
  searchChoicesIn,
  searchedIn,
  send,
  sleep,
  staysInScope,
  withPickedEpics,
  type Backoff,
  type ChoiceSearches,
  type Expanded,
  type Got,
  type PickedEpics,
  type QueryScope,
  type Received,
  type Wait,
} from '../remote.js'
import { GITHUB_API, GITHUB_HEADERS, githubPaths } from './endpoints.js'
import { epicQuery, everyIssue as everyIssueOf, numberOf, PAGE, SUB_ISSUE_LEVELS, type Issue, type SearchResponse } from './issueSearch.js'
import { githubMarkedTickets } from './markedTickets.js'
import { githubTicketsByRef } from './ticketsByRef.js'

/**
 * The GitHub connector. It reads through GitHub's REST API: issue search, rather than GraphQL's, because only REST
 * refuses a query it can't parse, with its own message, where GraphQL silently matches nothing (#156).
 *
 * A read is the repo's open leaf issues the query matches, plus those closed as completed since `finishedSince`, each
 * finished at its last close (`closed_at`); the project board isn't read. An issue closed as not planned or as a
 * duplicate isn't read at all, as no work finished it (#517). `is:issue` leaves out pull requests and `no:sub-issue`
 * parents. Every page is read, up to the 1,000 results search gives, past which the read is incomplete.
 *
 * A picked epic (`parent-issue:owner/repo#N`, as its choice reads it) stands for every leaf beneath it, through any
 * sub-epics: before each read, its sub-epics are found level by level, and the epic is read as itself or any of them.
 * The query keeps only the epic, so a sub-epic added since is found on the next read.
 *
 * Each ticket read says which of the choices its query names it matches, from the labels and milestone search gives
 * with it and the picked epic it is beneath, so each pick is counted from the one read (#518).
 *
 * Marked tickets are found by issue search on comments, with each parent's leaves (`markedTickets.ts`).
 */

/**
 * Search wraps the query as `repo:… is:issue no:sub-issue (query) (…)`; a qualifier naming where to look would reach past the repo.
 * Search quotes values in double quotes only, with no escapes.
 */
const SCOPE: QueryScope = { reachesOut: /(^|[\s(])-?(repo|org|user|owner):/i, quoted: /"[^"]*"/g }

/** `since`, a UTC instant, as search's date qualifiers take it, to the second: the window's lower bound, inclusive. */
function searchDate(since: string): string {
  return `${new Date(since).toISOString().slice(0, 19)}+00:00`
}

/**
 * Search's open issues with sub-issues and no parent: the repo's top-level epics still open. A sub-epic isn't listed,
 * as picking its top-level epic picks it; nor is a closed epic, whose milestone is done.
 */
const TOP_LEVEL_EPICS = 'is:issue is:open has:sub-issue no:parent-issue'

// Each kind's choice is built here and nowhere else, so a choice listed and the same one searched for read alike.

/** An epic's choice: named by its title, and read by its sub-issues. */
function epicChoice(repo: string, { number, title }: Pick<Issue, 'number' | 'title'>): Choice {
  return { kind: 'epic', name: title, query: epicQuery(repo, number) }
}

/** A label's choice. Search quotes values in double quotes, with no escapes. */
function labelChoice(name: string): Choice {
  return { kind: 'label', name, query: `label:"${name}"` }
}

/** A milestone's choice, read by its title. */
function milestoneChoice(title: string): Choice {
  return { kind: 'milestone', name: title, query: `milestone:"${title}"` }
}

/**
 * Each picked epic a query names, as its choice reads it: `parent-issue:` with the repo in full, not negated and not
 * in quotes. A quoted value is matched too, with no epic number, so a term inside quotes is kept as written.
 */
function pickedEpics(repo: string): PickedEpics {
  const escaped = repo.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return pickedEpicsPattern(new RegExp(`"[^"]*"|(?<=^|[\\s(])parent-issue:${escaped}#(\\d+)(?=$|[\\s)])`, 'i'))
}

/** A query expanded for its picked epics, with each epic found by the picked epic it is beneath (a picked epic beneath itself). */
type ExpandedEpics = Exclude<Expanded, { ok: false }> & { pickedAbove: ReadonlyMap<number, number> }

/**
 * The queries of the choices `query` names that `issue` matches: its labels, its milestone and the picked epic it is
 * beneath, as their choices read them (#518). Search gives every label and the milestone on each issue it finds.
 */
function choicesOf(repo: string, query: string, { labels, milestone, parent_issue_url }: Issue, pickedAbove: ReadonlyMap<number, number>): string[] {
  const named = [...(labels ?? []).map(({ name }) => labelChoice(name).query), ...(milestone ? [milestoneChoice(milestone.title).query] : [])]
  const epic = parent_issue_url ? pickedAbove.get(numberOf(parent_issue_url)) : undefined
  return [...named.filter((choice) => query.includes(choice)), ...(epic === undefined ? [] : [epicQuery(repo, epic)])]
}

interface ErrorResponse {
  message?: string
  errors?: { message?: string }[]
}

/** GitHub's message in an answer's body, if it gives one. */
const messageOf = (body: unknown): string | undefined => (body as ErrorResponse | null)?.message

/** GitHub answers a rate limit with a 429, or a 403 that says so: in its headers, or, its secondary limit, its message. */
function rateLimited({ status, headers, body }: Received): boolean {
  if (status !== 403) return status === 429
  return headers.get('x-ratelimit-remaining') === '0' || headers.has('retry-after') || /secondary rate limit/i.test(messageOf(body) ?? '')
}

/**
 * How it reaches GitHub: `direct`, a 403 refusing the typed token's permission; or the web build's `proxy`, where only a
 * 401 refuses the sign-in (spec #399): GitHub's 403 refuses it the repo (SSO, or the app not on it); the backend's says
 * nothing of the repo.
 */
type Through = 'direct' | 'proxy'

/** The failure an unsuccessful response stands for, but a refused query; a rate limit outlasting backoff is unavailable. */
function failureOf(received: Received, through: Through): FailedCall {
  if (rateLimited(received)) return { ok: false, failure: 'unavailable' }
  if (received.status !== 403) return statusFailure(received)
  if (through === 'direct') return { ok: false, failure: 'unauthorised' }
  return { ok: false, failure: typeof messageOf(received.body) === 'string' ? 'notFound' : 'unavailable' }
}

/**
 * The failure an unsuccessful search stands for. Search names an unknown or unseen repo with a 422 that says so,
 * rather than a 404; any other 422 refuses the query, with GitHub's message.
 */
function searchFailure(received: Received, through: Through): FailedCall {
  if (received.status !== 422) return failureOf(received, through)
  const body = received.body as ErrorResponse
  const message = body.errors?.[0]?.message ?? body.message ?? ''
  if (/cannot be searched/.test(message)) return { ok: false, failure: 'notFound' }
  return { ok: false, failure: 'invalidQuery', message }
}

/** `wait` is how backoff on a rate limit waits: a timer, unless a test stands in for it. */
export function githubConnector(
  connection: Extract<Connection, { tracker: 'github' }>,
  token: string,
  transport: Transport,
  { wait = sleep, through = 'direct' }: { wait?: Wait; through?: Through } = {},
): Connector {
  const repo = `${connection.owner}/${connection.repo}`
  const backoff: Backoff = { rateLimited, wait }

  const headers = { authorization: `Bearer ${token}`, ...GITHUB_HEADERS }

  /** What GitHub answers at `path`, rate limits backed off; or the failure its answer stands for, as `failure` reads it. */
  async function get<T>(path: string, failure: typeof failureOf = failureOf): Promise<Got<T>> {
    return answered(await send(transport, `${GITHUB_API}${path}`, { headers }, backoff), (received) => failure(received, through))
  }

  /** One page of what issue search finds for `q`, `paging` naming the page. */
  function search(q: string, paging: string): Promise<Got<SearchResponse>> {
    return get<SearchResponse>(`${githubPaths.searchIssues}?q=${encodeURIComponent(q)}&advanced_search=true&${paging}`, searchFailure)
  }

  /**
   * The open top-level epics, those `matching` more search terms when given, up to the limit: one search, whose count
   * says whether there are more.
   */
  async function epics(matching = ''): Promise<Got<ChoicesOfKind>> {
    const found = await search(`repo:${repo} ${TOP_LEVEL_EPICS}${matching}`, `per_page=${CHOICES_LIMIT}`)
    if (!found.ok) return found
    const { items, total_count } = found.value
    return got({ kind: 'epic', choices: items.map((issue) => epicChoice(repo, issue)), pastLimit: total_count > CHOICES_LIMIT })
  }

  /**
   * The first `CHOICES_LIMIT` of a REST list (`path` with its own parameters, if any, ending in `?` or `&`), each of
   * its items the choice of `kind` that `choiceOf` makes of it.
   */
  async function listed<T>(kind: ChoiceKind, path: string, choiceOf: (item: T) => Choice): Promise<Got<ChoicesOfKind>> {
    const items = await get<T[]>(`${path}per_page=${CHOICES_LIMIT}`)
    if (!items.ok) return items
    let pastLimit = false
    if (items.value.length === CHOICES_LIMIT) {
      // A full page may be all of them: whether there is one more is asked only then, as one item past the limit.
      const next = await get<unknown[]>(`${path}per_page=1&page=${CHOICES_LIMIT + 1}`)
      if (!next.ok) return next
      pastLimit = next.value.length > 0
    }
    return got({ kind, choices: items.value.map(choiceOf), pastLimit })
  }

  /**
   * The open top-level epics with every word of `text` in their titles, up to the limit. Each word is quoted, so none
   * is read as a qualifier; search matches whole words only.
   */
  async function searchedEpics(text: string): Promise<SearchedChoices> {
    const words = text
      .replace(/"/g, ' ')
      .split(/\s+/)
      .filter((word) => word !== '')
    return searchedIn(await epics(` in:title ${words.map((word) => `"${word}"`).join(' ')}`))
  }

  let repoId: number | undefined

  /** The labels search finds for `text` in the repo, which it names by id, looked up once; up to the limit. */
  async function searchedLabels(text: string): Promise<SearchedChoices> {
    if (repoId === undefined) {
      const found = await get<{ id: number }>(githubPaths.repo(repo))
      if (!found.ok) return found
      repoId = found.value.id
    }
    const path = `${githubPaths.searchLabels}?repository_id=${repoId}&q=${encodeURIComponent(text)}&per_page=${CHOICES_LIMIT}`
    const found = await get<{ items: { name: string }[] }>(path, searchFailure)
    return found.ok ? { ok: true, choices: found.value.items.map(({ name }) => labelChoice(name)) } : found
  }

  /**
   * The open milestones with `text` in their titles, ignoring case, up to the limit. GitHub has no milestone search,
   * so every page is read and matched here.
   */
  async function searchedMilestones(text: string): Promise<SearchedChoices> {
    const typed = text.toLowerCase()
    const choices: Choice[] = []
    for (let page = 1; ; page++) {
      const milestones = await get<{ title: string }[]>(`${githubPaths.milestones(repo)}?state=open&per_page=${PAGE}&page=${page}`)
      if (!milestones.ok) return milestones
      for (const { title } of milestones.value) {
        if (title.toLowerCase().includes(typed)) choices.push(milestoneChoice(title))
      }
      if (milestones.value.length < PAGE || choices.length >= CHOICES_LIMIT) break
    }
    return { ok: true, choices: choices.slice(0, CHOICES_LIMIT) }
  }

  const SEARCHES: ChoiceSearches = { epic: searchedEpics, label: searchedLabels, milestone: searchedMilestones }

  /**
   * `query` with each picked epic it names read as itself or any of its sub-epics, found level by level, one search a
   * level, at most `SUB_ISSUE_LEVELS`. Incomplete when a level's search was.
   */
  async function expanded(query: string): Promise<ExpandedEpics | FailedCall> {
    const picked = pickedEpics(repo)
    const epics = pickedEpicsIn(query, picked).map(Number)
    if (epics.length === 0) return { ok: true, query, incomplete: false, pickedAbove: new Map() }
    /** Each epic found, by the picked epic it is beneath (a picked epic beneath itself). */
    const pickedAbove = new Map(epics.map((epic) => [epic, epic]))
    let incomplete = false
    let level = epics
    for (let depth = 0; depth < SUB_ISSUE_LEVELS && level.length > 0; depth++) {
      const found = await everyIssue(`repo:${repo} is:issue has:sub-issue (${level.map((epic) => epicQuery(repo, epic)).join(' OR ')})`)
      if (!found.ok) return found
      incomplete ||= found.incomplete
      level = []
      for (const { number, parent_issue_url } of found.issues) {
        const above = parent_issue_url ? pickedAbove.get(numberOf(parent_issue_url)) : undefined
        if (above === undefined || pickedAbove.has(number)) continue
        pickedAbove.set(number, above)
        level.push(number)
      }
    }
    const withSubEpics = withPickedEpics(query, picked, (epic) => {
      const beneath = [...pickedAbove].filter(([found, above]) => above === Number(epic) && found !== above).map(([found]) => found)
      return beneath.length === 0 ? undefined : `(${[Number(epic), ...beneath].map((each) => epicQuery(repo, each)).join(' OR ')})`
    })
    return { ok: true, query: withSubEpics, incomplete, pickedAbove }
  }

  /** Every issue search finds for `q`, `order` as `everyIssue` takes it. */
  const everyIssue = (q: string, order?: string) => everyIssueOf(search, q, order)

  return {
    markedTickets: githubMarkedTickets(repo, get, search),
    ticketsByRef: githubTicketsByRef(repo, get, search),
    searchChoices: searchChoicesIn(SEARCHES),

    // Three requests, and one more for each full list.
    milestoneChoices: () =>
      milestoneChoicesOf([
        () => epics(),
        () => listed<{ name: string }>('label', `${githubPaths.labels(repo)}?`, ({ name }) => labelChoice(name)),
        () => listed<{ title: string }>('milestone', `${githubPaths.milestones(repo)}?state=open&`, ({ title }) => milestoneChoice(title)),
      ]),

    read: async (query, since): Promise<ReadResult> => {
      if (!staysInScope(query, SCOPE)) return { ok: false, failure: 'outOfScope' }
      const withSubEpics = await expanded(query)
      if (!withSubEpics.ok) return withSubEpics
      const leaves = await everyIssue(
        `repo:${repo} is:issue no:sub-issue (${withSubEpics.query}) (is:open OR (reason:completed closed:>=${searchDate(since)}))`,
      )
      if (!leaves.ok) return leaves
      const tickets: Ticket[] = leaves.issues.map((issue) => ({
        id: issue.node_id,
        ...(issue.state === 'closed' && issue.closed_at && { finishedAt: issue.closed_at }),
        choices: choicesOf(repo, query, issue, withSubEpics.pickedAbove),
      }))
      const incomplete = withSubEpics.incomplete || leaves.incomplete
      // Search compares to the second; this keeps the window exact.
      return { ok: true, tickets: finishedSince(tickets, since), incomplete }
    },
  }
}
