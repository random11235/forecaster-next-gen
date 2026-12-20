import type { FailedCall } from '../connector.js'
import type { Got } from '../remote.js'

// GitHub's issue search as the connector's reads use it: the issues it gives, every page of a query, and the qualifier
// naming a parent's sub-issues. githubConnector.ts and markedTickets.ts read through it.

export const PAGE = 100
/** The most results search gives for one query, however many it finds. */
const SEARCH_CAP = 1000

/** How many levels down a parent's sub-issues are looked for: as deep as GitHub nests sub-issues. */
export const SUB_ISSUE_LEVELS = 8

export type Issue = {
  node_id: string
  number: number
  title: string
  state: 'open' | 'closed'
  closed_at: string | null
  /** Where GitHub shows the issue. */
  html_url: string
  /** Only on a sub-issue. */
  parent_issue_url?: string | null
  labels?: { name: string }[]
  milestone?: { title: string } | null
}

export interface SearchResponse {
  total_count: number
  incomplete_results: boolean
  items: Issue[]
}

/** The issues a search found, every page; incomplete past the 1,000 it gives, or when search says it timed out. */
export type Searched = { ok: true; issues: Issue[]; incomplete: boolean } | FailedCall

/** One page of what issue search finds for `q`, `paging` naming the page. */
export type SearchPage = (q: string, paging: string) => Promise<Got<SearchResponse>>

/**
 * The qualifier reading a parent's sub-issues: the repo named in full, as search's short forms (`parent-issue:#N`,
 * `parent-issue:N`) match nothing, with no error.
 */
export function epicQuery(repo: string, number: number): string {
  return `parent-issue:${repo}#${number}`
}

/** A searched issue's number, from the URL GitHub gives for it. */
export function numberOf(issueUrl: string): number {
  return Number(issueUrl.slice(issueUrl.lastIndexOf('/') + 1))
}

/**
 * Every issue `search` finds for `q`, page by page, up to the 1,000 it gives. `order`, a search order's parameters
 * ending in `&`, or none for search's own.
 */
export async function everyIssue(search: SearchPage, q: string, order = ''): Promise<Searched> {
  const issues: Issue[] = []
  let incomplete = false
  for (let page = 1; ; page++) {
    const found = await search(q, `${order}per_page=${PAGE}&page=${page}`)
    if (!found.ok) return found
    const results = found.value
    issues.push(...results.items)
    incomplete ||= results.incomplete_results
    const read = (page - 1) * PAGE + results.items.length
    if (results.items.length < PAGE || read >= results.total_count) return { ok: true, issues, incomplete }
    if (read >= SEARCH_CAP) return { ok: true, issues, incomplete: true }
  }
}
