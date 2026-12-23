import type { Connection } from '../../model/connection.js'
import type { RefRead } from '../connector.js'
import { done, type JiraApi, type Status } from './jiraApi.js'
import { jiraLeaves } from './leaves.js'

// The Jira connector's read of tickets by ref (spec #489, "Counted at once"; #604): the project's issues whose keys a
// ledger's lines name, open or finished, whatever their comments, a few at a time by key, as a search naming a key
// that doesn't exist fails whole. Each in Done finished at its last move into Done, as a milestone read says. A key
// of another project, or naming no issue (never made, or deleted), is left out. One with child issues is given its leaves.

/** How many issues a read by ref asks for at once. */
const READS = 5

/** The project's issues named by key, through `jira`. */
export function jiraTicketsByRef(connection: Extract<Connection, { tracker: 'jira' }>, jira: JiraApi): (refs: readonly string[]) => Promise<RefRead> {
  const ours = new RegExp(`^${connection.projectKey.replace(/[^A-Z0-9_]/g, '')}-[1-9]\\d{0,9}$`)
  return async (refs) => {
    const keys = refs.filter((ref) => ours.test(ref))
    const found: { id: string; key: string; finished: boolean }[] = []
    for (let at = 0; at < keys.length; at += READS) {
      const read = await Promise.all(
        keys.slice(at, at + READS).map((key) => jira.api<{ id: string; key: string; fields: { status: Status } }>(`/issue/${key}?fields=status`)),
      )
      for (const issue of read) {
        if (!issue.ok) {
          if (issue.failure === 'notFound') continue
          return issue
        }
        const { id, key, fields } = issue.value
        found.push({ id, key, finished: done(fields.status) })
      }
    }
    const finishes = await jira.finishes(found.filter(({ finished }) => finished).map(({ id }) => id))
    if (!finishes.ok) return finishes
    const leaves = await jiraLeaves(
      connection.projectKey,
      jira,
      found.map(({ id }) => id),
    )
    if (!leaves.ok) return leaves
    const tickets = found.map(({ id, key }) => {
      const finishedAt = finishes.value.get(id)
      const beneath = leaves.value.get(id)
      return { id, url: `https://${connection.site}/browse/${key}`, ...(finishedAt !== undefined && { finishedAt }), ...(beneath && { leaves: beneath }) }
    })
    return { ok: true, tickets }
  }
}
