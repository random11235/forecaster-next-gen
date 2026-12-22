import { githubConnector } from '../../../src/connectors/github.js'
import type { Connector, Transport } from '../../../src/connectors/connector.js'
import { noWait } from '../backoff.js'
import type { MarkedSubject } from '../connectorContract.js'
import { GITHUB_CASES, MARKED } from '../scenarios.js'
import { json } from '../standIn.js'

// A GitHub standing in for the synthetic repo's marked comments, which aren't seeded yet (ticket #461 needs the
// maintainer to seed them and run `npm run record:github`): it answers issue search and each issue's comments as
// GitHub does, so the contract suite's marked-comments cases run on the GitHub connector until they are recorded. Its
// search reads the qualifiers the connector sends: state, comment text, whether an issue has sub-issues, and its parent.

const REPO = GITHUB_CASES.scenarios.synthetic.connection
const RECORD = `${MARKED.marker}\n\n\`\`\`json\n{}\n\`\`\`\n`

interface StandInIssue {
  number: number
  closedAt: string | null
  /** The issue it is a sub-issue of. */
  parent?: number
  /** Each comment's body and author. */
  comments: { body: string; user: string }[]
  /** Deleted since search indexed it: its comments are not found. */
  gone?: true
  /** A pull request, which GitHub's issue endpoint gives as an issue too. */
  pullRequest?: true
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
  // a closed parent: a leaf of its own, and a sub-parent with no record, with a leaf closed and one open
  { number: 7, closedAt: '2026-11-18T10:00:00Z', comments: [{ body: RECORD, user: 'runner-a' }] },
  { number: 8, closedAt: null, parent: 7, comments: [] },
  { number: 9, closedAt: '2026-11-12T10:00:00Z', parent: 8, comments: [] },
  { number: 10, closedAt: null, parent: 8, comments: [] },
  { number: 11, closedAt: '2026-11-16T10:00:00Z', parent: 7, comments: [] },
  // a parent still open, with a leaf closed and one open
  { number: 12, closedAt: null, comments: [...chatter(1), { body: RECORD, user: 'runner-b' }] },
  { number: 13, closedAt: '2026-11-14T10:00:00Z', parent: 12, comments: [] },
  { number: 14, closedAt: null, parent: 12, comments: [] },
  // a pull request, merged
  { number: 15, closedAt: '2026-11-19T10:00:00Z', comments: [], pullRequest: true },
]

const nodeId = (number: number) => `I_marked_${number}`
const htmlUrl = (number: number) => `https://github.com/${REPO.owner}/${REPO.repo}/issues/${number}`
const hasSubIssues = (number: number) => ISSUES.some(({ parent }) => parent === number)

/** The issues search finds for `q`, by the qualifiers the connector sends. */
function found(q: string, repo: string): StandInIssue[] {
  const phrase = /in:comments "([^"]*)"/.exec(q)?.[1]
  // several parents are any of them only where OR stands between each two; anything else there names no parent
  const anyOf = /\((parent-issue:[^)]*)\)/.exec(q)?.[1]?.split(' OR ')
  const parents = anyOf?.map((one) => Number(new RegExp(`^parent-issue:${repo}#(\\d+)$`).exec(one)?.[1]))
  return ISSUES.filter(
    ({ number, closedAt, parent, comments }) =>
      (!q.includes('is:closed') || closedAt !== null) &&
      (!q.includes('is:open') || closedAt === null) &&
      (!q.includes('has:sub-issue') || hasSubIssues(number)) &&
      (!q.includes('no:sub-issue') || !hasSubIssues(number)) &&
      (phrase === undefined || comments.some(({ body }) => body.includes(phrase))) &&
      (parents === undefined || (parent !== undefined && parents.includes(parent))),
  )
}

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
      const items = found(q, repo).map(({ number, closedAt, parent }) => ({
        node_id: nodeId(number),
        number,
        title: '',
        state: closedAt === null ? 'open' : 'closed',
        closed_at: closedAt,
        html_url: htmlUrl(number),
        parent_issue_url: parent === undefined ? null : `https://api.github.com/repos/${repo}/issues/${parent}`,
      }))
      return json(200, { total_count: items.length, incomplete_results: false, items: paged(asked, items) })
    }
    const one = new RegExp(`^/repos/${repo}/issues/(\\d+)$`).exec(asked.pathname)
    if (one) {
      const issue = ISSUES.find(({ number }) => number === Number(one[1]))
      if (!issue || issue.gone) return json(404, { message: 'Not Found' })
      const { number, closedAt, pullRequest } = issue
      const state = closedAt === null ? 'open' : 'closed'
      const sub_issues_summary = { total: ISSUES.filter(({ parent }) => parent === number).length }
      const fields = { node_id: nodeId(number), number, state, closed_at: closedAt, html_url: htmlUrl(number), sub_issues_summary }
      return json(200, { ...fields, ...(pullRequest && { pull_request: {} }) })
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

/** `transport`, answering each request whose URL `fails` matches with a server error. */
function failing(transport: Transport, fails: RegExp): Transport {
  return async (url, init) => (fails.test(decodeURIComponent(url)) ? json(500, { message: 'Server Error' }) : transport(url, init))
}

/** What each step of reading parents asks for: the search for parents, for sub-issues, and the open parent's comments. */
const PARENT_STEPS = { openParents: /has:sub-issue in:comments/, leaves: /parent-issue:/, openParentComments: /\/issues\/12\/comments\?/ }

/** The synthetic connector, on the stand-in GitHub as `through` changes its answers. */
export const githubMarkedThrough = (through: (github: Transport) => Transport): Connector => connect(through(standIn(`${REPO.owner}/${REPO.repo}`)))

export const githubMarked: MarkedSubject = {
  synthetic: () => connect(standIn(`${REPO.owner}/${REPO.repo}`)),
  refusedToken: () => connect(standIn(`${REPO.owner}/${REPO.repo}`), 'refused'),
  unknown: () => githubConnector({ ...REPO, repo: 'forecaster-synthetic-unknown' }, 'token', standIn(`${REPO.owner}/${REPO.repo}`), { wait: noWait }),
  unreachable: () =>
    connect(async () => {
      throw new TypeError('fetch failed', { cause: new Error('getaddrinfo ENOTFOUND') })
    }),
  commentsUnavailable: () => connect(failing(standIn(`${REPO.owner}/${REPO.repo}`), /\/comments\?/)),
  parentStepUnavailable: (step) => connect(failing(standIn(`${REPO.owner}/${REPO.repo}`), PARENT_STEPS[step])),
  newestFirst: [2, 7, 5, 1].map(nodeId),
  mentionedOnly: nodeId(3),
  gone: nodeId(6),
  open: nodeId(4),
  closedParent: {
    id: nodeId(7),
    ref: '7',
    leaves: [{ id: nodeId(10) }, { id: nodeId(11), finishedAt: '2026-11-16T10:00:00Z' }, { id: nodeId(9), finishedAt: '2026-11-12T10:00:00Z' }],
  },
  openParent: { id: nodeId(12), ref: '12', leaves: [{ id: nodeId(13), finishedAt: '2026-11-14T10:00:00Z' }, { id: nodeId(14) }] },
  childless: nodeId(1),
  comments: { [nodeId(1)]: [RECORD], [nodeId(2)]: [RECORD, `  ${RECORD}`], [nodeId(5)]: [RECORD], [nodeId(7)]: [RECORD], [nodeId(12)]: [RECORD] },
  byRef: {
    // #11 finished with no marked comment, #14 open, #1 finished with one, #6 deleted, #99 never made, #15 a pull
    // request, and a Jira key
    refs: ['11', '14', '1', '6', '99', '15', 'SYN-3'],
    tickets: [
      { id: nodeId(11), url: htmlUrl(11), finishedAt: '2026-11-16T10:00:00Z' },
      { id: nodeId(14), url: htmlUrl(14) },
      { id: nodeId(1), url: htmlUrl(1), finishedAt: '2026-11-01T10:00:00Z' },
    ],
  },
}
