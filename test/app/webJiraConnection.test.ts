import { expect, test } from 'vitest'
import { text } from './dom.js'
import { webPages } from './webPage.js'

// The web build served with its backend (#545) offers no Jira: a Jira connection its browser's storage still holds
// reads nothing, its tracker unavailable, and asks the backend's GitHub proxy nothing.

const pages = webPages()

const JIRA_SETUP = {
  connections: { team: { tracker: 'jira', site: 'acme.atlassian.net', projectKey: 'SHOP', email: 'em@example.com' } },
  milestoneQueries: {},
  comparableWorkQueries: {},
  setups: { team: { open: true, connection: 'made' } },
  readFailures: {},
}

test('a Jira connection held in the browser’s storage reads nothing, and asks the proxy nothing', async () => {
  const page = await pages.open({
    hash: '#/inputs',
    stored: new Map([['forecaster.setup', JSON.stringify(JIRA_SETUP)]]),
    backend: { signedIn: true, github: () => ({ status: 500, body: {} }) },
  })

  await page.until('the tracker unavailable', () => text(page.window.document).includes('The tracker couldn’t list what to pick from just now.'))

  expect(page.askedBackend.filter((asked) => asked.includes('/api/github/'))).toEqual([])
})
