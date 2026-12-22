import type { MarkedLeaf } from '../connector.js'
import { got, type Got } from '../remote.js'
import { done, ID_BATCH, type JiraApi, type Status } from './jiraApi.js'

// The leaves beneath Jira's parents (ADR 0012; #600), which the read of marked comments and the read by ref both give a
// parent, so its usage spreads the same whichever read it.

/** How many levels down a parent's child issues are looked for: deeper than Jira's hierarchy goes. */
const CHILD_LEVELS = 8

/** What finding a ticket's leaves needs of each child issue. */
type ChildFields = { parent?: { id: string }; status: Status }

/**
 * The leaves beneath each of `parents` that has child issues, through any sub-parents, each finished one with when it
 * finished: each level's children found by `parent in`, a batch of ids at a time; a child with none is a leaf.
 */
export async function jiraLeaves(projectKey: string, jira: JiraApi, parents: string[]): Promise<Got<Map<string, MarkedLeaf[]>>> {
  const children = new Map<string, { id: string; finished: boolean }[]>()
  const walked = new Set(parents)
  let level = parents
  for (let depth = 0; depth < CHILD_LEVELS && level.length > 0; depth++) {
    const next: string[] = []
    for (let start = 0; start < level.length; start += ID_BATCH) {
      const found = await jira.search<ChildFields>(`project = "${projectKey}" AND parent in (${level.slice(start, start + ID_BATCH).join(', ')})`, [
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
