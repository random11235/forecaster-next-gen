import { describe, expect, test } from 'vitest'
import type { Connector, MarkedRead, MarkedTicket } from '../../src/connectors/connector.js'
import type { ContractSubject, MarkedSubject } from './connectorContract.js'
import { githubSubject } from './github/githubSubject.js'
import { jiraSubject } from './jira/jiraSubject.js'
import { MARKED } from './scenarios.js'

// Seam C: a read of marked comments (tickets #461 and #462), for every connector that reads them: the finished tickets with a
// comment opening with a marker, newest finished first, up to a cap, each with only those comments, whoever wrote them;
// and the parents with one still open (#600), each parent with its leaves beneath it, finished or not.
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

/** The read of `marked`'s synthetic tracker, with the marker and the full cap; a failed read fails the case. */
async function readTickets(marked: MarkedSubject): Promise<MarkedTicket[]> {
  const result = await markedTickets(marked.synthetic(), MARKED.marker, MARKED.cap)
  if (!result.ok) throw new Error(`read failed: ${result.failure}`)
  return result.tickets
}

/** The read's ticket `id`, its leaves in id order, so a case doesn't depend on the order search found them in. */
async function ticketWithLeaves(marked: MarkedSubject, id: string): Promise<MarkedTicket | undefined> {
  const ticket = (await readTickets(marked)).find((each) => each.id === id)
  return ticket?.leaves ? { ...ticket, leaves: [...ticket.leaves].sort((a, b) => a.id.localeCompare(b.id)) } : ticket
}

describe.each(reading)('%s connector, a read of marked comments', (_, marked) => {
  test('gives the finished tickets with a comment opening with the marker, newest finished first, each when it finished', async () => {
    const result = await markedTickets(marked.synthetic(), MARKED.marker, MARKED.cap)

    if (!result.ok) throw new Error(`read failed: ${result.failure}`)
    const finished = result.tickets.filter(({ finishedAt }) => finishedAt !== undefined)
    expect(finished.map(({ id }) => id)).toEqual(marked.newestFirst)
    const finishes = finished.map(({ finishedAt }) => Date.parse(finishedAt ?? ''))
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

  test('stops at the cap, keeping the newest finished, and still gives the open parents', async () => {
    const result = await markedTickets(marked.synthetic(), MARKED.marker, MARKED.capped)

    if (!result.ok) throw new Error(`read failed: ${result.failure}`)
    expect(result.tickets.map(({ id }) => id)).toEqual([...marked.newestFirst.slice(0, MARKED.capped), marked.openParent.id])
  })

  test("gives a finished parent's leaves through a sub-parent, each with when it finished or none", async () => {
    const ticket = await ticketWithLeaves(marked, marked.closedParent.id)

    expect(ticket?.leaves).toEqual(marked.closedParent.leaves)
  })

  test('gives an open parent with the marker with its comments, no finish, and its leaves', async () => {
    const ticket = await ticketWithLeaves(marked, marked.openParent.id)

    expect(ticket).toEqual({
      id: marked.openParent.id,
      url: expect.stringMatching(/^https:\/\//),
      comments: marked.comments[marked.openParent.id],
      leaves: marked.openParent.leaves,
    })
  })

  test('gives a ticket with no children no leaves', async () => {
    const ticket = (await readTickets(marked)).find(({ id }) => id === marked.childless)

    expect(ticket).toBeDefined()
    expect(ticket).not.toHaveProperty('leaves')
  })

  test('of a marker no comment opens with gives an empty list, not a failure', async () => {
    expect(await markedTickets(marked.synthetic(), MARKED.nothing, MARKED.cap)).toEqual({ ok: true, tickets: [], incomplete: false })
  })

  test.each([
    ['with a refused token', () => marked.refusedToken(), 'unauthorised'],
    ['on a repo or project that does not exist', () => marked.unknown(), 'notFound'],
    ['with no network', () => marked.unreachable(), 'unavailable'],
    ["when a ticket's comments can't be read", () => marked.commentsUnavailable(), 'unavailable'],
    ['when the search for open parents fails', () => marked.parentStepUnavailable('openParents'), 'unavailable'],
    ["when the search for a parent's leaves fails", () => marked.parentStepUnavailable('leaves'), 'unavailable'],
    ["when an open parent's comments can't be read", () => marked.parentStepUnavailable('openParentComments'), 'unavailable'],
  ])('%s fails as %s', async (_, connector, failure) => {
    expect(await markedTickets(connector(), MARKED.marker, MARKED.cap)).toEqual({ ok: false, failure })
  })
})

describe.each(reading)('%s connector, a read of tickets by ref', (_, marked) => {
  /** The connector's read by ref; one that has none fails the case. */
  function ticketsByRef(connector: Connector, refs: string[]) {
    if (!connector.ticketsByRef) throw new Error('The connector reads no tickets by ref')
    return connector.ticketsByRef(refs)
  }

  test('gives each ticket a ref names, with its id, url and finish, whether or not it has a marked comment, and leaves out refs naming none', async () => {
    const result = await ticketsByRef(marked.synthetic(), marked.byRef.refs)

    expect(result).toEqual({ ok: true, tickets: marked.byRef.tickets })
  })

  test('gives a parent, finished or open, its leaves beneath it, as the read of marked comments does', async () => {
    const { closedParent, openParent } = marked
    const result = await ticketsByRef(marked.synthetic(), [closedParent.ref, openParent.ref])

    if (!result.ok) throw new Error(`read failed: ${result.failure}`)
    const read = result.tickets.map(({ id, leaves }) => ({ id, leaves: leaves?.sort((a, b) => a.id.localeCompare(b.id)) }))
    expect(read).toEqual([closedParent, openParent].map(({ id, leaves }) => ({ id, leaves })))
  })

  test("fails when a parent's leaves can't be read", async () => {
    expect(await ticketsByRef(marked.parentStepUnavailable('leaves'), [marked.openParent.ref])).toEqual({ ok: false, failure: 'unavailable' })
  })

  test('reads nothing for no refs', async () => {
    expect(await ticketsByRef(marked.unreachable(), [])).toEqual({ ok: true, tickets: [] })
  })

  test.each([
    ['with a refused token', () => marked.refusedToken(), 'unauthorised'],
    ['when the tracker can’t be reached', () => marked.unreachable(), 'unavailable'],
  ] as const)('fails %s', async (_, connector, failure) => {
    expect(await ticketsByRef(connector(), marked.byRef.refs)).toMatchObject({ ok: false, failure })
  })
})
