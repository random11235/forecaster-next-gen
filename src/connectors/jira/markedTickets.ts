import type { Connection } from '../../model/connection.js'
import type { MarkedLeaf, MarkedRead, MarkedTicket } from '../connector.js'
import { failureOf, got, UNAVAILABLE, type Got } from '../remote.js'
import { done, ID_BATCH, jqlString, PAGE, TEXT_SEARCH_SPECIALS, type JiraApi, type Status } from './jiraApi.js'

// The Jira connector's read of marked comments (spec #451, "Reading marked comments"; tickets #462 and #600): JQL text
// search on comments (`comment ~`, the marker as a phrase) in the Done category, ordered by resolution date, every
// page; each finished as a milestone read says, at its last move into Done, and newest finished first, their comments
// are read a few tickets at a time through REST API v2, which gives a comment's body as the text the recorder posted
// where v3 gives Atlassian's document format, keeping those opening with the marker, until the cap has tickets that
// have one. The same search outside Done finds the open tickets with the marker: those with child issues, the open
// parents, are read too, whatever the cap, as their records are spread over leaves already finished (ADR 0012). Each
// ticket kept is given its leaves, finished or not, found level by level through `parent`; one with no children, none.

/** How many tickets' comments a read of marked comments asks for at once. */
const COMMENT_READS = 5
/** How many levels down a parent's child issues are looked for: deeper than Jira's hierarchy goes. */
const CHILD_LEVELS = 8

/** What finding a ticket's leaves needs of each child issue. */
type ChildFields = { parent?: { id: string }; status: Status }

/** A ticket found, where the tracker shows it, and when it finished, if it did. */
interface Candidate {
  id: string
  url: string
  finishedAt?: string
}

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

  /** Of `candidates`, in their order, those with a comment opening with `marker`, at most `cap`: a few tickets' comments at a time. */
  async function withComments(candidates: Candidate[], marker: string, cap: number): Promise<Got<MarkedTicket[]>> {
    const tickets: MarkedTicket[] = []
    for (let at = 0; at < candidates.length && tickets.length < cap; at += COMMENT_READS) {
      const batch = candidates.slice(at, at + COMMENT_READS)
      const read = await Promise.all(batch.map((ticket) => markedComments(ticket.id, marker)))
      for (const [index, ticket] of batch.entries()) {
        const comments = read[index]
        if (!comments?.ok) return comments ?? UNAVAILABLE
        // text search matches the words anywhere in a comment: only one opening with the marker counts
        if (comments.value.length > 0 && tickets.length < cap) tickets.push({ ...ticket, comments: comments.value })
      }
    }
    return got(tickets)
  }

  /**
   * The leaves beneath each of `parents` that has child issues, through any sub-parents, each finished one with when it
   * finished: each level's children found by `parent in`, a batch of ids at a time; a child with none is a leaf.
   */
  async function leavesOf(parents: string[]): Promise<Got<Map<string, MarkedLeaf[]>>> {
    const children = new Map<string, { id: string; finished: boolean }[]>()
    const walked = new Set(parents)
    let level = parents
    for (let depth = 0; depth < CHILD_LEVELS && level.length > 0; depth++) {
      const next: string[] = []
      for (let start = 0; start < level.length; start += ID_BATCH) {
        const found = await jira.search<ChildFields>(`project = "${key}" AND parent in (${level.slice(start, start + ID_BATCH).join(', ')})`, [
          'parent',
          'status',
        ])
        if (!found.ok) return found
        for (const { id, fields } of found.value) {
          if (fields.parent === undefined) continue
          children.set(fields.parent.id, [...(children.get(fields.parent.id) ?? []), { id, finished: done(fields.status) }])
          if (!walked.has(id)) next.push(id)
          walked.add(id)
        }
      }
      level = next
    }
    // Jira's child issues nest as a tree, so no ticket is beneath itself
    const beneath = (parent: string): { id: string; finished: boolean }[] =>
      (children.get(parent) ?? []).flatMap((child) => (children.has(child.id) ? beneath(child.id) : [child]))
    const leaves = new Map(parents.filter((parent) => children.has(parent)).map((parent) => [parent, beneath(parent)]))
    const finishes = await jira.finishes([...new Set([...leaves.values()].flat().flatMap(({ id, finished }) => (finished ? [id] : [])))])
    if (!finishes.ok) return finishes
    const leafOf = ({ id }: { id: string }): MarkedLeaf => {
      const finishedAt = finishes.value.get(id)
      return finishedAt === undefined ? { id } : { id, finishedAt }
    }
    return got(new Map([...leaves].map(([parent, found]) => [parent, found.map(leafOf)])))
  }

  /** The finished tickets with the marker, newest finished first, at most `cap`; then the open parents with it, past the cap. */
  return async (marker, cap) => {
    // the marker as a phrase, without text search's own syntax, so none can make the JQL fail
    const phrase = marker.replace(TEXT_SEARCH_SPECIALS, ' ').replace(/\s+/g, ' ').trim()
    const commented = `comment ~ ${jqlString(`"${phrase}"`)}`
    const found = await jira.search<Record<string, never>>(`project = "${key}" AND statusCategory = Done AND ${commented} ORDER BY resolutiondate DESC`, [])
    if (!found.ok) return found
    const open = await jira.search<Record<string, never>>(`project = "${key}" AND statusCategory != Done AND ${commented}`, [])
    if (!open.ok) return open
    if (found.value.length === 0 && open.value.length === 0) {
      // Search matches nothing, rather than failing, on a project that doesn't exist or can't be seen.
      const project = await jira.api(`/project/${encodeURIComponent(key)}`)
      return project.ok ? { ok: true, tickets: [], incomplete: false } : project
    }
    const finishes = await jira.finishes(found.value.map(({ id }) => id))
    if (!finishes.ok) return finishes
    const urlOf = (ticketKey: string) => `https://${connection.site}/browse/${ticketKey}`
    const newestFinished = found.value
      .flatMap(({ id, key: ticketKey }) => {
        const finishedAt = finishes.value.get(id)
        return finishedAt === undefined ? [] : [{ id, url: urlOf(ticketKey), finishedAt }]
      })
      .sort((a, b) => Date.parse(b.finishedAt) - Date.parse(a.finishedAt))
    const finished = await withComments(newestFinished, marker, cap)
    if (!finished.ok) return finished
    const leaves = await leavesOf([...finished.value.map(({ id }) => id), ...open.value.map(({ id }) => id)])
    if (!leaves.ok) return leaves
    const openParents = await withComments(
      open.value.filter(({ id }) => leaves.value.has(id)).map(({ id, key: ticketKey }) => ({ id, url: urlOf(ticketKey) })),
      marker,
      Infinity,
    )
    if (!openParents.ok) return openParents
    const tickets = [...finished.value, ...openParents.value].map((ticket) => {
      const beneath = leaves.value.get(ticket.id)
      return beneath === undefined ? ticket : { ...ticket, leaves: beneath }
    })
    return { ok: true, tickets, incomplete: false }
  }
}
