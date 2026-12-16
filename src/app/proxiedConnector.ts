import { githubConnector, githubRateLimited } from '../connectors/github.js'
import type { Connector, Transport } from '../connectors/connector.js'
import type { Connecting } from '../forecast/index.js'

/** The backend's proxy (#545): `/api/github/<path>` on the page's own origin forwards a read to GitHub's API. */
const PROXY = '/api/github'

/**
 * The web build's connectors, served with its backend (#545): GitHub's own connector, its reads sent through the
 * backend's proxy on the page's origin with the session's cookie, in place of to GitHub; none of its headers go, so no
 * token (`signInConnecting`'s stand-in stays here): the backend adds the EM's own. Jira isn't offered in the web build, so a Jira connection reads nothing.
 */
export function proxiedConnector(fetch: typeof window.fetch): Connecting['connector'] {
  const proxied: Transport = async (url) => {
    const { pathname, search } = new URL(url)
    const answer = await fetch(`${PROXY}${pathname}${search}`, { credentials: 'same-origin' })
    // GitHub's 403 that isn't a rate limit refuses the repo to the sign-in (its organisation's SSO, or the app not on
    // it), not the sign-in itself, which only a 401 ends (spec #399): read as the repo out of reach, not to sign in again
    return answer.status === 403 && !githubRateLimited(answer) ? new Response(answer.body, { status: 404, headers: answer.headers }) : answer
  }
  return (connection, token) => (connection.tracker === 'github' ? githubConnector(connection, token, proxied) : UNREAD)
}

const unavailable = async () => ({ ok: false as const, failure: 'unavailable' as const })

/** A connector that reads nothing, its tracker unavailable. */
const UNREAD: Connector = { milestoneChoices: unavailable, searchChoices: unavailable, read: unavailable }
