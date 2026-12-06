import { describe, expect, test } from 'vitest'
import type { Connector, MarkedRead } from '../../src/connectors/connector.js'
import type { ContractSubject, MarkedSubject } from './connectorContract.js'
import { githubSubject } from './github/githubSubject.js'
import { jiraSubject } from './jira/jiraSubject.js'
import { MARKED } from './scenarios.js'

// Seam C: a read of marked comments (tickets #461 and #462), for every connector that reads them: the finished tickets with a
// comment opening with a marker, newest finished first, up to a cap, each with only those comments, whoever wrote them.
// A general read: the suite's marker is the usage record's, but nothing here knows what it marks.

const subjects: [string, ContractSubject][] = [
  ['GitHub', githubSubject],
  ['Jira', jiraSubject],
]

const reading: [string, MarkedSubject][] = subjects.flatMap(([name, { marked }]) => (marked ? [[name, marked] as [string, MarkedSubject]] : []))

/** The connector's read of marked comments; one that has none fails the case. */
function markedTickets(connector: Connector, marker: string, cap: number): Promise<MarkedRead> {
  if (!connector.markedTickets) throw new Error('The connector reads no marked comments')
  return connector.markedTickets(marker, cap)
}

describe.each(reading)('%s connector, a read of marked comments', (_, marked) => {
  test('gives the finished tickets with a comment opening with the marker, newest finished first, each when it finished', async () => {
    const result = await markedTickets(marked.synthetic(), MARKED.marker, MARKED.cap)

    if (!result.ok) throw new Error(`read failed: ${result.failure}`)
    expect(result.tickets.map(({ id }) => id)).toEqual(marked.newestFirst)
    const finishes = result.tickets.map(({ finishedAt }) => Date.parse(finishedAt))
    expect(finishes).toEqual([...finishes].sort((a, b) => b - a))
    expect(result.incomplete).toBe(false)
  })

  test('gives only the comments opening with the marker, from any commenter, past the first page of comments', async () => {
    const result = await markedTickets(marked.synthetic(), MARKED.marker, MARKED.cap)

    if (!result.ok) throw new Error(`read failed: ${result.failure}`)
    expect(Object.fromEntries(result.tickets.map(({ id, comments }) => [id, comments]))).toEqual(marked.comments)
    for (const { url } of result.tickets) expect(url).toMatch(/^https:\/\//)
  })

  test('leaves out a ticket only mentioning the marker, an open one, and one deleted since the search found it', async () => {
    const result = await markedTickets(marked.synthetic(), MARKED.marker, MARKED.cap)

    if (!result.ok) throw new Error(`read failed: ${result.failure}`)
    expect(result.tickets.map(({ id }) => id)).not.toContain(marked.mentionedOnly)
    expect(result.tickets.map(({ id }) => id)).not.toContain(marked.open)
    expect(result.tickets.map(({ id }) => id)).not.toContain(marked.gone)
  })

  test('stops at the cap, keeping the newest finished', async () => {
    const result = await markedTickets(marked.synthetic(), MARKED.marker, MARKED.capped)

    if (!result.ok) throw new Error(`read failed: ${result.failure}`)
    expect(result.tickets.map(({ id }) => id)).toEqual(marked.newestFirst.slice(0, MARKED.capped))
  })

  test('of a marker no comment opens with gives an empty list, not a failure', async () => {
    expect(await markedTickets(marked.synthetic(), MARKED.nothing, MARKED.cap)).toEqual({ ok: true, tickets: [], incomplete: false })
  })

  test.each([
    ['with a refused token', () => marked.refusedToken(), 'unauthorised'],
    ['on a repo or project that does not exist', () => marked.unknown(), 'notFound'],
    ['with no network', () => marked.unreachable(), 'unavailable'],
    ["when a ticket's comments can't be read", () => marked.commentsUnavailable(), 'unavailable'],
  ])('%s fails as %s', async (_, connector, failure) => {
    expect(await markedTickets(connector(), MARKED.marker, MARKED.cap)).toEqual({ ok: false, failure })
  })
})
