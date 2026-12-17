import { githubConnector } from '../connectors/github.js'
import type { Connector, Transport } from '../connectors/connector.js'
import type { Wait } from '../connectors/remote.js'
import type { Connecting } from '../forecast/index.js'

/** The backend's proxy (#545): `/api/github/<path>` on the page's own origin forwards a read to GitHub's API. */
const PROXY = '/api/github'

/**
 * The web build's connectors, served with its backend (#545): GitHub's own connector, its reads sent through the
 * backend's proxy on the page's origin with the session's cookie, in place of to GitHub; none of its headers go, so no
 * token (`signInConnecting`'s stand-in stays here): the backend adds the EM's own, so a refusal reads as the
 * sign-in's (`through: 'proxy'`). It waits out the proxy's rate limit with `wait`, where given, which can tell the page
 * about the wait first; else on a timer. Jira isn't offered in the web build, so a Jira connection reads nothing.
 */
export function proxiedConnector(fetch: typeof window.fetch, wait?: Wait): Connecting['connector'] {
  const proxied: Transport = async (url) => {
    const { pathname, search } = new URL(url)
    return fetch(`${PROXY}${pathname}${search}`, { credentials: 'same-origin' })
  }
  return (connection, token) =>
    connection.tracker === 'github' ? githubConnector(connection, token, proxied, { through: 'proxy', ...(wait && { wait }) }) : UNREAD
}

const unavailable = async () => ({ ok: false as const, failure: 'unavailable' as const })

/** A connector that reads nothing, its tracker unavailable. */
const UNREAD: Connector = { milestoneChoices: unavailable, searchChoices: unavailable, read: unavailable }
