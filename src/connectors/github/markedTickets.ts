import type { MarkedRead, MarkedTicket } from '../connector.js'
import { got, type Got } from '../remote.js'
import { githubPaths } from './endpoints.js'
import { everyIssue, PAGE, type Issue, type SearchPage } from './issueSearch.js'
import { githubLeaves } from './leaves.js'

// The GitHub connector's read of marked comments (spec #451, "Reading marked comments"; tickets #461 and #600). Issue
// search on comments (`in:comments`, the marker as a phrase) finds the closed issues, and, open or closed, the parents
// (`has:sub-issue`): every page up to the 1,000 search gives. Newest closed first, the closed issues' comments are read
// a few issues at a time, keeping those opening with the marker, until the cap has tickets that have one; then the open
// parents' comments, whatever the cap, as their records are spread over leaves already finished (ADR 0012). Each
// parent kept is given its leaves, finished or not (leaves.ts).

/** How many issues' comments a read of marked comments asks for at once. */
const COMMENT_READS = 5

/** What GitHub answers at `path`, or the failure its answer stands for. */
export type Get = <T>(path: string) => Promise<Got<T>>

/** A marked ticket's issue, and its comments opening with the marker. */
interface Kept {
  issue: Issue
  comments: string[]
}

/** The repo `repo`'s issues with a comment opening with a marker, through `get` and `search`. */
export function githubMarkedTickets(repo: string, get: Get, search: SearchPage): (marker: string, cap: number) => Promise<MarkedRead> {
  /**
   * Every comment of issue `number` opening with `marker`, its body only, page by page, oldest first; none for an issue
   * gone since search found it (deleted or moved).
   */
  async function markedComments(number: number, marker: string): Promise<Got<string[]>> {
    const bodies: string[] = []
    for (let page = 1; ; page++) {
      const comments = await get<{ body?: string | null }[]>(`${githubPaths.issueComments(repo, number)}?per_page=${PAGE}&page=${page}`)
      if (!comments.ok) return comments.failure === 'notFound' ? got([]) : comments
      for (const { body } of comments.value) if (typeof body === 'string' && body.trimStart().startsWith(marker)) bodies.push(body)
      if (comments.value.length < PAGE) return got(bodies)
    }
  }

  /** Of `issues`, in their order, those with a comment opening with `marker`, at most `cap`: a few issues' comments at a time. */
  async function withComments(issues: Issue[], marker: string, cap: number): Promise<Got<Kept[]>> {
    const kept: Kept[] = []
    for (let at = 0; at < issues.length && kept.length < cap; at += COMMENT_READS) {
      const batch = issues.slice(at, at + COMMENT_READS)
      const read = await Promise.all(batch.map(async (issue) => ({ issue, comments: await markedComments(issue.number, marker) })))
      for (const { issue, comments } of read) {
        if (!comments.ok) return comments
        // search matches the words anywhere in a comment: only one opening with the marker counts
        if (comments.value.length > 0 && kept.length < cap) kept.push({ issue, comments: comments.value })
      }
    }
    return got(kept)
  }

  /** The closed issues with the marker, newest closed first, at most `cap`; then the open parents with it, past the cap. */
  return async (marker, cap) => {
    // search quotes in double quotes, with no escapes, so the marker is searched for without any
    const phrase = marker.replace(/"/g, ' ').trim()
    // search can't order by when an issue closed: most recently updated first, the 1,000 it gives hold the newest
    // closed, as closing or commenting updates an issue
    const closed = await everyIssue(search, `repo:${repo} is:issue is:closed in:comments "${phrase}"`, 'sort=updated&order=desc&')
    if (!closed.ok) return closed
    const parents = await everyIssue(search, `repo:${repo} is:issue has:sub-issue in:comments "${phrase}"`)
    if (!parents.ok) return parents
    const newestClosed = closed.issues
      .filter((issue): issue is Issue & { closed_at: string } => issue.closed_at !== null)
      .sort((a, b) => Date.parse(b.closed_at) - Date.parse(a.closed_at) || b.number - a.number)
    const finished = await withComments(newestClosed, marker, cap)
    if (!finished.ok) return finished
    const openParents = await withComments(
      parents.issues.filter(({ state }) => state === 'open'),
      marker,
      Infinity,
    )
    if (!openParents.ok) return openParents
    const kept = [...finished.value, ...openParents.value]
    const parentNumbers = new Set(parents.issues.map(({ number }) => number))
    const leaves = await githubLeaves(
      repo,
      search,
      kept.map(({ issue }) => issue.number).filter((number) => parentNumbers.has(number)),
    )
    if (!leaves.ok) return leaves
    const tickets = kept.map(({ issue, comments }): MarkedTicket => {
      const beneath = leaves.leaves.get(issue.number)
      return {
        id: issue.node_id,
        url: issue.html_url,
        ...(issue.state === 'closed' && issue.closed_at && { finishedAt: issue.closed_at }),
        ...(beneath && { leaves: beneath }),
        comments,
      }
    })
    return { ok: true, tickets, incomplete: closed.incomplete || parents.incomplete || leaves.incomplete }
  }
}
