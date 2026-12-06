import type { Connection } from '../../model/connection.js'
import type { MarkedRead, MarkedTicket } from '../connector.js'
import { failureOf, got, UNAVAILABLE, type Got } from '../remote.js'
import { cursor, jqlString, PAGE, TEXT_SEARCH_SPECIALS, type JiraApi, type SearchResponse } from './jiraApi.js'

// The Jira connector's read of marked comments (spec #451, "Reading marked comments"; ticket #462): JQL text search on
// comments (`comment ~`, the marker as a phrase) in the Done category, ordered by resolution date, newest first, a page
// at a time; then their comments, a few tickets at a time, through REST API v2, which gives a comment's body as the
// text the recorder posted where v3 gives Atlassian's document format, keeping those opening with the marker, until the
// cap has tickets that have one. Each finished as a milestone read says, at its last move into Done (resolution only
// orders the search), and they are given newest finished first.

/** How many tickets' comments a read of marked comments asks for at once. */
const COMMENT_READS = 5

/** A page of a ticket's comments, oldest first, as REST API v2 gives them: each body as text. */
interface CommentsResponse {
  comments: { body?: unknown }[]
  total: number
}

/** The project's finished tickets with a comment opening with a marker, through `jira`. */
export function jiraMarkedTickets(connection: Extract<Connection, { tracker: 'jira' }>, jira: JiraApi): (marker: string, cap: number) => Promise<MarkedRead> {
  const key = connection.projectKey

  /**
   * The bodies of ticket `id`'s comments opening with `marker`, page by page, oldest first, whoever wrote them; none for
   * a ticket gone since search found it (deleted or moved).
   */
  async function markedComments(id: string, marker: string): Promise<Got<string[]>> {
    const bodies: string[] = []
    for (let startAt = 0; ;) {
      const page = await jira.api<CommentsResponse>(`/issue/${id}/comment?startAt=${startAt}&maxResults=${PAGE}&orderBy=created`, undefined, failureOf, 2)
      if (!page.ok) return page.failure === 'notFound' ? got([]) : page
      const { comments, total } = page.value
      for (const { body } of comments) if (typeof body === 'string' && body.trimStart().startsWith(marker)) bodies.push(body)
      startAt += comments.length
      if (comments.length === 0 || startAt >= total) return got(bodies)
    }
  }

  /** Newest finished first, at most `cap`: JQL finds them, newest resolved first; their comments say which; their changelogs when each finished. */
  return async (marker, cap) => {
    // the marker as a phrase, without text search's own syntax, so none can make the JQL fail
    const phrase = marker.replace(TEXT_SEARCH_SPECIALS, ' ').replace(/\s+/g, ' ').trim()
    const jql = `project = "${key}" AND statusCategory = Done AND comment ~ ${jqlString(`"${phrase}"`)} ORDER BY resolutiondate DESC`
    const marked: { id: string; key: string; comments: string[] }[] = []
    let searched = 0
    let nextPageToken: string | undefined
    do {
      const page = await jira.api<SearchResponse<Record<string, never>>>('/search/jql', { jql, fields: [], maxResults: PAGE, ...cursor(nextPageToken) })
      if (!page.ok) return page
      const found = page.value.issues
      searched += found.length
      // a few tickets' comments at a time, newest resolved first, until the cap has tickets
      for (let at = 0; at < found.length && marked.length < cap; at += COMMENT_READS) {
        const batch = found.slice(at, at + COMMENT_READS)
        const read = await Promise.all(batch.map((ticket) => markedComments(ticket.id, marker)))
        for (const [index, ticket] of batch.entries()) {
          const comments = read[index]
          if (!comments?.ok) return comments ?? UNAVAILABLE
          // text search matches the words anywhere in a comment: only one opening with the marker counts
          if (comments.value.length > 0 && marked.length < cap) marked.push({ id: ticket.id, key: ticket.key, comments: comments.value })
        }
      }
      nextPageToken = page.value.isLast === true ? undefined : page.value.nextPageToken
    } while (nextPageToken !== undefined && marked.length < cap)
    if (searched === 0) {
      // Search matches nothing, rather than failing, on a project that doesn't exist or can't be seen.
      const project = await jira.api(`/project/${encodeURIComponent(key)}`)
      if (!project.ok) return project
    }
    const finishes = await jira.finishes(marked.map(({ id }) => id))
    if (!finishes.ok) return finishes
    const tickets: MarkedTicket[] = marked.flatMap(({ id, key: ticketKey, comments }) => {
      const finishedAt = finishes.value.get(id)
      return finishedAt === undefined ? [] : [{ id, url: `https://${connection.site}/browse/${ticketKey}`, finishedAt, comments }]
    })
    tickets.sort((a, b) => Date.parse(b.finishedAt) - Date.parse(a.finishedAt))
    return { ok: true, tickets, incomplete: false }
  }
}
