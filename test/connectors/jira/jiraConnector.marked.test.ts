import { describe, expect, test } from 'vitest'
import { MARKED } from '../scenarios.js'
import { jiraMarked, jiraMarkedFailing, jiraMarkedWithNo } from './jiraMarkedStandIn.js'

// Seam C, Jira only: a read of marked comments finds when each ticket and each parent's leaf finished from the project's statuses, the
// tickets' changelogs, and, for one made in Done, when it was made; any of those failing fails the read. It finds the finished
// tickets and the open parents by a search each, either of which may find none.

describe('Jira connector, a read of marked comments, when finding when its tickets finished fails', () => {
  test.each([
    ["the project's statuses", (url: string) => url.endsWith('/statuses')],
    ["the tickets' changelogs", (url: string) => url.endsWith('/changelog/bulkfetch')],
    ['the search for when tickets made in Done were made', (_: string, body: string) => body.includes('id in (')],
    ["the leaves' changelogs", (url: string, body: string) => url.endsWith('/changelog/bulkfetch') && body.includes('"20012"')],
  ])('%s failing fails the read as unavailable', async (_, fails) => {
    const connector = jiraMarkedFailing(fails)

    expect(await connector.markedTickets?.(MARKED.marker, MARKED.cap)).toEqual({ ok: false, failure: 'unavailable' })
  })
})

describe('Jira connector, a read of marked comments, where one of its searches finds none', () => {
  test.each([
    ['open', 'the finished tickets', jiraMarked.newestFirst],
    ['finished', 'the open parents', [jiraMarked.openParent.id]],
  ] as const)('with none %s, gives %s', async (none, _, ids) => {
    const read = await jiraMarkedWithNo(none).markedTickets?.(MARKED.marker, MARKED.cap)

    expect(read?.ok && read.tickets.map(({ id }) => id)).toEqual(ids)
  })
})
