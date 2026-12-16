import { githubConnector } from '../../../src/connectors/github.js'
import type { Connector, Transport } from '../../../src/connectors/connector.js'
import { noWait } from '../backoff.js'
import type { MarkedSubject } from '../connectorContract.js'
import { GITHUB_CASES, MARKED } from '../scenarios.js'
import { json } from '../standIn.js'

// A GitHub standing in for the synthetic repo's marked comments, which aren't seeded yet (ticket #461 needs the
// maintainer to seed them and run `npm run record:github`): it answers issue search and each issue's comments as
// GitHub does, so the contract suite's marked-comments cases run on the GitHub connector until they are recorded.

const REPO = GITHUB_CASES.scenarios.synthetic.connection
const RECORD = `${MARKED.marker}\n\n\`\`\`json\n{}\n\`\`\`\n`

interface StandInIssue {
  number: number
  closedAt: string | null
  /** Each comment's body and author. */
  comments: { body: string; user: string }[]
  /** Deleted since search indexed it: its comments are not found. */
  gone?: true
}

/** Comments that say nothing of records, `count` of them. */
const chatter = (count: number) => Array.from({ length: count }, (_, k) => ({ body: `Comment ${k + 1}`, user: 'em' }))

const ISSUES: StandInIssue[] = [
  { number: 1, closedAt: '2026-11-01T10:00:00Z', comments: [...chatter(1), { body: RECORD, user: 'runner-a' }] },
  // records by two commenters, and a comment between them
  {
    number: 2,
    closedAt: '2026-11-20T10:00:00Z',
    comments: [{ body: RECORD, user: 'runner-b' }, ...chatter(1), { body: `  ${RECORD}`, user: 'runner-c' }],
  },
  // the marker mentioned, never opening a comment
  { number: 3, closedAt: '2026-11-10T10:00:00Z', comments: [{ body: `The ${MARKED.marker} format is in the docs.`, user: 'em' }] },
  // still open
  { number: 4, closedAt: null, comments: [{ body: RECORD, user: 'runner-a' }] },
  // deleted since search found it
  { number: 6, closedAt: '2026-11-25T10:00:00Z', comments: [{ body: RECORD, user: 'runner-a' }], gone: true },
  // its record past the first page of comments
  { number: 5, closedAt: '2026-11-15T10:00:00Z', comments: [...chatter(100), { body: RECORD, user: 'runner-a' }] },
]

const nodeId = (number: number) => `I_marked_${number}`
const htmlUrl = (number: number) => `https://github.com/${REPO.owner}/${REPO.repo}/issues/${number}`

/** A page of `items`, as GitHub pages them by `per_page` and `page`. */
function paged<T>(url: URL, items: T[]): T[] {
  const per = Number(url.searchParams.get('per_page') ?? '30')
  const page = Number(url.searchParams.get('page') ?? '1')
  return items.slice((page - 1) * per, page * per)
}

/** GitHub on the synthetic repo: `repo` names the repo it has, and a token other than `token` is refused. */
function standIn(repo: string): Transport {
  return async (url, init) => {
    const headers = new Headers(init?.headers)
    if (headers.get('authorization') !== 'Bearer token') return json(401, { message: 'Bad credentials' })
    const asked = new URL(url)
    if (asked.pathname === '/search/issues') {
      const q = asked.searchParams.get('q') ?? ''
      if (!q.includes(`repo:${repo} `))
        return json(422, { message: 'Validation Failed', errors: [{ message: 'The listed users and repositories cannot be searched' }] })
      const phrase = /"([^"]*)"/.exec(q)?.[1] ?? ''
      const found = ISSUES.filter(({ closedAt, comments }) => closedAt !== null && comments.some(({ body }) => body.includes(phrase)))
      const items = found.map(({ number, closedAt }) => ({
        node_id: nodeId(number),
        number,
        title: '',
        state: 'closed',
        closed_at: closedAt,
        html_url: htmlUrl(number),
      }))
      return json(200, { total_count: items.length, incomplete_results: false, items: paged(asked, items) })
    }
    const comments = /\/issues\/(\d+)\/comments$/.exec(asked.pathname)
    const issue = comments && ISSUES.find(({ number }) => number === Number(comments[1]))
    if (!issue || issue.gone) return json(404, { message: 'Not Found' })
    return json(
      200,
      paged(asked, issue.comments).map(({ body, user }) => ({ body, user: { login: user } })),
    )
  }
}

const connect = (transport: Transport, token = 'token'): Connector => githubConnector(REPO, token, transport, { wait: noWait })

/** `transport`, answering each issue's comments with a server error. */
function failingComments(transport: Transport): Transport {
  return async (url, init) => (/\/comments\?/.test(url) ? json(500, { message: 'Server Error' }) : transport(url, init))
}

export const githubMarked: MarkedSubject = {
  synthetic: () => connect(standIn(`${REPO.owner}/${REPO.repo}`)),
  refusedToken: () => connect(standIn(`${REPO.owner}/${REPO.repo}`), 'refused'),
  unknown: () => githubConnector({ ...REPO, repo: 'forecaster-synthetic-unknown' }, 'token', standIn(`${REPO.owner}/${REPO.repo}`), { wait: noWait }),
  unreachable: () =>
    connect(async () => {
      throw new TypeError('fetch failed', { cause: new Error('getaddrinfo ENOTFOUND') })
    }),
  commentsUnavailable: () => connect(failingComments(standIn(`${REPO.owner}/${REPO.repo}`))),
  newestFirst: [2, 5, 1].map(nodeId),
  mentionedOnly: nodeId(3),
  gone: nodeId(6),
  open: nodeId(4),
  comments: { [nodeId(1)]: [RECORD], [nodeId(2)]: [RECORD, `  ${RECORD}`], [nodeId(5)]: [RECORD] },
}
