import { describe, expect, test } from 'vitest'
import { githubConnector } from '../../../src/connectors/github.js'
import { GITHUB_API, githubEndpointListed } from '../../../src/connectors/githubEndpoints.js'
import { noWait } from '../backoff.js'
import { FROM_THE_START, GITHUB_CASES, MARKED } from '../scenarios.js'
import { answering, json } from '../standIn.js'
import refusedToken from './recordings/refusedToken.json' with { type: 'json' }
import synthetic from './recordings/synthetic.json' with { type: 'json' }
import unknown from './recordings/unknown.json' with { type: 'json' }

// The allowlist (Seam C; spec #399): the web build's backend forwards to GitHub only the requests whose paths and
// parameters `githubEndpoints.ts` lists, so every request the GitHub connector makes must be one of them, or the
// proxy would refuse it. The recordings hold every request of the contract suite's scenarios; the rest are what no
// recording holds yet: paging past the first page, and reading marked comments.

const RECORDED = [...synthetic, ...refusedToken, ...unknown].map(({ request }) => request.url)

const CONNECTION = GITHUB_CASES.scenarios.synthetic.connection

/** Every URL the connector asks a GitHub answering `body` for, paging a read and reading marked comments. */
async function askedOfStandIn(): Promise<string[]> {
  const { transport, sent } = answering(async (url) => {
    const asked = new URL(url)
    if (asked.pathname.endsWith('/comments')) return json(200, [])
    const page = Number(asked.searchParams.get('page') ?? '1')
    const items = Array.from({ length: 100 }, (_, k) => ({
      node_id: `I_${page}_${k}`,
      number: page * 100 + k,
      title: '',
      state: 'closed',
      closed_at: '2026-11-01T10:00:00Z',
      html_url: `https://github.com/o/r/issues/${k}`,
    }))
    return json(200, { total_count: 250, incomplete_results: false, items: page < 3 ? items : items.slice(0, 50) })
  })
  const connector = githubConnector(CONNECTION, 'token', transport, { wait: noWait })
  await connector.read('label:"a"', FROM_THE_START)
  await connector.markedTickets?.(MARKED.marker, 1)
  return sent
}

const listed = (url: string): boolean => {
  const asked = new URL(url)
  return asked.origin === GITHUB_API && githubEndpointListed(asked.pathname, asked.searchParams)
}

describe('the GitHub endpoints the proxy forwards', () => {
  test('list every request the connector makes', async () => {
    const asked = [...RECORDED, ...(await askedOfStandIn())]

    expect(asked.some((url) => url.includes('/comments?'))).toBe(true)
    expect(asked.filter((url) => !listed(url))).toEqual([])
  })

  test.each([
    ['an unlisted path', '/user'],
    ['an unlisted parameter', '/repos/o/r/labels?per_page=1&state=open'],
    ['a parameter twice', '/search/issues?q=a&q=b'],
    ['a dot-dot segment for a repo', '/repos/o/../labels'],
    ['a dot segment for a repo', '/repos/o/./labels'],
    ['a path past a listed one', '/repos/o/r/labels/extra'],
    ['a write path', '/repos/o/r/issues/1/comments/2'],
  ])('refuse %s', (_, asked) => {
    const [path = '', query] = asked.split('?')
    expect(githubEndpointListed(path, new URLSearchParams(query))).toBe(false)
  })
})
