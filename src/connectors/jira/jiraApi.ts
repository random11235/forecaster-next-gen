import type { Connection } from '../../model/connection.js'
import type { FailedCall, Transport } from '../connector.js'
import { answered, failureOf, got, send, UNAVAILABLE, type Backoff, type Got, type Received, type Wait } from '../remote.js'

// How the Jira connector reaches the site's REST API, through Atlassian's gateway, and what it reads of tickets beside
// a query's own fields: search by JQL, every page, and when finished tickets finished. jiraConnector.ts reads through it.

const GATEWAY = 'https://api.atlassian.com/ex/jira'
const PAGE = 100
/** The most ids one search by id names, so its JQL stays short. */
const ID_BATCH = 100
/** The most tickets one changelog bulk fetch takes. */
const CHANGELOG_BATCH = 1000

/** The characters JQL's text search (`~`) reads as its own syntax, and quotes. */
export const TEXT_SEARCH_SPECIALS = /[+\-&|!(){}[\]^"'~*?:\\/]/g

/** `value` as a JQL string: in double quotes, any quote or backslash in it escaped. */
export function jqlString(value: string): string {
  return `"${value.replace(/["\\]/g, '\\$&')}"`
}

/** A Jira timestamp (`2026-03-01T10:00:00.000+1100`) as an instant `Date.parse` takes: its offset with a colon. */
function jiraInstant(timestamp: string): number {
  return Date.parse(timestamp.replace(/([+-]\d{2})(\d{2})$/, '$1:$2'))
}

export interface Status {
  statusCategory: { key: string }
}

/** The project's statuses for one issue type, as its status list gives them. */
interface IssueTypeStatuses {
  statuses: (Status & { id: string })[]
}

/** A ticket as search returns it, with the fields asked for. */
export interface Found<F> {
  id: string
  /** Changes when the ticket moves project, so only an epic's choice is read by it, for the EM to recognise. */
  key: string
  fields: F
}

export interface SearchResponse<F> {
  issues: Found<F>[]
  isLast?: boolean
  nextPageToken?: string
}

/** One field's change in a changelog: for a status, the ids of the statuses it moved from and to. */
interface ChangeItem {
  fieldId?: string
  from?: string | null
  to?: string | null
}

interface ChangelogResponse {
  /** Each ticket's status changes, `created` in milliseconds since the epoch, in no promised order. */
  issueChangeLogs: { issueId: string; changeHistories: { created: number; items: ChangeItem[] }[] }[]
  nextPageToken?: string
}

interface ErrorResponse {
  errorMessages?: string[]
  errors?: Record<string, string>
}

/** Jira answers a rate limit with a 429. */
function rateLimited({ status }: Received): boolean {
  return status === 429
}

export function done(status: Status): boolean {
  return status.statusCategory.key === 'done'
}

/** One page of a call Jira pages by cursor: its items, and the cursor to the next page, if there is one. */
interface Page<T> {
  items: T[]
  nextPageToken: string | undefined
}

/** Every page's items, each page asked for by the cursor the last gave; or the failure that stopped one. */
async function everyPage<T>(pageAt: (nextPageToken: string | undefined) => Promise<Got<Page<T>>>): Promise<Got<T[]>> {
  const items: T[] = []
  let nextPageToken: string | undefined
  do {
    const page = await pageAt(nextPageToken)
    if (!page.ok) return page
    items.push(...page.value.items)
    nextPageToken = page.value.nextPageToken
  } while (nextPageToken !== undefined)
  return got(items)
}

/** The failure an unsuccessful search stands for: a JQL error, Jira's message with it, is invalidQuery. */
function searchFailure(received: Received): FailedCall {
  if (received.status !== 400) return failureOf(received)
  return { ok: false, failure: 'invalidQuery', message: (received.body as ErrorResponse).errorMessages?.join(' ') ?? '' }
}

/** A request body's cursor field, for every page but the first. */
function cursor(nextPageToken: string | undefined): { nextPageToken?: string } {
  return nextPageToken === undefined ? {} : { nextPageToken }
}

/** The site's REST API, as the connection's account with `token`, and what the connector reads through it. */
export interface JiraApi {
  /**
   * What the site's REST API answers at `path`, through the gateway, to `body` when given; or the failure that stopped
   * the call reaching there, or that its answer stands for, as `failure` reads it.
   */
  api<T>(path: string, body?: unknown, failure?: (received: Received) => FailedCall): Promise<Got<T>>
  /** Every page of what search finds for `jql`, with `fields`. */
  search<F>(jql: string, fields: string[]): Promise<Got<Found<F>[]>>
  /** What search finds among the tickets `ids`, a batch at a time, by `jql` naming them. */
  searchByIds<F>(ids: string[], jql: (idList: string) => string, fields: string[]): Promise<Got<Found<F>[]>>
  /**
   * When each of the finished tickets `ids` finished, as a UTC instant: its last move into Done, or, made in Done and
   * never moved there, when it was made.
   */
  finishes(ids: string[]): Promise<Got<Map<string, string>>>
}

/** `wait` is how backoff on a rate limit waits. */
export function jiraApi(connection: Extract<Connection, { tracker: 'jira' }>, token: string, transport: Transport, wait: Wait): JiraApi {
  const key = connection.projectKey
  const backoff: Backoff = { rateLimited, wait }
  const authorization = `Basic ${btoa(`${connection.email}:${token}`)}`

  let cloudId: string | undefined
  let doneStatuses: Set<string> | undefined

  /**
   * What the site's REST API answers at `path`, through the gateway, to `body` when given; or the failure that stopped
   * the call reaching there, or that its answer stands for, as `failure` reads it.
   */
  async function api<T>(path: string, body?: unknown, failure: (received: Received) => FailedCall = failureOf): Promise<Got<T>> {
    if (cloudId === undefined) {
      const tenant = await send(transport, `https://${connection.site}/_edge/tenant_info`, {}, backoff)
      if (!tenant) return UNAVAILABLE
      if (tenant.status !== 200) return failureOf(tenant)
      cloudId = (tenant.body as { cloudId: string }).cloudId
    }
    const headers: Record<string, string> = { authorization, accept: 'application/json' }
    const init: RequestInit =
      body === undefined ? { headers } : { method: 'POST', headers: { ...headers, 'content-type': 'application/json' }, body: JSON.stringify(body) }
    return answered(await send(transport, `${GATEWAY}/${cloudId}/rest/api/3${path}`, init, backoff), failure)
  }

  /** The ids of the project's statuses in the Done category, looked up once. */
  async function doneStatusIds(): Promise<Got<Set<string>>> {
    if (doneStatuses === undefined) {
      const issueTypes = await api<IssueTypeStatuses[]>(`/project/${encodeURIComponent(key)}/statuses`)
      if (!issueTypes.ok) return issueTypes
      const statuses = issueTypes.value.flatMap((issueType) => issueType.statuses)
      doneStatuses = new Set(statuses.filter(done).map((status) => status.id))
    }
    return got(doneStatuses)
  }

  /**
   * Each ticket's last move into the Done category, as a UTC instant, from its changelog, fetched in bulk: a status
   * change from a status outside Done to one in it. A move between two Done statuses (Done to Won't Do) isn't a
   * finish. Bulk fetch promises no order, so the latest is found, not taken from the end.
   */
  async function lastMovesIntoDone(ids: string[]): Promise<Got<Map<string, string>>> {
    if (ids.length === 0) return got(new Map())
    const doneIds = await doneStatusIds()
    if (!doneIds.ok) return doneIds
    const intoDone = (item: ChangeItem) => item.fieldId === 'status' && doneIds.value.has(item.to ?? '') && !doneIds.value.has(item.from ?? '')
    /** In milliseconds since the epoch, as bulk fetch gives them. */
    const lastMs = new Map<string, number>()
    for (let start = 0; start < ids.length; start += CHANGELOG_BATCH) {
      const issueIdsOrKeys = ids.slice(start, start + CHANGELOG_BATCH)
      const changelogs = await everyPage(async (nextPageToken) => {
        const page = await api<ChangelogResponse>('/changelog/bulkfetch', { issueIdsOrKeys, fieldIds: ['status'], ...cursor(nextPageToken) })
        return page.ok ? got({ items: page.value.issueChangeLogs, nextPageToken: page.value.nextPageToken }) : page
      })
      if (!changelogs.ok) return changelogs
      for (const { issueId, changeHistories } of changelogs.value) {
        for (const { created, items } of changeHistories) {
          if (items.some(intoDone)) lastMs.set(issueId, Math.max(lastMs.get(issueId) ?? -Infinity, created))
        }
      }
    }
    return got(new Map([...lastMs].map(([id, ms]) => [id, new Date(ms).toISOString()])))
  }

  /** Every page of what search finds for `jql`, with `fields`. */
  function search<F>(jql: string, fields: string[]): Promise<Got<Found<F>[]>> {
    return everyPage(async (nextPageToken) => {
      const page = await api<SearchResponse<F>>('/search/jql', { jql, fields, maxResults: PAGE, ...cursor(nextPageToken) }, searchFailure)
      if (!page.ok) return page
      return got({ items: page.value.issues, nextPageToken: page.value.isLast === true ? undefined : page.value.nextPageToken })
    })
  }

  /** What search finds among the tickets `ids`, a batch at a time, by `jql` naming them. */
  async function searchByIds<F>(ids: string[], jql: (idList: string) => string, fields: string[]): Promise<Got<Found<F>[]>> {
    const found: Found<F>[] = []
    for (let start = 0; start < ids.length; start += ID_BATCH) {
      const batch = await search<F>(jql(`id in (${ids.slice(start, start + ID_BATCH).join(', ')})`), fields)
      if (!batch.ok) return batch
      found.push(...batch.value)
    }
    return got(found)
  }

  /** When each of the tickets `ids` was made, as a UTC instant. */
  async function createdAt(ids: string[]): Promise<Got<Map<string, string>>> {
    const found = await searchByIds<{ created: string }>(ids, (idList) => `project = "${key}" AND ${idList}`, ['created'])
    if (!found.ok) return found
    return got(new Map(found.value.map(({ id, fields }) => [id, new Date(jiraInstant(fields.created)).toISOString()])))
  }

  async function finishes(ids: string[]): Promise<Got<Map<string, string>>> {
    const movedIntoDone = await lastMovesIntoDone(ids)
    if (!movedIntoDone.ok) return movedIntoDone
    // In Done with no move into it, a ticket was made there: it finished when it was made.
    const madeAt = await createdAt(ids.filter((id) => !movedIntoDone.value.has(id)))
    if (!madeAt.ok) return madeAt
    return got(new Map([...madeAt.value, ...movedIntoDone.value]))
  }

  return { api, search, searchByIds, finishes }
}
