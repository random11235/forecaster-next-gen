import type { Transport } from '../connector.js'

/**
 * Posting one comment with a recording token, for the recording hook and the app to post usage comments (spec #489,
 * ADR 0013). Unlike the reads (`remote.ts`) it never backs off: a rate limit is the answer at once, and the caller
 * aborts a post at its own deadline through its signal.
 */

/**
 * Where a comment goes, and the recording token that posts it: on GitHub, an issue of the connected repo
 * (`owner/name`); on Jira, an issue of the connected project, through Atlassian's gateway to the site's cloud id, as
 * the token's account (`email`). The ticket is a GitHub issue number, or a Jira issue key in the project.
 */
export type CommentPost =
  | { tracker: 'github'; repo: string; ticket: string; token: string }
  | { tracker: 'jira'; cloudId: string; projectKey: string; ticket: string; email: string; token: string }

/**
 * How the tracker answered, as ADR 0013 needs it: the comment accepted; the token refused (a 401, or a 403 that isn't
 * a rate limit), `status` being which; rate limited; the ticket refused, with the tracker's answer (`status` `null`
 * where it was refused before sending, not being the connected repo's or project's); or no answer in time: the network
 * failed, the tracker failed (a 5xx), or the caller aborted the post.
 */
export type PostAnswer =
  | { outcome: 'accepted' }
  | { outcome: 'tokenRefused'; status: number }
  | { outcome: 'rateLimited' }
  | { outcome: 'ticketRefused'; status: number | null; message: string }
  | { outcome: 'noAnswer' }

// Copies of what the reads use (github/endpoints.ts, githubConnector.ts's `rateLimited`, jira/jiraApi.ts), as this
// folder imports none of them at runtime: change both together.
const GITHUB_API = 'https://api.github.com'
const JIRA_GATEWAY = 'https://api.atlassian.com/ex/jira'

/** A GitHub owner or repo name: letters, digits, `.`, `_` and `-`, but not `.` or `..` alone. */
const GITHUB_NAME = /^(?!\.{1,2}$)[A-Za-z0-9._-]+$/
const ISSUE_NUMBER = /^[1-9][0-9]*$/
const JIRA_PROJECT_KEY = /^[A-Z][A-Z0-9_]+$/
const CLOUD_ID = /^[0-9a-fA-F-]+$/

/** The longest tracker's answer kept with a refused ticket. */
const LONGEST_MESSAGE = 300

/** The request to send, or why the ticket isn't one this post may reach. */
type Target = { url: string; headers: Record<string, string>; rateLimited: (response: Response, message: string) => boolean } | { outOfScope: string }

function githubTarget({ repo, ticket, token }: Extract<CommentPost, { tracker: 'github' }>): Target {
  const [owner, name, ...rest] = repo.split('/')
  if (owner === undefined || name === undefined || rest.length > 0 || !GITHUB_NAME.test(owner) || !GITHUB_NAME.test(name))
    return { outOfScope: 'not a GitHub repo' }
  if (!ISSUE_NUMBER.test(ticket)) return { outOfScope: `${ticket} is not an issue of ${repo}` }
  return {
    url: `${GITHUB_API}/repos/${owner}/${name}/issues/${ticket}/comments`,
    headers: { authorization: `Bearer ${token}`, accept: 'application/vnd.github+json', 'x-github-api-version': '2022-11-28' },
    rateLimited: githubRateLimited,
  }
}

/** GitHub answers a rate limit with a 429, or a 403 that says so: in its headers, or, its secondary limit, its message. */
function githubRateLimited({ status, headers }: Response, message: string): boolean {
  if (status !== 403) return status === 429
  return headers.get('x-ratelimit-remaining') === '0' || headers.has('retry-after') || /secondary rate limit/i.test(message)
}

function jiraTarget({ cloudId, projectKey, ticket, email, token }: Extract<CommentPost, { tracker: 'jira' }>): Target {
  if (!CLOUD_ID.test(cloudId) || !JIRA_PROJECT_KEY.test(projectKey)) return { outOfScope: 'not a Jira project' }
  const [key, number, ...rest] = ticket.split('-')
  if (key !== projectKey || number === undefined || rest.length > 0 || !ISSUE_NUMBER.test(number))
    return { outOfScope: `${ticket} is not an issue of ${projectKey}` }
  return {
    url: `${JIRA_GATEWAY}/${cloudId}/rest/api/2/issue/${ticket}/comment`,
    headers: { authorization: `Basic ${btoa(`${email}:${token}`)}`, accept: 'application/json' },
    rateLimited: ({ status }) => status === 429,
  }
}

/** The tracker's message in an answer's body: GitHub's `message`, Jira's `errorMessages` and `errors`; else its text. */
function trackerMessage(text: string): string {
  try {
    const body = JSON.parse(text) as { message?: unknown; errorMessages?: unknown; errors?: unknown } | null
    const messages = [
      body?.message,
      ...(Array.isArray(body?.errorMessages) ? body.errorMessages : []),
      ...(body?.errors !== null && typeof body?.errors === 'object' ? Object.values(body.errors) : []),
    ].filter((message): message is string => typeof message === 'string' && message !== '')
    if (messages.length > 0) return messages.join(' ')
  } catch {
    // Not JSON: its text is the answer.
  }
  return text
}

/** `message` with the token cut out, should a tracker ever echo it, and cut short. */
function withoutToken(message: string, token: string): string {
  const cut = token === '' ? message : message.split(token).join('[token]')
  return cut.length > LONGEST_MESSAGE ? `${cut.slice(0, LONGEST_MESSAGE)}…` : cut
}

/**
 * Posts `body` as one comment on `post`'s ticket through `transport`, once, and classifies the answer. Only a network
 * failure (`fetch`'s `TypeError`) or an aborted `signal` is no answer: anything else the transport throws propagates.
 */
export async function postComment(post: CommentPost, body: string, transport: Transport, signal: AbortSignal): Promise<PostAnswer> {
  const target = post.tracker === 'github' ? githubTarget(post) : jiraTarget(post)
  if ('outOfScope' in target) return { outcome: 'ticketRefused', status: null, message: target.outOfScope }
  if (signal.aborted) return { outcome: 'noAnswer' }
  let response: Response
  let text: string
  try {
    response = await transport(target.url, {
      method: 'POST',
      headers: { ...target.headers, 'content-type': 'application/json' },
      body: JSON.stringify({ body }),
      signal,
    })
    text = await response.text()
  } catch (error) {
    if (signal.aborted || error instanceof TypeError) return { outcome: 'noAnswer' }
    throw error
  }
  const { status } = response
  if (status >= 200 && status < 300) return { outcome: 'accepted' }
  const message = withoutToken(trackerMessage(text), post.token)
  if (target.rateLimited(response, message)) return { outcome: 'rateLimited' }
  if (status === 401 || status === 403) return { outcome: 'tokenRefused', status }
  if (status >= 500) return { outcome: 'noAnswer' }
  return { outcome: 'ticketRefused', status, message }
}
