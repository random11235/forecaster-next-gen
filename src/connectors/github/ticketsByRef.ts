import type { RefRead } from '../connector.js'
import type { Got } from '../remote.js'
import { githubPaths } from './endpoints.js'
import type { SearchPage } from './issueSearch.js'
import { githubLeaves } from './leaves.js'

// The GitHub connector's read of tickets by ref (spec #489, "Counted at once"; #604): the issues of the repo whose
// numbers a ledger's lines name, open or closed, whatever their comments, a few at a time. A number naming no issue
// (never made, deleted, or a pull request) is left out. An issue says whether it has sub-issues, so the leaves are
// searched for beneath those alone: GitHub allows few searches a minute, and most tickets are leaves themselves. A
// search GitHub cut short fails the read, so a parent is never given some of its leaves as all of them.

/** How many issues a read by ref asks for at once. */
const READS = 5

/** An issue, as GitHub's issue endpoint gives it: what a ticket by ref needs, how many sub-issues it has, and whether it is a pull request. */
interface IssueRead {
  node_id: string
  html_url: string
  state: string
  closed_at: string | null
  number: number
  sub_issues_summary?: { total: number }
  pull_request?: unknown
}

/** The repo `repo`'s issues named by number, through `get`, which gives a 404 as `notFound`, and `search`. */
export function githubTicketsByRef(repo: string, get: <T>(path: string) => Promise<Got<T>>, search: SearchPage): (refs: readonly string[]) => Promise<RefRead> {
  return async (refs) => {
    const numbers = refs.filter((ref) => /^[1-9]\d{0,9}$/.test(ref)).map(Number)
    const issues: IssueRead[] = []
    for (let at = 0; at < numbers.length; at += READS) {
      const read = await Promise.all(numbers.slice(at, at + READS).map((number) => get<IssueRead>(githubPaths.issue(repo, number))))
      for (const issue of read) {
        if (!issue.ok) {
          if (issue.failure === 'notFound') continue
          return issue
        }
        if (issue.value.pull_request === undefined) issues.push(issue.value)
      }
    }
    const parents = issues.filter(({ sub_issues_summary }) => (sub_issues_summary?.total ?? 0) > 0)
    const leaves = await githubLeaves(
      repo,
      search,
      parents.map(({ number }) => number),
    )
    if (!leaves.ok) return leaves
    if (leaves.incomplete) return { ok: false, failure: 'unavailable' }
    const tickets = issues.map(({ node_id, html_url, number, state, closed_at }) => {
      const beneath = leaves.leaves.get(number)
      return { id: node_id, url: html_url, ...(state === 'closed' && closed_at && { finishedAt: closed_at }), ...(beneath && { leaves: beneath }) }
    })
    return { ok: true, tickets }
  }
}
