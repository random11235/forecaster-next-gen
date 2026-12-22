import { describe, expect, test } from 'vitest'
import type { Transport } from '../../../src/connectors/connector.js'
import { MARKED } from '../scenarios.js'
import { json } from '../standIn.js'
import { githubMarked, githubMarkedThrough } from './githubMarkedStandIn.js'

// Seam C, GitHub only: a read of marked comments when issue search gives only part of what it finds, having timed out
// or found more than the 1,000 it gives.

type SearchAnswer = { incomplete_results: boolean; items: { node_id: string }[] }

/** `github`, each of its answers to a search `asked` picks changed by `change`. */
const searchChanged =
  (asked: (search: URLSearchParams) => boolean, change: (answer: SearchAnswer) => SearchAnswer) =>
  (github: Transport): Transport =>
  async (url, init) => {
    const { pathname, searchParams } = new URL(url)
    const response = await github(url, init)
    return pathname === '/search/issues' && asked(searchParams) ? json(200, change((await response.json()) as SearchAnswer)) : response
  }

describe('GitHub connector, a read of marked comments', () => {
  test.each([
    ['closed issues', /is:closed/],
    ['parents', /has:sub-issue in:comments/],
    ['leaves', /parent-issue:/],
  ])('says it is incomplete where only its search for %s was cut short', async (_, cut) => {
    const connector = githubMarkedThrough(
      searchChanged(
        (search) => cut.test(search.get('q') ?? ''),
        (answer) => ({ ...answer, incomplete_results: true }),
      ),
    )

    expect(await connector.markedTickets?.(MARKED.marker, MARKED.cap)).toMatchObject({ ok: true, incomplete: true })
  })

  test('gives the newest closed where search finds more than it gives', async () => {
    const [newest] = githubMarked.newestFirst
    // past what it gives, search leaves the newest out unless asked for the most recently updated first
    const connector = githubMarkedThrough(
      searchChanged(
        (search) => /is:closed/.test(search.get('q') ?? '') && !(search.get('sort') === 'updated' && search.get('order') === 'desc'),
        (answer) => ({ ...answer, items: answer.items.filter(({ node_id }) => node_id !== newest) }),
      ),
    )
    const read = await connector.markedTickets?.(MARKED.marker, MARKED.cap)

    expect(read?.ok && read.tickets[0]?.id).toBe(newest)
  })
})
