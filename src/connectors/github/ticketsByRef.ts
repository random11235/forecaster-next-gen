import type { RefRead, TicketByRef } from '../connector.js'
import type { Got } from '../remote.js'
import { githubPaths } from './endpoints.js'

// The GitHub connector's read of tickets by ref (spec #489, "Counted at once"; #604): the issues of the repo whose
// numbers a ledger's lines name, open or closed, whatever their comments, a few at a time. A number naming no issue
// (never made, deleted, or a pull request) is left out.

/** How many issues a read by ref asks for at once. */
const READS = 5

/** An issue, as GitHub's issue endpoint gives it: what a ticket by ref needs, and whether it is a pull request. */
interface IssueRead {
  node_id: string
  html_url: string
  state: string
  closed_at: string | null
  pull_request?: unknown
}

/** The repo `repo`'s issues named by number, through `get`, which gives a 404 as `notFound`. */
export function githubTicketsByRef(repo: string, get: <T>(path: string) => Promise<Got<T>>): (refs: readonly string[]) => Promise<RefRead> {
  return async (refs) => {
    const numbers = refs.filter((ref) => /^[1-9]\d{0,9}$/.test(ref)).map(Number)
    const tickets: TicketByRef[] = []
    for (let at = 0; at < numbers.length; at += READS) {
      const read = await Promise.all(numbers.slice(at, at + READS).map((number) => get<IssueRead>(githubPaths.issue(repo, number))))
      for (const issue of read) {
        if (!issue.ok) {
          if (issue.failure === 'notFound') continue
          return issue
        }
        const { node_id, html_url, state, closed_at, pull_request } = issue.value
        if (pull_request !== undefined) continue
        tickets.push({ id: node_id, url: html_url, ...(state === 'closed' && closed_at && { finishedAt: closed_at }) })
      }
    }
    return { ok: true, tickets }
  }
}
