import type { Connection } from '../../model/connection.js'
import {
  CHOICES_LIMIT,
  type Choice,
  type ChoicesOfKind,
  type Connector,
  type ReadResult,
  type SearchedChoices,
  type Ticket,
  type Transport,
} from '../connector.js'
import { DAY_MS } from '../../model/time.js'
import {
  finishedSince,
  got,
  milestoneChoicesOf,
  pickedEpicsIn,
  pickedEpicsPattern,
  searchChoicesIn,
  searchedIn,
  sleep,
  staysInScope,
  withPickedEpics,
  type ChoiceSearches,
  type Expanded,
  type Got,
  type PickedEpics,
  type QueryScope,
  type Wait,
} from '../remote.js'
import { jiraMarkedTickets } from './markedTickets.js'
import { jiraTicketsByRef } from './ticketsByRef.js'
import { done, jiraApi, jqlString, TEXT_SEARCH_SPECIALS, type Found, type SearchResponse, type Status } from './jiraApi.js'

/**
 * The Jira Cloud connector. A read is the project's open leaf tickets the query matches, plus those finished since
 * `finishedSince`, from every page of the enhanced JQL search. A leaf is a ticket at hierarchy level 0 with no
 * subtasks, or a subtask: epics are left out, and a story with subtasks gives way to its subtasks, which are read with
 * it, even when the story itself is finished too long ago for the search. A ticket is finished when its status is in
 * the Done category now, at its last move into Done, from its changelog: a status change from outside the Done
 * category into it. One made in Done, never moved there, finished when it was made. Resolution isn't read.
 *
 * It signs in as the connection's account email with the API token, sent as basic auth. Scoped API tokens work only
 * through Atlassian's gateway, by the site's cloud id, so the connector looks that up from the site first.
 *
 * A picked epic (`parent = KEY-N`, as its choice reads it) stands for every leaf beneath it. Beneath an epic are stories
 * and their subtasks, which the read reaches already; in a hierarchy with levels above epics, a ticket picked there has
 * epics beneath it, found level by level through `parent` before each read, and the ticket is read as itself or any of
 * them. The query keeps only the pick, so one added beneath it since is found on the next read.
 *
 * Marked tickets are found by JQL on comments, ordered by resolution date (`markedTickets.ts`).
 * See docs/research/jira-connector.md (on research/jira-connector).
 */

/** What a read needs of each ticket besides its id. */
const FIELDS = ['issuetype', 'status', 'subtasks']

/**
 * A read's JQL is wrapped as `project = "KEY" AND (query)`; a clause naming a project would reach past it. JQL quotes
 * values in double or single quotes, escaping a quote inside with a backslash.
 */
const SCOPE: QueryScope = {
  reachesOut: /(^|[\s(])project\s*(!?=|~|\bnot\s+in\b|\bin\b|\bis\b|\bwas\b|\bchanged\b)/i,
  quoted: /"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'/g,
}

/**
 * Each picked epic a query names, as its choice reads it: `parent = KEY-N`, not negated by a `NOT` before it and not in
 * quotes. A quoted value is matched too, with no key, so a term inside quotes is kept as written.
 */
const PICKED: PickedEpics = pickedEpicsPattern(/"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|(?<!\bnot\s+)(?<=^|[\s(])parent\s*=\s*([a-z][a-z0-9_]*-\d+)(?=$|[\s)])/i)

// Each kind's choice is built here and nowhere else, so a choice listed and the same one searched for read alike.

/** A fix version's choice, read by its name. */
function fixVersionChoice(name: string): Choice {
  return { kind: 'fixVersion', name, query: `fixVersion = ${jqlString(name)}` }
}

/** An epic's choice: named by its summary, and read by its children. */
function epicChoice(epic: Found<{ summary: string }>): Choice {
  return { kind: 'epic', name: epic.fields.summary, query: `parent = ${epic.key}` }
}

/** A label's choice. */
function labelChoice(label: string): Choice {
  return { kind: 'label', name: label, query: `labels = ${jqlString(label)}` }
}

/**
 * A JQL date literal no later than `since`, a UTC instant, whatever time zone it is read in. JQL reads date literals in
 * the token user's time zone, which a read-only token can't look up; time zones run from 12 hours behind UTC to 14
 * ahead, so `since` less a day, written in UTC, is before `since` in every one of them.
 */
function jqlBefore(since: string): string {
  return new Date(Date.parse(since) - DAY_MS).toISOString().slice(0, 16).replace('T', ' ')
}

interface Version {
  id: string
  name: string
  released: boolean
  archived: boolean
}

/** What finding the tickets beneath a picked epic needs of each. */
type LevelFields = { issuetype: { hierarchyLevel: number }; parent?: { id: string } }

/** What a read needs of each ticket its query finds. */
type ReadFields = { issuetype: { hierarchyLevel: number }; status: Status; subtasks?: { id: string; fields: { status: Status } }[] }

/** A page of the site's labels. */
interface LabelsResponse {
  values: string[]
  isLast?: boolean
}

/** `wait` is how backoff on a rate limit waits: a timer, unless a test stands in for it. */
export function jiraConnector(connection: Extract<Connection, { tracker: 'jira' }>, token: string, transport: Transport, wait: Wait = sleep): Connector {
  const key = connection.projectKey
  const jira = jiraApi(connection, token, transport, wait)
  const { api, search, searchByIds, finishes } = jira

  /**
   * `query` with each picked epic it names read as itself or any ticket above level 0 beneath it, found level by level
   * through `parent`: the picked tickets first, by key, then each level's children, while any is above level 1. Jira's
   * search gives every page, so it is never incomplete.
   */
  async function expanded(query: string): Promise<Expanded> {
    const keys = pickedEpicsIn(query, PICKED, (epic) => epic.toUpperCase())
    if (keys.length === 0) return { ok: true, query, incomplete: false }
    const picked = await search<LevelFields>(`project = "${key}" AND key in (${keys.join(', ')})`, ['issuetype'])
    if (!picked.ok) return picked
    /** The picked epic each ticket found is beneath, by the ticket's id (a picked epic beneath itself). */
    const pickedAbove = new Map(picked.value.map((ticket) => [ticket.id, ticket.key.toUpperCase()]))
    const beneath = new Map<string, string[]>()
    // A level's children are a level below it, so the levels run out at the hierarchy's foot.
    let level = picked.value.filter(({ fields }) => fields.issuetype.hierarchyLevel > 1)
    while (level.length > 0) {
      const children = await search<LevelFields>(`project = "${key}" AND parent in (${level.map(({ id }) => id).join(', ')})`, ['issuetype', 'parent'])
      if (!children.ok) return children
      level = []
      for (const child of children.value) {
        const above = child.fields.parent === undefined ? undefined : pickedAbove.get(child.fields.parent.id)
        if (above === undefined || pickedAbove.has(child.id) || child.fields.issuetype.hierarchyLevel < 1) continue
        pickedAbove.set(child.id, above)
        beneath.set(above, [...(beneath.get(above) ?? []), child.id])
        level.push(child)
      }
      level = level.filter(({ fields }) => fields.issuetype.hierarchyLevel > 1)
    }
    const withEpicsBeneath = withPickedEpics(query, PICKED, (epic) => {
      const found = beneath.get(epic.toUpperCase())
      return found === undefined ? undefined : `parent in (${[epic, ...found].join(', ')})`
    })
    return { ok: true, query: withEpicsBeneath, incomplete: false }
  }

  /** Every one of the project's unreleased fix versions: Jira gives them all at once. */
  async function unreleasedVersions(): Promise<Got<Choice[]>> {
    const versions = await api<Version[]>(`/project/${encodeURIComponent(key)}/versions`)
    if (!versions.ok) return versions
    return got(versions.value.filter((version) => !version.released && !version.archived).map((version) => fixVersionChoice(version.name)))
  }

  /** The project's unreleased fix versions; past the limit, the first are listed. */
  async function fixVersions(): Promise<Got<ChoicesOfKind>> {
    const choices = await unreleasedVersions()
    if (!choices.ok) return choices
    return got({ kind: 'fixVersion', choices: choices.value.slice(0, CHOICES_LIMIT), pastLimit: choices.value.length > CHOICES_LIMIT })
  }

  /** The unreleased fix versions with `text` in their names, ignoring case, up to the limit: matched here, as Jira gives them all. */
  async function searchedVersions(text: string): Promise<SearchedChoices> {
    const choices = await unreleasedVersions()
    if (!choices.ok) return choices
    const typed = text.toLowerCase()
    return { ok: true, choices: choices.value.filter((choice) => choice.name.toLowerCase().includes(typed)).slice(0, CHOICES_LIMIT) }
  }

  /**
   * The project's epics not yet done, and matching `clause` too, when given, up to the limit: the first page, newest
   * first, which says whether there are more.
   */
  async function epics(clause = ''): Promise<Got<ChoicesOfKind>> {
    const jql = `project = "${key}" AND issuetype = Epic AND statusCategory != Done${clause} ORDER BY created DESC`
    const page = await api<SearchResponse<{ summary: string }>>('/search/jql', { jql, fields: ['summary'], maxResults: CHOICES_LIMIT })
    if (!page.ok) return page
    return got({ kind: 'epic', choices: page.value.issues.map(epicChoice), pastLimit: page.value.isLast !== true })
  }

  /**
   * The epics not done with a word starting with each word of `text` in their summaries, up to the limit. Text
   * search's special characters are left out, so none can make the JQL fail.
   */
  async function searchedEpics(text: string): Promise<SearchedChoices> {
    const words = text
      .replace(TEXT_SEARCH_SPECIALS, ' ')
      .split(/\s+/)
      .filter((word) => word !== '')
    return searchedIn(await epics(words.map((word) => ` AND summary ~ "${word}*"`).join('')))
  }

  /** The site's labels JQL suggests for `text`, as it autocompletes the labels field, up to the limit. */
  async function searchedLabels(text: string): Promise<SearchedChoices> {
    const suggested = await api<{ results: { value: string }[] }>(`/jql/autocompletedata/suggestions?fieldName=labels&fieldValue=${encodeURIComponent(text)}`)
    if (!suggested.ok) return suggested
    return { ok: true, choices: suggested.value.results.slice(0, CHOICES_LIMIT).map(({ value }) => labelChoice(value)) }
  }

  const SEARCHES: ChoiceSearches = { fixVersion: searchedVersions, epic: searchedEpics, label: searchedLabels }

  /** The site's labels: Jira keeps labels for the whole site, not per project. */
  async function labels(): Promise<Got<ChoicesOfKind>> {
    const page = await api<LabelsResponse>(`/label?maxResults=${CHOICES_LIMIT}`)
    if (!page.ok) return page
    return got({ kind: 'label', choices: page.value.values.map(labelChoice), pastLimit: page.value.isLast !== true })
  }

  return {
    markedTickets: jiraMarkedTickets(connection, jira),
    ticketsByRef: jiraTicketsByRef(connection, jira),
    searchChoices: searchChoicesIn(SEARCHES),

    milestoneChoices: () => milestoneChoicesOf([fixVersions, () => epics(), labels]),

    read: async (query, since): Promise<ReadResult> => {
      if (!staysInScope(query, SCOPE)) return { ok: false, failure: 'outOfScope' }
      const withEpicsBeneath = await expanded(query)
      if (!withEpicsBeneath.ok) return withEpicsBeneath
      const before = jqlBefore(since)
      const inWindow = `(statusCategory != Done OR status CHANGED AFTER "${before}" OR created >= "${before}")`
      const found = await search<ReadFields>(`project = "${key}" AND (${withEpicsBeneath.query}) AND ${inWindow}`, FIELDS)
      if (!found.ok) return found
      const matched = found.value
      if (matched.length === 0) {
        // Search matches nothing, rather than failing, on a project that doesn't exist or can't be seen.
        const project = await api(`/project/${encodeURIComponent(key)}`)
        if (!project.ok) return project
      }

      // A story the window leaves out (Done, unchanged since) can have a subtask open again, or finished since: its
      // subtasks still count. Its subtasks in the window name it; it is read if the query matches it.
      const subtasks = await search<{ parent?: { id: string } }>(`project = "${key}" AND issuetype in subTaskIssueTypes() AND ${inWindow}`, ['parent'])
      if (!subtasks.ok) return subtasks
      const matchedIds = new Set(matched.map(({ id }) => id))
      const storiesLeftOut = [
        ...new Set(subtasks.value.flatMap(({ fields }) => (fields.parent === undefined || matchedIds.has(fields.parent.id) ? [] : [fields.parent.id]))),
      ]
      const stories = await searchByIds<ReadFields>(storiesLeftOut, (idList) => `project = "${key}" AND (${withEpicsBeneath.query}) AND ${idList}`, FIELDS)
      if (!stories.ok) return stories
      matched.push(...stories.value)

      // Whether each leaf is finished, by its id. A subtask can be matched both itself and under its story.
      const isFinished = new Map<string, boolean>()
      for (const { id, fields } of matched) {
        if (fields.issuetype.hierarchyLevel > 0) continue
        const subtasks = fields.subtasks ?? []
        if (subtasks.length === 0) isFinished.set(id, done(fields.status))
        for (const subtask of subtasks) isFinished.set(subtask.id, done(subtask.fields.status))
      }
      const finishedIds = [...isFinished].filter(([, finished]) => finished).map(([id]) => id)

      const finishedAt = await finishes(finishedIds)
      if (!finishedAt.ok) return finishedAt
      const tickets: Ticket[] = []
      for (const [id, finished] of isFinished) {
        const at = finished ? finishedAt.value.get(id) : undefined
        if (!finished) tickets.push({ id })
        else if (at !== undefined) tickets.push({ id, finishedAt: at })
      }
      // The JQL's lower bound is a day early; this keeps the window exact.
      return { ok: true, tickets: finishedSince(tickets, since), incomplete: withEpicsBeneath.incomplete }
    },
  }
}
