import { expect, test } from 'vitest'
import { proxiedConnector } from '../../src/app/proxiedConnector.js'

// The web build's connectors (#545): Jira isn't offered there, so a Jira connection reads nothing, its tracker
// unavailable, and asks the backend nothing.

test('a Jira connection reads nothing through the proxy, its tracker unavailable', async () => {
  const asked: string[] = []
  const fetch = async (input: RequestInfo | URL) => {
    asked.push(String(input))
    return new Response('{}')
  }
  const connector = proxiedConnector(fetch, async () => undefined)(
    { tracker: 'jira', site: 'acme.atlassian.net', projectKey: 'SHOP', email: 'em@example.com' },
    'token',
  )

  expect(await connector.milestoneChoices()).toEqual({ ok: false, failure: 'unavailable' })
  expect(await connector.read('project = SHOP', '2026-01-01T00:00:00Z')).toEqual({ ok: false, failure: 'unavailable' })
  expect(asked).toEqual([])
})
