import { describe, expect, test } from 'vitest'
import { MARKED } from '../scenarios.js'
import { jiraMarkedFailing } from './jiraMarkedStandIn.js'

// Seam C, Jira only: a read of marked comments finds when each ticket and each parent's leaf finished from the project's statuses, the
// tickets' changelogs, and, for one made in Done, when it was made; any of those failing fails the read.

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
