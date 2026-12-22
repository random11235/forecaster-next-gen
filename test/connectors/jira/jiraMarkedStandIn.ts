import { jiraConnector } from '../../../src/connectors/jira.js'
import type { Connector, Transport } from '../../../src/connectors/connector.js'
import { noWait } from '../backoff.js'
import type { MarkedSubject } from '../connectorContract.js'
import { JIRA_CASES, MARKED } from '../scenarios.js'
import { json } from '../standIn.js'

// A Jira standing in for the space SYN's marked comments, which aren't seeded yet (ticket #462 needs the maintainer to
// seed them and run `npm run record:jira`): it answers JQL search, the project's statuses, changelogs and each
// issue's comments as Jira Cloud does, so the contract suite's marked-comments cases run on the Jira connector until
// they are recorded. Its search reads the clauses the connector sends: status category, comment text, parent and ids.

const CONNECTION = JIRA_CASES.scenarios.synthetic.connection
const EMAIL_TOKEN = `Basic ${btoa(`${CONNECTION.email}:token`)}`
const RECORD = `${MARKED.marker}\n\n\`\`\`json\n{}\n\`\`\`\n`
const TO_DO = '10003'
const DONE = '10004'

interface StandInIssue {
  id: string
  /** When it was resolved, which JQL orders by; none while it is open. */
  resolvedAt: string | null
  /** When it last moved into Done, as its changelog says; none for one made in Done. */
  movedIntoDone?: string
  created: string
  /** The id of the ticket it is a child issue of. */
  parent?: string
  /** Each comment's body and author. */
  comments: { body: string; author: string }[]
  /** Deleted since search indexed it: its comments are not found. */
  gone?: true
}

/** Comments that say nothing of records, `count` of them. */
const chatter = (count: number) => Array.from({ length: count }, (_, k) => ({ body: `Comment ${k + 1}`, author: 'em' }))

// Listed by id, so a search that isn't ordered by resolution date gives them in another order.
const ISSUES: StandInIssue[] = [
  {
    id: '20001',
    resolvedAt: '2026-11-01T10:00:00.000+1100',
    movedIntoDone: '2026-11-01T10:00:00Z',
    created: '2026-10-01T10:00:00.000+1100',
    comments: [...chatter(1), { body: RECORD, author: 'runner-a' }],
  },
  // records by two commenters, and a comment between them
  {
    id: '20002',
    resolvedAt: '2026-11-20T10:00:00.000+0000',
    movedIntoDone: '2026-11-20T10:00:00Z',
    created: '2026-10-01T10:00:00.000+0000',
    comments: [{ body: RECORD, author: 'runner-b' }, ...chatter(1), { body: `  ${RECORD}`, author: 'runner-c' }],
  },
  // the marker mentioned, never opening a comment
  {
    id: '20003',
    resolvedAt: '2026-11-10T10:00:00.000+0000',
    movedIntoDone: '2026-11-10T10:00:00Z',
    created: '2026-10-01T10:00:00.000+0000',
    comments: [{ body: `The ${MARKED.marker} format is in the docs.`, author: 'em' }],
  },
  // still open
  { id: '20004', resolvedAt: null, created: '2026-10-01T10:00:00.000+0000', comments: [{ body: RECORD, author: 'runner-a' }] },
  // its record past the first page of comments
  {
    id: '20005',
    resolvedAt: '2026-11-15T10:00:00.000+0000',
    movedIntoDone: '2026-11-15T10:00:00Z',
    created: '2026-10-01T10:00:00.000+0000',
    comments: [...chatter(100), { body: RECORD, author: 'runner-a' }],
  },
  // deleted since search found it
  {
    id: '20006',
    resolvedAt: '2026-11-25T10:00:00.000+0000',
    movedIntoDone: '2026-11-25T10:00:00Z',
    created: '2026-10-01T10:00:00.000+0000',
    comments: [{ body: RECORD, author: 'runner-a' }],
    gone: true,
  },
  // reopened and finished again, its resolution kept from its first finish: the newest finished, though resolved long ago
  {
    id: '20008',
    resolvedAt: '2026-10-01T10:00:00.000+0000',
    movedIntoDone: '2026-11-30T10:00:00Z',
    created: '2026-09-01T10:00:00.000+0000',
    comments: [{ body: RECORD, author: 'runner-b' }],
  },
  // made in Done, never moved there: it finished when it was made
  { id: '20007', resolvedAt: '2026-11-05T10:00:00.000+0000', created: '2026-11-05T10:00:00.000+0000', comments: [{ body: RECORD, author: 'runner-a' }] },
  // a finished parent: a leaf of its own, and a sub-parent with no record, with a leaf finished and one open
  {
    id: '20009',
    resolvedAt: '2026-11-18T10:00:00.000+0000',
    movedIntoDone: '2026-11-18T10:00:00Z',
    created: '2026-10-01T10:00:00.000+0000',
    comments: [{ body: RECORD, author: 'runner-a' }],
  },
  { id: '20010', resolvedAt: null, created: '2026-10-01T10:00:00.000+0000', parent: '20009', comments: [] },
  {
    id: '20011',
    resolvedAt: '2026-11-16T10:00:00.000+0000',
    movedIntoDone: '2026-11-16T10:00:00Z',
    created: '2026-10-01T10:00:00.000+0000',
    parent: '20009',
    comments: [],
  },
  {
    id: '20012',
    resolvedAt: '2026-11-12T10:00:00.000+0000',
    movedIntoDone: '2026-11-12T10:00:00Z',
    created: '2026-10-01T10:00:00.000+0000',
    parent: '20010',
    comments: [],
  },
  { id: '20013', resolvedAt: null, created: '2026-10-01T10:00:00.000+0000', parent: '20010', comments: [] },
  // a parent still open, with a leaf finished and one open
  { id: '20014', resolvedAt: null, created: '2026-10-01T10:00:00.000+0000', comments: [...chatter(1), { body: RECORD, author: 'runner-b' }] },
  {
    id: '20015',
    resolvedAt: '2026-11-14T10:00:00.000+0000',
    movedIntoDone: '2026-11-14T10:00:00Z',
    created: '2026-10-01T10:00:00.000+0000',
    parent: '20014',
    comments: [],
  },
  { id: '20016', resolvedAt: null, created: '2026-10-01T10:00:00.000+0000', parent: '20014', comments: [] },
]

const keyOf = (id: string) => `SYN-${Number(id) - 20000}`
const instant = (timestamp: string) => Date.parse(timestamp.replace(/([+-]\d{2})(\d{2})$/, '$1:$2'))

/** Jira on ralphhockley.atlassian.net, with only the project `project`, accepting only its account's token `token`. */
function standIn(project: string): Transport {
  return async (url, init) => {
    if (url === `https://${CONNECTION.site}/_edge/tenant_info`) return json(200, { cloudId: 'cloud-syn' })
    if (new Headers(init?.headers).get('authorization') !== EMAIL_TOKEN) {
      return new Response('Client must be authenticated to access this resource.', { status: 401 })
    }
    const asked = new URL(url)
    const path = asked.pathname.replace(/^\/ex\/jira\/cloud-syn/, '')
    const noProject = json(404, { errorMessages: [`No project could be found with key '${CONNECTION.projectKey}'.`], errors: {} })
    if (path === `/rest/api/3/project/${project}`) return json(200, {})
    if (path === `/rest/api/3/project/${project}/statuses`) {
      return json(200, [
        {
          statuses: [
            { id: TO_DO, statusCategory: { key: 'new' } },
            { id: DONE, statusCategory: { key: 'done' } },
          ],
        },
      ])
    }
    if (path.startsWith('/rest/api/3/project/')) return noProject
    const body = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>
    if (path === '/rest/api/3/changelog/bulkfetch') {
      const ids = body.issueIdsOrKeys as string[]
      const issueChangeLogs = ISSUES.filter(({ id, movedIntoDone }) => ids.includes(id) && movedIntoDone !== undefined).map(({ id, movedIntoDone }) => ({
        issueId: id,
        changeHistories: [{ created: Date.parse(movedIntoDone ?? ''), items: [{ fieldId: 'status', from: TO_DO, to: DONE }] }],
      }))
      return json(200, { issueChangeLogs })
    }
    if (path === '/rest/api/3/search/jql') return search(project, body)
    const byKey = new RegExp(`^/rest/api/3/issue/(${project}-\\d+)$`).exec(path)
    if (byKey) {
      const issue = ISSUES.find(({ id }) => keyOf(id) === byKey[1])
      if (!issue || issue.gone) return json(404, { errorMessages: ['Issue does not exist or you do not have permission to see it.'], errors: {} })
      return json(200, { id: issue.id, key: keyOf(issue.id), fields: { status: statusOf(issue) } })
    }
    const comments = /^\/rest\/api\/2\/issue\/(\d+)\/comment$/.exec(path)
    const issue = comments && ISSUES.find(({ id }) => id === comments[1])
    if (!issue || issue.gone) return json(404, { errorMessages: ['Issue does not exist or you do not have permission to see it.'], errors: {} })
    const startAt = Number(asked.searchParams.get('startAt') ?? '0')
    const maxResults = Number(asked.searchParams.get('maxResults') ?? '50')
    const page = issue.comments.slice(startAt, startAt + maxResults).map(({ body, author }) => ({ body, author: { displayName: author } }))
    return json(200, { comments: page, startAt, maxResults, total: issue.comments.length })
  }
}

/** A ticket's status category, as search gives it in its `status` field. */
const statusOf = ({ resolvedAt }: StandInIssue) => ({ statusCategory: { key: resolvedAt === null ? 'new' : 'done' } })

/** Enhanced JQL search: by comment text in finished or open tickets, ordered as asked, a page by cursor; by ids, when made; or by parent. */
function search(project: string, { jql, maxResults, nextPageToken }: Record<string, unknown>): Response {
  const query = String(jql)
  // Search matches nothing, rather than failing, on a project that doesn't exist or can't be seen.
  if (!query.startsWith(`project = "${project}" AND `)) return json(200, { issues: [], isLast: true })
  const byIds = /\bid in \(([^)]*)\)/.exec(query)
  if (byIds) {
    const ids = (byIds[1] ?? '').split(/,\s*/)
    return json(200, { issues: ISSUES.filter(({ id }) => ids.includes(id)).map(({ id, created }) => ({ id, fields: { created } })), isLast: true })
  }
  const byParent = /\bparent in \(([^)]*)\)/.exec(query)
  if (byParent) {
    const parents = (byParent[1] ?? '').split(/,\s*/)
    const children = ISSUES.filter(({ parent }) => parent !== undefined && parents.includes(parent))
    return json(200, {
      issues: children.map((issue) => ({ id: issue.id, key: keyOf(issue.id), fields: { parent: { id: issue.parent }, status: statusOf(issue) } })),
      isLast: true,
    })
  }
  const phrase = /comment ~ "\\"([^\\]*)\\""/.exec(query)?.[1]
  const category = /statusCategory (!?=) Done/.exec(query)?.[1]
  if (phrase === undefined || category === undefined) throw new Error(`The stand-in Jira can't answer ${query}`)
  const found = ISSUES.filter(({ resolvedAt, comments }) => (resolvedAt !== null) === (category === '=') && comments.some(({ body }) => body.includes(phrase)))
  if (/ORDER BY resolutiondate DESC$/i.test(query)) found.sort((a, b) => instant(b.resolvedAt ?? '') - instant(a.resolvedAt ?? ''))
  const per = Number(maxResults ?? 50)
  const from = nextPageToken === undefined ? 0 : Number(nextPageToken)
  const issues = found.slice(from, from + per).map(({ id }) => ({ id, key: keyOf(id), fields: {} }))
  const isLast = from + per >= found.length
  return json(200, isLast ? { issues, isLast } : { issues, isLast, nextPageToken: String(from + per) })
}

const connect = (transport: Transport, token = 'token'): Connector => jiraConnector(CONNECTION, token, transport, noWait)

/** The synthetic connector, on a Jira answering each request `fails` picks, by its URL and body, with a server error. */
export function jiraMarkedFailing(fails: (url: string, body: string) => boolean): Connector {
  const jira = standIn(CONNECTION.projectKey)
  return connect(async (url, init) => (fails(url, String(init?.body ?? '')) ? json(500, { errorMessages: ['Internal server error.'] }) : jira(url, init)))
}

/** The synthetic connector, on a Jira where no `none` ticket's comments mention the marker: none finished, or none open. */
export function jiraMarkedWithNo(none: 'finished' | 'open'): Connector {
  const jira = standIn(CONNECTION.projectKey)
  const searched = `statusCategory ${none === 'finished' ? '=' : '!='} Done`
  return connect(async (url, init) => (String(init?.body ?? '').includes(searched) ? json(200, { issues: [], isLast: true }) : jira(url, init)))
}

export const jiraMarked: MarkedSubject = {
  byRef: {
    // SYN-11 finished with no marked comment, SYN-16 open, SYN-1 finished with one, SYN-6 deleted, SYN-99 never made,
    // another project's key, and a GitHub issue's number
    refs: ['SYN-11', 'SYN-16', 'SYN-1', 'SYN-6', 'SYN-99', 'OTHER-1', '12'],
    tickets: [
      { id: '20011', url: `https://${CONNECTION.site}/browse/SYN-11`, finishedAt: '2026-11-16T10:00:00.000Z' },
      { id: '20016', url: `https://${CONNECTION.site}/browse/SYN-16` },
      { id: '20001', url: `https://${CONNECTION.site}/browse/SYN-1`, finishedAt: '2026-11-01T10:00:00.000Z' },
    ],
  },
  synthetic: () => connect(standIn(CONNECTION.projectKey)),
  refusedToken: () => connect(standIn(CONNECTION.projectKey), 'refused'),
  unknown: () => jiraConnector({ ...CONNECTION, projectKey: 'SYNUNKNOWN' }, 'token', standIn(CONNECTION.projectKey), noWait),
  unreachable: () =>
    connect(async () => {
      throw new TypeError('fetch failed', { cause: new Error('getaddrinfo ENOTFOUND') })
    }),
  commentsUnavailable: () => jiraMarkedFailing((url) => /\/comment\?/.test(url)),
  parentStepUnavailable: (step) =>
    jiraMarkedFailing(
      {
        openParents: (_: string, body: string) => body.includes('statusCategory != Done'),
        leaves: (_: string, body: string) => body.includes('parent in ('),
        openParentComments: (url: string) => url.includes('/issue/20014/comment?'),
      }[step],
    ),
  newestFirst: ['20008', '20002', '20009', '20005', '20007', '20001'],
  mentionedOnly: '20003',
  gone: '20006',
  open: '20004',
  closedParent: {
    id: '20009',
    ref: 'SYN-9',
    leaves: [{ id: '20011', finishedAt: '2026-11-16T10:00:00.000Z' }, { id: '20012', finishedAt: '2026-11-12T10:00:00.000Z' }, { id: '20013' }],
  },
  openParent: { id: '20014', ref: 'SYN-14', leaves: [{ id: '20015', finishedAt: '2026-11-14T10:00:00.000Z' }, { id: '20016' }] },
  childless: '20001',
  comments: {
    '20008': [RECORD],
    '20001': [RECORD],
    '20002': [RECORD, `  ${RECORD}`],
    '20005': [RECORD],
    '20007': [RECORD],
    '20009': [RECORD],
    '20014': [RECORD],
  },
}
